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
type Widget = { tipo: 'lugares'; lugares: LugarW[] } | { tipo: 'emergencia'; contacto?: { nombre?: string; tel?: string } };
type Turno = { autor: 'yo' | 'ia'; texto: string; listo?: boolean; widget?: Widget };
type Estado = { pickup: string; destination: string; vehicleType: string; price: number; paymentMethod: string; lat?: number; lng?: number };

const MAX_SEG = 30;

function aBase64(b: Blob): Promise<string> {
  return new Promise((ok, mal) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).split(',')[1] || '');
    r.onerror = mal;
    r.readAsDataURL(b);
  });
}

export function Composer({ estado, onCambios, onPedir, puedePedir, pidiendo, arriba, extra, compacto = false }: {
  estado: Estado;
  arriba?: React.ReactNode;
  extra?: React.ReactNode;
  compacto?: boolean;
  onCambios: (c: CambiosIA) => Promise<void> | void;
  onPedir: () => void;
  puedePedir: boolean;
  pidiendo: boolean;
}) {
  const [texto, setTexto] = useState('');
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

  const mandar = async (cuerpo: { texto?: string; audio?: string; mime?: string }) => {
    setVerHilo(true); setPensando(true);
    const previo = hilo.slice(-10).map(({ autor, texto }) => ({ autor, texto }));
    if (cuerpo.texto) setHilo((h) => [...h, { autor: 'yo', texto: cuerpo.texto! }]);
    try {
      const r = await fetch('/api/pedir-ia', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ...cuerpo, historial: previo, estado, contexto: contexto() }),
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
    if (!t || pensando) return;
    setTexto(''); haptic('toque');
    mandar({ texto: t });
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
    <div className="rm-comp rm-escala" data-compacto={compacto ? '1' : '0'} role="region" aria-label="Pide tu viaje con la IA">
      {!(verHilo && (hilo.length > 0 || pensando)) && arriba}
      <AnimatePresence>
        {verHilo && (hilo.length > 0 || pensando) && (
          <motion.div className="rm-hilo" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 14 }}
            transition={{ type: 'spring', stiffness: 380, damping: 32 }}>
            <div className="rm-hilo-cab">
              <span className="rm-hilo-sello"><i />RideMe IA</span>
              <button type="button" onClick={() => { setVerHilo(false); haptic('toque'); }} aria-label="Ocultar conversación">
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M6 9l6 6 6-6" /></svg>
              </button>
            </div>
            <div className="rm-hilo-lista" ref={listaRef}>
              {hilo.map((t, i) => (
                <div key={i} style={{ display: 'contents' }}>
                  <motion.p className={t.autor === 'yo' ? 'rm-bur rm-bur-yo' : 'rm-bur rm-bur-ia'}
                    initial={{ opacity: 0, y: 8, scale: .98 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ type: 'spring', stiffness: 520, damping: 34 }}>
                    {t.texto}
                  </motion.p>
                  {t.widget && <WidgetIA w={t.widget} estado={estado} onLugar={(l) => mandar({ texto: `Llévame a ${l.nombre}${l.direccion ? ', ' + l.direccion : ''}` })} />}
                </div>
              ))}
              {pensando && <p className="rm-bur rm-bur-ia rm-puntos" aria-label="Pensando"><span /><span /><span /></p>}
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

      <div className="rm-comp-barra">
        {!grabando ? (
          <>
            <div className="rm-comp-campo" onClick={() => campo.current?.focus()}>
              <input ref={campo} value={texto} onChange={(e) => setTexto(e.target.value)}
                onFocus={() => { if (hilo.length) setVerHilo(true); }}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); enviarTexto(); } }}
                placeholder={compacto ? 'Cámbiale algo con tu voz o escribiendo…' : hilo.length ? 'Escríbele a la IA…' : 'Ej. Llévame al aeropuerto, ofrezco 180'} enterKeyHint="send" aria-label="Escribe a dónde vas" />
            </div>
            {texto.trim() ? (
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
      {extra}
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
    </div>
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
.rm-comp{position:fixed;left:0;right:0;bottom:0;z-index:40;padding:40px 12px calc(env(safe-area-inset-bottom) + 10px);pointer-events:none}
.rm-comp[data-compacto="1"]{padding-top:12px}
.rm-comp[data-compacto="1"] .rm-hilo-lista{max-height:18vh}
.rm-comp>*{pointer-events:auto;max-width:560px;margin-left:auto;margin-right:auto}
@media(min-width:768px){.rm-comp{left:80px}}
/* Una sola píldora de cristal: escribes, hablas o mandas, todo adentro */
.rm-comp-barra{display:flex;align-items:center;gap:8px;min-height:58px;padding:6px 6px 6px 8px;border-radius:999px;
 background:var(--vidrio-alto);-webkit-backdrop-filter:var(--vidrio-blur);backdrop-filter:var(--vidrio-blur);
 box-shadow:var(--vidrio-luz),var(--vidrio-canto);transition:box-shadow var(--t-rapido) var(--e-suave)}
.rm-comp-barra:focus-within{box-shadow:var(--vidrio-luz),inset 0 0 0 1px rgba(214,255,58,.55),0 0 0 4px rgba(214,255,58,.10)}
.rm-comp-campo{flex:1;display:flex;align-items:center;min-height:46px;padding:0 4px 0 12px;cursor:text}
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
 background:rgba(16,18,14,.74);-webkit-backdrop-filter:var(--vidrio-blur);backdrop-filter:var(--vidrio-blur);box-shadow:var(--vidrio-luz),var(--vidrio-canto)}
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
