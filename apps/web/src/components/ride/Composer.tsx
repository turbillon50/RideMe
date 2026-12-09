'use client';
// Composer de RideMe: pides tu viaje escribiendo o hablando. La IA arma el viaje;
// el pasajero siempre confirma con su dedo (la IA nunca pide ni cobra sola).
import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { haptic } from '@/lib/haptics';
import { contexto } from '@/lib/sensores';

export type CambiosIA = { origen: string; origenAqui: boolean; destino: string; vehiculo: '' | 'standard' | 'comfort' | 'xl'; tarifa: number; pago: '' | 'cash' | 'card' };
// Widgets (Luis 9-dic-2026): la IA no solo contesta, saca la pieza que toca. Para sumar un servicio, se suma un widget.
type LugarW = { nombre: string; direccion: string; km?: number; calificacion?: number; resenas?: number; abierto?: boolean; nivel?: number; resena?: string };
type TourW = { titulo: string; precio?: number; calificacion?: number; resenas?: number; duracion?: string; foto?: string; url: string };
type Widget = { tipo: 'lugares'; lugares: LugarW[] } | { tipo: 'tours'; destino?: string; tours: TourW[] } | { tipo: 'emergencia'; contacto?: { nombre?: string; tel?: string } }
  | { tipo: 'eventos'; nacional?: boolean; eventos: { id: string; nombre: string; fecha?: string; hora?: string; lugar?: string; ciudad?: string; foto?: string; url: string }[] }
  | { tipo: 'recargas'; operadores: { nombre: string; logo?: string; desde?: number }[] };
type Turno = { autor: 'yo' | 'ia'; texto: string; listo?: boolean; widget?: Widget; foto?: string };
type Adjunto = { nombre: string; mime: string; data: string; vista?: string };
type Estado = { pickup: string; destination: string; vehicleType: string; price: number; paymentMethod: string; lat?: number; lng?: number };

const MAX_SEG = 30;

// Fotos: se achican en el teléfono (lado mayor 1600 px, JPEG) para que suban rápido aunque vengan de 12 MB.
async function prepararArchivo(f: File): Promise<Adjunto | null> {
  if (f.type.startsWith('image/')) {
    const url = URL.createObjectURL(f);
    try {
      const img = await new Promise<HTMLImageElement>((ok, mal) => { const i = new Image(); i.onload = () => ok(i); i.onerror = mal; i.src = url; });
      const k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
      const vista = c.toDataURL('image/jpeg', 0.82);
      return { nombre: f.name || 'foto.jpg', mime: 'image/jpeg', data: vista.split(',')[1], vista };
    } catch { return null; } finally { URL.revokeObjectURL(url); }
  }
  if (f.size > 2_500_000) return null;
  const data = await new Promise<string>((ok, mal) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = mal; r.readAsDataURL(f); });
  return { nombre: f.name || 'archivo', mime: f.type || 'application/octet-stream', data };
}

function aBase64(b: Blob): Promise<string> {
  return new Promise((ok, mal) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).split(',')[1] || '');
    r.onerror = mal;
    r.readAsDataURL(b);
  });
}

export function Composer({ estado, onCambios, onPedir, puedePedir, pidiendo, arriba, extra, compacto = false, onDireccion }: {
  estado: Estado;
  arriba?: React.ReactNode;
  onDireccion?: () => void;
  extra?: React.ReactNode;
  compacto?: boolean;
  onCambios: (c: CambiosIA) => Promise<void> | void;
  onPedir: () => void;
  puedePedir: boolean;
  pidiendo: boolean;
}) {
  const [texto, setTexto] = useState('');
  const [adjunto, setAdjunto] = useState<Adjunto | null>(null);
  const [menuMas, setMenuMas] = useState(false);
  const [aviso, setAviso] = useState<'' | 'proveedores' | 'aliados' | 'socios'>('');
  const [aliados, setAliados] = useState<TourW[] | null>(null);
  useEffect(() => {
    if (aviso !== 'aliados' || aliados) return;
    fetch(`/api/aliados?lat=${estado.lat ?? ''}&lng=${estado.lng ?? ''}`).then((r) => r.json()).then((d) => setAliados(d.tours || [])).catch(() => setAliados([]));
  }, [aviso, aliados, estado.lat, estado.lng]);
  const inFotos = useRef<HTMLInputElement>(null);
  const elegir = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]; e.target.value = ''; setMenuMas(false);
    if (!f) return;
    const a = await prepararArchivo(f);
    if (!a) { setHilo((h) => [...h, { autor: 'ia', texto: 'Ese archivo es muy pesado. Mándame una foto o un PDF de menos de 2.5 MB.' }]); setVerHilo(true); return; }
    setAdjunto(a); haptic('toque'); campo.current?.focus();
  };
  const [hilo, setHilo] = useState<Turno[]>([]);
  const [verHilo, setVerHilo] = useState(false);
  const [pensando, setPensando] = useState(false);
  const [grabando, setGrabando] = useState(false);
  const [seg, setSeg] = useState(0);
  const [nivel, setNivel] = useState<number[]>(Array(18).fill(0.15));
  const rec = useRef<MediaRecorder | null>(null);
  const trozos = useRef<Blob[]>([]);
  const cancelado = useRef(false);
  const reloj = useRef<any>(null);
  const analisis = useRef<{ ctx?: AudioContext; raf?: number }>({});
  const listaRef = useRef<HTMLDivElement>(null);
  const campo = useRef<HTMLInputElement>(null);

  useEffect(() => { listaRef.current?.scrollTo({ top: 1e6, behavior: 'smooth' }); }, [hilo, pensando]);
  useEffect(() => () => detenerTodo(), []); // eslint-disable-line react-hooks/exhaustive-deps

  const mandar = async (cuerpo: { texto?: string; audio?: string; mime?: string; adjunto?: Adjunto }) => {
    setVerHilo(true); setPensando(true);
    const previo = hilo.slice(-10).map(({ autor, texto }) => ({ autor, texto }));
    if (cuerpo.texto) setHilo((h) => [...h, { autor: 'yo', texto: cuerpo.texto!, foto: cuerpo.adjunto?.vista }]);
    try {
      const r = await fetch('/api/pedir-ia', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ...cuerpo, adjunto: cuerpo.adjunto ? { nombre: cuerpo.adjunto.nombre, mime: cuerpo.adjunto.mime, data: cuerpo.adjunto.data } : undefined, historial: previo, estado, contexto: contexto() }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || 'No te entendí');
      if (cuerpo.audio) setHilo((h) => [...h, { autor: 'yo', texto: d.transcripcion || '(audio)' }]);
      await onCambios(d.cambios);
      setHilo((h) => [...h, { autor: 'ia', texto: d.respuesta, listo: d.listo, widget: d.widget || undefined }]);
      haptic(d.widget?.tipo === 'emergencia' ? 'aviso' : 'suave');
    } catch (e: any) {
      if (cuerpo.audio) setHilo((h) => [...h, { autor: 'yo', texto: '(audio)' }]);
      setHilo((h) => [...h, { autor: 'ia', texto: e?.message || 'Se me fue la señal. ¿Me lo repites?' }]);
      haptic('error');
    } finally { setPensando(false); }
  };

  const enviarTexto = () => {
    const t = texto.trim();
    if ((!t && !adjunto) || pensando) return;
    const a = adjunto;
    setTexto(''); setAdjunto(null); haptic('toque');
    mandar({ texto: t || (a?.mime.startsWith('image/') ? 'Mira esta foto' : `Te mando ${a?.nombre}`), adjunto: a || undefined });
  };

  function detenerTodo() {
    clearInterval(reloj.current);
    if (analisis.current.raf) cancelAnimationFrame(analisis.current.raf);
    analisis.current.ctx?.close().catch(() => {});
    analisis.current = {};
    rec.current?.stream.getTracks().forEach((t) => t.stop());
  }

  const empezarAudio = async () => {
    if (pensando || grabando) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      const tipo = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg'].find((m) => (window as any).MediaRecorder?.isTypeSupported?.(m)) || '';
      const m = new MediaRecorder(stream, tipo ? { mimeType: tipo, audioBitsPerSecond: 32000 } : undefined);
      trozos.current = []; cancelado.current = false;
      m.ondataavailable = (e) => { if (e.data.size) trozos.current.push(e.data); };
      m.onstop = async () => {
        detenerTodo();
        setGrabando(false);
        if (cancelado.current || !trozos.current.length) return;
        const blob = new Blob(trozos.current, { type: m.mimeType || tipo || 'audio/mp4' });
        const audio = await aBase64(blob);
        mandar({ audio, mime: blob.type });
      };
      rec.current = m; m.start(250);
      setGrabando(true); setSeg(0); haptic('toque');
      reloj.current = setInterval(() => setSeg((s) => { if (s + 1 >= MAX_SEG) rec.current?.stop(); return s + 1; }), 1000);
      // Barras que se mueven con tu voz
      try {
        const ctx = new AudioContext();
        const an = ctx.createAnalyser(); an.fftSize = 64;
        ctx.createMediaStreamSource(stream).connect(an);
        const datos = new Uint8Array(an.frequencyBinCount);
        const paso = () => {
          an.getByteFrequencyData(datos);
          setNivel(Array.from({ length: 18 }, (_, i) => Math.max(0.12, Math.min(1, (datos[i + 2] || 0) / 190))));
          analisis.current.raf = requestAnimationFrame(paso);
        };
        analisis.current = { ctx }; paso();
      } catch { /* sin análisis: barras quietas */ }
    } catch {
      setVerHilo(true);
      setHilo((h) => [...h, { autor: 'ia', texto: 'Necesito permiso del micrófono para escucharte. También me lo puedes escribir.' }]);
      haptic('error');
    }
  };

  const terminarAudio = (cancelar = false) => {
    cancelado.current = cancelar;
    if (rec.current && rec.current.state !== 'inactive') rec.current.stop();
    haptic(cancelar ? 'toque' : 'exito');
  };

  const ultimo = [...hilo].reverse().find((t) => t.autor === 'ia');
  const mostrarPedir = !compacto && !!ultimo?.listo && puedePedir && !pensando;

  return (
    <div className="rm-comp rm-escala" data-compacto={compacto ? '1' : '0'} role="region" aria-label="Pide tu viaje con Seeker">
      {!(verHilo && (hilo.length > 0 || pensando)) && arriba}
      <AnimatePresence>
        {verHilo && (hilo.length > 0 || pensando) && (
          <motion.div className="rm-hilo" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 14 }}
            transition={{ type: 'spring', stiffness: 380, damping: 32 }}>
            <div className="rm-hilo-cab">
              <span className="rm-hilo-sello"><i />Seeker</span>
              <button type="button" onClick={() => { setVerHilo(false); haptic('toque'); }} aria-label="Ocultar conversación">
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M6 9l6 6 6-6" /></svg>
              </button>
            </div>
            <div className="rm-hilo-lista" ref={listaRef}>
              {hilo.map((t, i) => (
                <div key={i} style={{ display: 'contents' }}>
                  <motion.p className={t.autor === 'yo' ? 'rm-bur rm-bur-yo' : 'rm-bur rm-bur-ia'}
                    initial={{ opacity: 0, y: 8, scale: .98 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ type: 'spring', stiffness: 520, damping: 34 }}>
                    {t.foto && <img className="rm-bur-foto" src={t.foto} alt="" />}
                    {t.texto}
                  </motion.p>
                  {t.widget && <WidgetIA w={t.widget} estado={estado} onLugar={(l) => mandar({ texto: `Llévame a ${l.nombre}${l.direccion ? ', ' + l.direccion : ''}` })} />}
                </div>
              ))}
              {pensando && <p className="rm-bur rm-bur-ia rm-puntos" aria-label="Seeker está pensando"><span /><span /><span /></p>}
            </div>
            {mostrarPedir && (
              <motion.button type="button" className="rm-comp-pedir" onClick={() => { haptic('exito'); onPedir(); }} disabled={pidiendo}
                initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} whileTap={{ scale: .97 }}>
                {pidiendo ? 'Buscando chofer…' : `Pedir por $${estado.price}`}
              </motion.button>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {extra}
      <AnimatePresence initial={false}>
        {menuMas && (
          <motion.div className="rm-cajon" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 260, damping: 30, mass: .8 }}>
            <div className="rm-cajon-in">
              {aviso === 'aliados' && aliados && aliados.length > 0 ? (
                <div className="rm-cajon-aviso">
                  <p className="rm-cajon-t">Experiencias cerca de ti</p>
                  <WidgetIA w={{ tipo: 'tours', tours: aliados }} estado={estado} onLugar={() => {}} />
                  <button type="button" className="rm-cajon-volver" onClick={() => { setAviso(''); haptic('toque'); }}>Volver</button>
                </div>
              ) : aviso ? (
                <div className="rm-cajon-aviso">
                  <p className="rm-cajon-t">{aviso === 'proveedores' ? 'Proveedores' : aviso === 'aliados' ? 'Aliados' : 'Socios'}</p>
                  <p className="rm-cajon-d">{aviso === 'proveedores' ? 'Aquí vas a encontrar a quienes dan servicio en tu zona: mandados, comida, farmacia y más.'
                    : aviso === 'aliados' ? 'Negocios aliados de RideMe con beneficios para ti.' : 'Organizaciones y flotillas que operan con RideMe.'} Lo estamos preparando.</p>
                  <button type="button" className="rm-cajon-volver" onClick={() => { setAviso(''); haptic('toque'); }}>Volver</button>
                </div>
              ) : (
                <div className="rm-cajon-grid">
                  {onDireccion && <Pieza nombre="Dirección" icono="dir" onClick={() => { setMenuMas(false); haptic('toque'); onDireccion(); }} />}
                  <Pieza nombre="Proveedores" icono="prov" onClick={() => { setAviso('proveedores'); haptic('toque'); }} />
                  <Pieza nombre="Aliados" icono="ali" onClick={() => { haptic('toque'); location.href = '/aliados'; }} />
                  <Pieza nombre="Socios" icono="soc" onClick={() => { setAviso('socios'); haptic('toque'); }} />
                  <Pieza nombre="Subir" icono="sub" onClick={() => { haptic('toque'); inFotos.current?.click(); }} />
                  <Pieza nombre="Ajustes" icono="aj" onClick={() => { setMenuMas(false); haptic('toque'); window.dispatchEvent(new Event('rm-abrir-menu')); }} />
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {adjunto && (
          <motion.div className="rm-adj" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }}>
            {adjunto.vista ? <img src={adjunto.vista} alt="" /> : <span className="rm-adj-doc">{(adjunto.nombre.split('.').pop() || 'doc').slice(0, 4).toUpperCase()}</span>}
            <span className="rm-adj-n">{adjunto.nombre}</span>
            <button type="button" onClick={() => { setAdjunto(null); haptic('toque'); }} aria-label="Quitar archivo">
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
            </button>
          </motion.div>
        )}
      </AnimatePresence>
      {!(verHilo && (hilo.length > 0 || pensando)) && <div className="rm-seeker" data-vivo={pensando || grabando ? '1' : '0'} aria-hidden="true"><i />Seeker</div>}
      <div className="rm-comp-barra" data-vivo={pensando || grabando ? '1' : '0'}>
        <span className="rm-malla" aria-hidden="true"><b /><b /><b /></span>
        {!grabando ? (
          <>
            <motion.button type="button" className="rm-mas" data-abierto={menuMas ? '1' : '0'} onClick={() => { setMenuMas((v) => !v); setAviso(''); haptic('toque'); }}
              aria-label={menuMas ? 'Cerrar' : 'Más opciones'} aria-expanded={menuMas} whileTap={{ scale: .9 }}>
              <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M12 5.5v13M5.5 12h13" /></svg>
            </motion.button>
            <input ref={inFotos} type="file" accept="image/*,application/pdf,.pdf" hidden onChange={elegir} />
            <div className="rm-comp-campo" onClick={() => campo.current?.focus()}>
              <input ref={campo} value={texto} onChange={(e) => setTexto(e.target.value)}
                onFocus={() => { if (hilo.length) setVerHilo(true); }}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); enviarTexto(); } }}
                placeholder={compacto ? 'Cámbiale algo…' : hilo.length ? 'Escríbele a Seeker…' : '¿A dónde te llevo?'} enterKeyHint="send" aria-label="Escribe a dónde vas" />
            </div>
            {texto.trim() || adjunto ? (
              <motion.button type="button" key="env" className="rm-comp-orb" onClick={enviarTexto} disabled={pensando} aria-label="Enviar"
                initial={{ scale: .6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} whileTap={{ scale: .9 }}>
                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M12 19V5M6 11l6-6 6 6" /></svg>
              </motion.button>
            ) : (
              <motion.button type="button" key="mic" className="rm-comp-orb" onClick={empezarAudio} disabled={pensando} aria-label="Hablar"
                initial={{ scale: .6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} whileTap={{ scale: .9 }}>
                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" /></svg>
              </motion.button>
            )}
          </>
        ) : (
          <>
            <button type="button" className="rm-comp-x" onClick={() => terminarAudio(true)} aria-label="Cancelar audio">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
            </button>
            <div className="rm-comp-onda" aria-live="polite">
              <span className="rm-comp-rec" />
              <div className="rm-comp-barras">{nivel.map((n, i) => <i key={i} style={{ transform: `scaleY(${n})` }} />)}</div>
              <span className="rm-comp-seg">0:{String(seg).padStart(2, '0')}</span>
            </div>
            <motion.button type="button" className="rm-comp-orb rm-comp-orb--on" onClick={() => terminarAudio(false)} aria-label="Mandar audio" whileTap={{ scale: .9 }}>
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M12 19V5M6 11l6-6 6 6" /></svg>
            </motion.button>
          </>
        )}
      </div>
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
    </div>
  );
}

const GLIFOS: Record<string, React.ReactNode> = {
  dir: <><path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z" className="r" /><circle cx="12" cy="10" r="2.4" /></>,
  prov: <><path d="M4 9.5 5.6 5h12.8L20 9.5" /><path d="M4 9.5h16v1a2.7 2.7 0 0 1-5.3 0 2.7 2.7 0 0 1-5.4 0 2.7 2.7 0 0 1-5.3 0z" className="r" /><path d="M5.5 13v6.5h13V13M10 19.5v-4h4v4" /></>,
  ali: <><path d="M8.5 12.5 12 16l7-7.5a2.6 2.6 0 0 0-3.7-3.6L12 8.2 8.7 4.9A2.6 2.6 0 0 0 5 8.5l1.2 1.3" /><path d="m3.5 13 4 4 2-2-4-4z" className="r" /></>,
  soc: <><circle cx="9" cy="8.5" r="3" className="r" /><path d="M3.5 19c.6-3 2.8-4.8 5.5-4.8s4.9 1.8 5.5 4.8" /><circle cx="16.5" cy="9.5" r="2.3" /><path d="M16 14.3c2.3.1 4 1.6 4.5 4.2" /></>,
  sub: <><rect x="4" y="5" width="16" height="14" rx="3.5" className="r" /><path d="M12 15.5V9M9 11.5 12 8.5l3 3" /></>,
  aj: <><circle cx="12" cy="12" r="3" className="r" /><path d="M12 3.5v2.2M12 18.3v2.2M20.5 12h-2.2M5.7 12H3.5M18 6l-1.6 1.6M7.6 16.4 6 18M18 18l-1.6-1.6M7.6 7.6 6 6" /></>,
};
function Pieza({ nombre, icono, onClick }: { nombre: string; icono: string; onClick: () => void }) {
  return (
    <motion.button type="button" className="rm-pieza" onClick={onClick} whileTap={{ scale: .94 }}>
      <span className="rm-pieza-ico"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">{GLIFOS[icono]}</svg></span>
      <span className="rm-pieza-n">{nombre}</span>
    </motion.button>
  );
}

function WidgetIA({ w, estado, onLugar }: { w: Widget; estado: Estado; onLugar: (l: LugarW) => void }) {
  const [avisado, setAvisado] = useState(false);
  if (w.tipo === 'lugares') {
    if (!w.lugares.length) return null;
    return (
      <motion.div className="rm-w" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 420, damping: 34, delay: .05 }}>
        <div className="rm-w-tira" role="list">
          {w.lugares.map((l, i) => (
            <button key={i} type="button" role="listitem" className="rm-w-lugar" onClick={() => { haptic('toque'); onLugar(l); }}>
              <b>{l.nombre}</b>
              {l.calificacion != null && (
                <span className="rm-w-cal">
                  <i aria-hidden style={{ ['--p' as any]: `${Math.round((l.calificacion / 5) * 100)}%` }} />
                  <strong>{l.calificacion.toFixed(1)}</strong>
                  {l.resenas ? <span>{l.resenas >= 1000 ? (l.resenas / 1000).toFixed(1).replace('.0', '') + ' mil' : l.resenas} reseñas</span> : null}
                  {l.nivel ? <span>{'$'.repeat(l.nivel)}</span> : null}
                  {l.abierto != null && <span className={l.abierto ? 'rm-w-ab' : 'rm-w-ce'}>{l.abierto ? 'Abierto' : 'Cerrado'}</span>}
                </span>
              )}
              {l.resena ? <q>{l.resena}</q> : <small>{l.direccion || 'Cerca de ti'}</small>}
              <em>{l.km != null ? `${l.km < 1 ? Math.round(l.km * 1000) + ' m' : l.km.toFixed(1) + ' km'} · ` : ''}Llévame aquí</em>
            </button>
          ))}
        </div>
      </motion.div>
    );
  }
  if (w.tipo === 'eventos') {
    if (!w.eventos.length) return null;
    const f = (x?: string) => (x ? new Date(`${x}T12:00:00`).toLocaleDateString('es-MX', { weekday: 'short', day: 'numeric', month: 'short' }) : '');
    return (
      <motion.div className="rm-w" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 420, damping: 34, delay: .05 }}>
        <div className="rm-w-tira" role="list">
          {w.eventos.map((e) => (
            <a key={e.id} role="listitem" className="rm-w-lugar rm-w-tour" href={e.url} target="_blank" rel="noopener sponsored" onClick={() => haptic('toque')}>
              {e.foto && <span className="rm-w-foto"><img src={e.foto} alt="" loading="lazy" /></span>}
              <b>{e.nombre}</b>
              <small>{[f(e.fecha) + (e.hora ? ' · ' + e.hora : ''), e.ciudad].filter(Boolean).join(' · ')}</small>
              <em>Ver boletos</em>
            </a>
          ))}
        </div>
        <p className="rm-w-nota">{w.nacional ? 'Grandes eventos en México · ' : ''}Boletos oficiales de Ticketmaster</p>
      </motion.div>
    );
  }
  if (w.tipo === 'recargas') {
    if (!w.operadores.length) return null;
    return (
      <motion.div className="rm-w" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 420, damping: 34, delay: .05 }}>
        <div className="rm-w-tira" role="list">
          {w.operadores.map((o, i) => (
            <a key={i} role="listitem" className="rm-w-lugar rm-w-rec" href="/aliados?p=reloadly" onClick={() => haptic('toque')}>
              {o.logo ? <img src={o.logo} alt="" loading="lazy" /> : null}
              <b>{o.nombre}</b>
              <em>{o.desde ? `Desde $${Math.round(o.desde).toLocaleString('es-MX')}` : 'Ver montos'}</em>
            </a>
          ))}
        </div>
        <p className="rm-w-nota">Recargas al instante con Reloadly</p>
      </motion.div>
    );
  }
  if (w.tipo === 'tours') {
    if (!w.tours.length) return null;
    return (
      <motion.div className="rm-w" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 420, damping: 34, delay: .05 }}>
        <div className="rm-w-tira" role="list">
          {w.tours.map((t, i) => (
            <a key={i} role="listitem" className="rm-w-lugar rm-w-tour" href={t.url} target="_blank" rel="noopener sponsored" onClick={() => haptic('toque')}>
              {t.foto && <span className="rm-w-foto"><img src={t.foto} alt="" loading="lazy" /></span>}
              <b>{t.titulo}</b>
              {t.calificacion != null && (
                <span className="rm-w-cal">
                  <i aria-hidden style={{ ['--p' as any]: `${Math.round((t.calificacion / 5) * 100)}%` }} />
                  <strong>{t.calificacion.toFixed(1)}</strong>
                  {t.resenas ? <span>{t.resenas >= 1000 ? (t.resenas / 1000).toFixed(1).replace('.0', '') + ' mil' : t.resenas} reseñas</span> : null}
                  {t.duracion ? <span>{t.duracion}</span> : null}
                </span>
              )}
              <em>{t.precio ? `Desde $${t.precio.toLocaleString('es-MX')} · ` : ''}Ver y reservar</em>
            </a>
          ))}
        </div>
        <p className="rm-w-nota">Reservas y pagos seguros con Viator</p>
      </motion.div>
    );
  }
  const mapa = estado.lat != null && estado.lng != null ? `https://maps.google.com/?q=${estado.lat},${estado.lng}` : '';
  const tel = (w.contacto?.tel || '').replace(/\D/g, '');
  const wa = tel ? `https://wa.me/${tel.length === 10 ? '52' + tel : tel}?text=${encodeURIComponent(`Necesito ayuda. Te escribo desde RideMe.${mapa ? ' Estoy aquí: ' + mapa : ''}`)}` : '';
  const avisar = async () => {
    haptic('aviso'); setAvisado(true);
    try { await fetch('/api/panico', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ accion: 'activar', lat: estado.lat, lng: estado.lng }) }); } catch {}
  };
  return (
    <motion.div className="rm-w rm-w-alerta" role="alert" initial={{ opacity: 0, scale: .97 }} animate={{ opacity: 1, scale: 1 }} transition={{ type: 'spring', stiffness: 460, damping: 30 }}>
      <p>¿Estás bien? Ayuda en un toque:</p>
      <a href="tel:911" className="rm-w-btn rm-w-btn--rojo" data-haptic="aviso">Llamar al 911</a>
      {wa && <a href={wa} target="_blank" rel="noreferrer" className="rm-w-btn" data-haptic="toque">Avisar a {w.contacto?.nombre || 'mi contacto'} por WhatsApp</a>}
      <button type="button" className="rm-w-btn" onClick={avisar} disabled={avisado}>{avisado ? 'Una persona de RideMe ya va a atenderte' : 'Avisar a una persona de RideMe'}</button>
    </motion.div>
  );
}

const CSS = `
.rm-comp{position:fixed;left:0;right:0;bottom:0;z-index:40;padding:40px 12px calc(env(safe-area-inset-bottom) + 4px);pointer-events:none}
.rm-comp::before{content:"";position:absolute;left:0;right:0;top:-70px;bottom:0;z-index:-1;pointer-events:none;background:linear-gradient(180deg,rgba(0,0,0,0) 0%,rgba(0,0,0,.62) 32%,rgba(0,0,0,.88) 70%,rgba(0,0,0,.94) 100%)}
.rm-comp[data-compacto="1"]{padding-top:12px}
.rm-comp[data-compacto="1"] .rm-hilo-lista{max-height:18vh}
.rm-comp>*{pointer-events:auto;max-width:560px;margin-left:auto;margin-right:auto}
@media(min-width:768px){.rm-comp{left:80px}}
/* Una sola píldora de cristal: escribes, hablas o mandas, todo adentro */
.rm-comp-barra{display:flex;align-items:center;gap:8px;min-height:58px;padding:6px 6px 6px 8px;border-radius:999px;
 background:var(--vidrio-alto);-webkit-backdrop-filter:var(--vidrio-blur);backdrop-filter:var(--vidrio-blur);
 box-shadow:var(--vidrio-luz),var(--vidrio-canto);transition:box-shadow var(--t-rapido) var(--e-suave)}
.rm-comp-barra{position:relative;isolation:isolate;overflow:hidden}
.rm-comp-barra::before{content:"";position:absolute;inset:0;border-radius:inherit;padding:1px;z-index:2;pointer-events:none;
 background:conic-gradient(from var(--rm-giro,0deg),rgba(198,244,50,0) 0deg,rgba(198,244,50,.75) 70deg,rgba(198,244,50,0) 150deg,rgba(198,244,50,0) 220deg,rgba(198,244,50,.45) 290deg,rgba(198,244,50,0) 360deg);
 -webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask-composite:exclude;animation:rmGiro 7s linear infinite}
@property --rm-giro{syntax:'<angle>';inherits:false;initial-value:0deg}
@keyframes rmGiro{to{--rm-giro:360deg}}
.rm-malla{position:absolute;inset:-40% -10%;z-index:-1;pointer-events:none;filter:blur(18px);opacity:.55}
.rm-malla b{position:absolute;width:46%;height:120%;border-radius:50%;background:radial-gradient(closest-side,rgba(198,244,50,.42),rgba(198,244,50,0));animation:rmMalla 9s ease-in-out infinite alternate}
.rm-malla b:nth-child(1){left:-6%;top:-10%}
.rm-malla b:nth-child(2){left:30%;top:10%;background:radial-gradient(closest-side,rgba(150,200,30,.38),rgba(150,200,30,0));animation-duration:11s;animation-delay:-3s}
.rm-malla b:nth-child(3){left:62%;top:-14%;animation-duration:13s;animation-delay:-6s}
@keyframes rmMalla{0%{transform:translate(0,0) scale(1)}50%{transform:translate(18%,12%) scale(1.15)}100%{transform:translate(-14%,-8%) scale(.92)}}
.rm-comp-barra[data-vivo="1"] .rm-malla{opacity:.9}
.rm-comp-barra[data-vivo="1"] .rm-malla b{animation-duration:3.2s}
.rm-comp-barra[data-vivo="1"]::before{animation-duration:2.2s}
.rm-seeker{display:inline-flex;align-items:center;gap:7px;margin:0 0 7px 14px;padding:4px 10px 4px 8px;border-radius:999px;pointer-events:none;
 font-size:12px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:#E6FF8A;background:rgba(10,12,8,.72);box-shadow:inset 0 0 0 1px rgba(198,244,50,.28)}
.rm-seeker i{width:7px;height:7px;border-radius:50%;background:#C6F432;box-shadow:0 0 8px rgba(198,244,50,.8);animation:rmLatido 2.4s ease-in-out infinite}
.rm-seeker[data-vivo="1"] i{animation-duration:.7s}
@keyframes rmLatido{0%,100%{transform:scale(.8);opacity:.7}50%{transform:scale(1.15);opacity:1}}
@media (prefers-reduced-motion:reduce){.rm-malla b,.rm-comp-barra::before,.rm-seeker i{animation:none}}
.rm-comp-barra:focus-within{box-shadow:var(--vidrio-luz),inset 0 0 0 1px rgba(214,255,58,.55),0 0 0 4px rgba(214,255,58,.10)}
.rm-mas{width:40px;height:40px;border-radius:50%;border:0;display:grid;place-items:center;cursor:pointer;color:#FFFFFF;
 background:rgba(255,255,255,.08);box-shadow:inset 0 1px 0 rgba(255,255,255,.18),inset 0 0 0 1px rgba(255,255,255,.08);transition:transform var(--t-rapido) var(--e-resorte),background var(--t-rapido)}
.rm-mas[data-abierto="1"]{transform:rotate(45deg);color:#D6FF3A}
.rm-cajon{overflow:hidden}
.rm-cajon-in{margin-bottom:10px;padding:12px;border-radius:24px;background:rgba(14,16,12,.94);-webkit-backdrop-filter:var(--vidrio-blur);backdrop-filter:var(--vidrio-blur);
 box-shadow:var(--vidrio-luz),inset 0 0 0 1px rgba(255,255,255,.07)}
.rm-cajon-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.rm-pieza{display:flex;flex-direction:column;align-items:center;gap:7px;padding:12px 4px 10px;border:0;border-radius:18px;cursor:pointer;color:#fff;
 background:rgba(255,255,255,.06);box-shadow:inset 0 1px 0 rgba(255,255,255,.1)}
.rm-pieza-ico{width:44px;height:44px;border-radius:14px;display:grid;place-items:center;color:#E9FF8A;
 background:radial-gradient(120% 120% at 30% 15%,rgba(214,255,58,.22),rgba(214,255,58,.05) 60%,rgba(0,0,0,0));box-shadow:inset 0 1px 0 rgba(255,255,255,.18),inset 0 -6px 10px rgba(0,0,0,.35),0 6px 14px -8px rgba(214,255,58,.5)}
.rm-pieza-ico .r{fill:rgba(214,255,58,.22)}
.rm-pieza-n{font-size:12px;font-weight:650;letter-spacing:-.01em;color:#F2F5EC}
.rm-cajon-aviso{display:grid;gap:6px;padding:4px 4px 2px}
.rm-cajon-t{margin:0;color:#fff;font-size:15px;font-weight:750}
.rm-cajon-d{margin:0;color:var(--tx2);font-size:13px;line-height:1.45}
.rm-cajon-volver{justify-self:start;margin-top:4px;padding:6px 0;border:0;background:none;color:#D6FF3A;font-size:13px;font-weight:700;cursor:pointer}
.rm-adj{display:flex;align-items:center;gap:10px;margin:0 0 8px;padding:6px 6px 6px 6px;border-radius:16px;max-width:320px;
 background:rgba(16,18,14,.8);-webkit-backdrop-filter:var(--vidrio-blur);backdrop-filter:var(--vidrio-blur);box-shadow:var(--vidrio-luz),inset 0 0 0 1px rgba(255,255,255,.08)}
.rm-adj img,.rm-adj-doc{width:42px;height:42px;border-radius:10px;object-fit:cover;flex-shrink:0}
.rm-adj-doc{display:grid;place-items:center;background:rgba(214,255,58,.14);color:#D6FF3A;font-size:11px;font-weight:800}
.rm-adj-n{flex:1;min-width:0;color:#fff;font-size:13px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rm-adj button{width:30px;height:30px;border-radius:50%;border:0;display:grid;place-items:center;background:rgba(255,255,255,.1);color:#fff;cursor:pointer}
.rm-bur-foto{display:block;width:100%;max-width:220px;border-radius:14px;margin:0 0 8px}
.rm-comp-campo{flex:1;display:flex;align-items:center;min-height:46px;padding:0 4px 0 4px;cursor:text}
.rm-comp-campo input{flex:1;min-width:0;background:transparent;border:0;outline:0;color:#FFFFFF;font-size:16px;font-weight:550;letter-spacing:-.01em;-webkit-user-select:text;user-select:text}
.rm-comp-campo input::placeholder{color:var(--tx3);font-weight:500}
.rm-comp-orb{flex-shrink:0;width:46px;height:46px;border-radius:50%;border:0;display:grid;place-items:center;cursor:pointer;color:#0B1100;
 background:radial-gradient(circle at 34% 26%,#F7FFC9 0%,#E2FF5C 24%,#C6F432 58%,#94C010 100%);
 box-shadow:inset 0 1px 1px rgba(255,255,255,.75),inset 0 -5px 9px rgba(60,90,0,.42),0 8px 18px -8px rgba(198,244,50,.75)}
.rm-comp-orb:active:not(:disabled){transform:scale(.9);box-shadow:inset 0 3px 8px rgba(60,90,0,.55)}
.rm-comp-orb:disabled{opacity:.55;cursor:progress}
.rm-comp-orb--on{animation:rmLatido 1.3s ease-in-out infinite}
@keyframes rmLatido{50%{box-shadow:0 0 0 9px rgba(198,244,50,.14),inset 0 1px 1px rgba(255,255,255,.7),inset 0 -5px 9px rgba(60,90,0,.4)}}
.rm-comp-x{flex-shrink:0;width:40px;height:40px;border-radius:50%;display:grid;place-items:center;cursor:pointer;color:#FFFFFF;
 background:rgba(255,255,255,.08);box-shadow:inset 0 1px 0 rgba(255,255,255,.2),inset 0 0 0 1px rgba(255,255,255,.1)}
.rm-comp-onda{flex:1;display:flex;align-items:center;gap:10px;min-height:46px;padding:0 8px}
.rm-comp-rec{width:9px;height:9px;border-radius:50%;background:#FF453A;box-shadow:0 0 10px #FF453A;animation:rmParpadeo 1s steps(2) infinite}
@keyframes rmParpadeo{50%{opacity:.35}}
.rm-comp-barras{flex:1;display:flex;align-items:center;justify-content:center;gap:3px;height:24px}
.rm-comp-barras i{display:block;width:3px;height:24px;border-radius:3px;background:#D6FF3A;transform-origin:center;transition:transform .08s linear}
.rm-comp-seg{color:#FFFFFF;font-weight:700;font-size:13.5px;font-variant-numeric:tabular-nums}
/* La conversación: vidrio, burbujas con aire, tarjetas que se pueden tocar */
.rm-hilo{margin-bottom:10px;border-radius:26px;padding:10px 10px 12px;
 background:rgba(14,16,12,.96);-webkit-backdrop-filter:var(--vidrio-blur);backdrop-filter:var(--vidrio-blur);box-shadow:var(--vidrio-luz),var(--vidrio-canto)}
.rm-hilo-cab{display:flex;align-items:center;justify-content:space-between;padding:0 4px 6px}
.rm-hilo-cab button{width:32px;height:32px;border-radius:50%;display:grid;place-items:center;color:#FFFFFF;cursor:pointer;
 background:rgba(255,255,255,.08);box-shadow:inset 0 1px 0 rgba(255,255,255,.18),inset 0 0 0 1px rgba(255,255,255,.08)}
.rm-hilo-sello{display:flex;align-items:center;gap:7px;font-size:11px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:var(--tx2)}
.rm-hilo-sello i{width:7px;height:7px;border-radius:50%;background:#C6F432;box-shadow:0 0 8px #C6F432}
.rm-hilo-lista{display:flex;flex-direction:column;gap:8px;max-height:34vh;overflow-y:auto;overscroll-behavior:contain;padding:2px 2px 4px}
.rm-bur{margin:0;max-width:86%;padding:10px 14px;border-radius:20px;font-size:15px;line-height:1.42;font-weight:500;text-wrap:pretty}
.rm-bur-yo{align-self:flex-end;background:linear-gradient(180deg,#E8FF7C,#C6F432);color:#0B1100;font-weight:600;border-bottom-right-radius:6px;box-shadow:inset 0 1px 0 rgba(255,255,255,.55)}
.rm-bur-ia{align-self:flex-start;background:rgba(255,255,255,.08);color:#FFFFFF;border-bottom-left-radius:6px;box-shadow:inset 0 1px 0 rgba(255,255,255,.14),inset 0 0 0 1px rgba(255,255,255,.07)}
.rm-puntos{display:flex;gap:5px;align-items:center;min-height:40px}
.rm-puntos span{width:7px;height:7px;border-radius:50%;background:#D6FF3A;animation:rmPunto 1s infinite ease-in-out}
.rm-puntos span:nth-child(2){animation-delay:.15s}.rm-puntos span:nth-child(3){animation-delay:.3s}
@keyframes rmPunto{0%,80%,100%{opacity:.3;transform:translateY(0)}40%{opacity:1;transform:translateY(-3px)}}
.rm-comp-pedir{width:100%;margin-top:10px;min-height:52px;border-radius:18px;border:0;cursor:pointer;color:#0B1100;font-family:var(--font-display);font-weight:800;font-size:16.5px;letter-spacing:-.01em;
 background:linear-gradient(180deg,#EFFF8A,#C6F432 55%,#A9D41C);box-shadow:inset 0 1px 0 rgba(255,255,255,.65),inset 0 -3px 0 rgba(80,100,0,.3),0 12px 26px -12px rgba(198,244,50,.85)}
/* Widgets dentro del chat */
.rm-w{align-self:stretch;display:flex;flex-direction:column;gap:6px}
.rm-w-tira{display:flex;gap:8px;overflow-x:auto;scroll-snap-type:x mandatory;padding:2px 2px 6px;scrollbar-width:none}
.rm-w-tira::-webkit-scrollbar{display:none}
.rm-w-lugar{flex:0 0 78%;scroll-snap-align:start;display:flex;flex-direction:column;gap:4px;padding:12px 14px;border-radius:18px;text-align:left;color:#fff;
 background:rgba(255,255,255,.07);box-shadow:inset 0 1px 0 rgba(255,255,255,.16),inset 0 0 0 1px rgba(255,255,255,.08)}
.rm-w-lugar b{font-size:15px;font-weight:700;letter-spacing:-.01em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rm-w-lugar small{font-size:12.5px;color:var(--tx2);line-height:1.35;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.rm-w-cal{display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:12px;color:var(--tx2)}
.rm-w-cal i{width:52px;height:9px;flex:none;background:linear-gradient(90deg,#D6FF3A var(--p),rgba(255,255,255,.18) var(--p));
 -webkit-mask:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 50 9'%3E%3Cg fill='%23000'%3E%3Ccircle cx='4.5' cy='4.5' r='3.6'/%3E%3Ccircle cx='15' cy='4.5' r='3.6'/%3E%3Ccircle cx='25.5' cy='4.5' r='3.6'/%3E%3Ccircle cx='36' cy='4.5' r='3.6'/%3E%3Ccircle cx='46.5' cy='4.5' r='3.6'/%3E%3C/g%3E%3C/svg%3E") center/100% 100% no-repeat;
 mask:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 50 9'%3E%3Cg fill='%23000'%3E%3Ccircle cx='4.5' cy='4.5' r='3.6'/%3E%3Ccircle cx='15' cy='4.5' r='3.6'/%3E%3Ccircle cx='25.5' cy='4.5' r='3.6'/%3E%3Ccircle cx='36' cy='4.5' r='3.6'/%3E%3Ccircle cx='46.5' cy='4.5' r='3.6'/%3E%3C/g%3E%3C/svg%3E") center/100% 100% no-repeat}
.rm-w-cal strong{color:#fff;font-weight:800;font-size:12.5px}
.rm-w-cal span+span::before{content:'·';margin-right:6px;opacity:.5}
.rm-w-rec{min-width:150px}
.rm-w-rec img{width:44px;height:44px;border-radius:10px;object-fit:contain;background:#fff;margin-bottom:6px}
.rm-w-tour{text-decoration:none;padding:0 0 12px;overflow:hidden;background:linear-gradient(180deg,rgba(26,29,22,.97),rgba(16,18,14,.98))!important;backdrop-filter:blur(18px);-webkit-backdrop-filter:blur(18px)}
.rm-w-tour>b,.rm-w-tour>.rm-w-cal,.rm-w-tour>em{margin-left:14px;margin-right:14px}
.rm-w-tour>b{white-space:normal;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;line-height:1.25}
.rm-w-foto{display:block;height:108px;margin-bottom:6px;background:rgba(255,255,255,.06)}
.rm-w-foto img{width:100%;height:100%;object-fit:cover;display:block}
.rm-w-nota{margin:2px 4px 0;font-size:11.5px;color:var(--tx2)}
.rm-w-ab{color:#7CFFB2}.rm-w-ce{color:#FF8A80}
.rm-w-lugar q{font-size:12.5px;color:var(--tx2);line-height:1.38;font-style:italic;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;quotes:'“' '”'}
.rm-w-lugar em{font-style:normal;font-size:12px;font-weight:700;color:#D6FF3A;margin-top:4px}
.rm-w-alerta{display:grid;gap:8px;padding:12px;border-radius:20px;background:rgba(255,69,58,.14);box-shadow:inset 0 1px 0 rgba(255,255,255,.14),inset 0 0 0 1px rgba(255,69,58,.4)}
.rm-w-alerta p{margin:0;color:#fff;font-weight:700;font-size:14.5px}
.rm-w-btn{display:flex;align-items:center;justify-content:center;gap:8px;min-height:48px;border-radius:14px;font-weight:800;font-size:15px;text-decoration:none;color:#fff;
 background:rgba(255,255,255,.1);box-shadow:inset 0 1px 0 rgba(255,255,255,.2),inset 0 0 0 1px rgba(255,255,255,.12)}
.rm-w-btn--rojo{background:linear-gradient(180deg,#FF6A5F,#E5281C);box-shadow:inset 0 1px 0 rgba(255,255,255,.4),0 10px 22px -10px rgba(255,59,48,.8)}
@media (prefers-reduced-motion: reduce){.rm-comp-orb--on,.rm-comp-rec,.rm-puntos span{animation:none}}
`;
