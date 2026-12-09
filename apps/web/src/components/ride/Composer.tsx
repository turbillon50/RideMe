'use client';
// Composer de RideMe: pides tu viaje escribiendo o hablando. La IA arma el viaje;
// el pasajero siempre confirma con su dedo (la IA nunca pide ni cobra sola).
import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { haptic } from '@/lib/haptics';

export type CambiosIA = { origen: string; origenAqui: boolean; destino: string; vehiculo: '' | 'standard' | 'comfort' | 'xl'; tarifa: number; pago: '' | 'cash' | 'card' };
type Turno = { autor: 'yo' | 'ia'; texto: string; listo?: boolean };
type Estado = { pickup: string; destination: string; vehicleType: string; price: number; paymentMethod: string };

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
        body: JSON.stringify({ ...cuerpo, historial: previo, estado }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || 'No te entendí');
      if (cuerpo.audio) setHilo((h) => [...h, { autor: 'yo', texto: d.transcripcion || '(audio)' }]);
      await onCambios(d.cambios);
      setHilo((h) => [...h, { autor: 'ia', texto: d.respuesta, listo: d.listo }]);
      haptic('suave');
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
    <div className="rm-comp" data-compacto={compacto ? '1' : '0'} role="region" aria-label="Pide tu viaje con la IA">
      {arriba}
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
                <motion.p key={i} className={t.autor === 'yo' ? 'rm-bur rm-bur-yo' : 'rm-bur rm-bur-ia'}
                  initial={{ opacity: 0, y: 8, scale: .98 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: .22 }}>
                  {t.texto}
                </motion.p>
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

const CSS = `
.rm-comp{position:fixed;left:0;right:0;bottom:0;z-index:40;padding:28px 14px calc(env(safe-area-inset-bottom) + 12px);
 background:linear-gradient(180deg,rgba(0,0,0,0),rgba(0,0,0,.86) 18%,#000 46%);pointer-events:none}
.rm-comp[data-compacto="1"]{padding-top:10px;background:linear-gradient(180deg,rgba(0,0,0,0),#000 30%)}
.rm-comp[data-compacto="1"] .rm-comp-campo,.rm-comp[data-compacto="1"] .rm-comp-onda{min-height:46px}
.rm-comp[data-compacto="1"] .rm-comp-orb{width:46px;height:46px}
.rm-comp[data-compacto="1"] .rm-comp-campo input{font-size:15px}
.rm-comp[data-compacto="1"] .rm-hilo-lista{max-height:18vh}
.rm-comp>*{pointer-events:auto;max-width:560px;margin-left:auto;margin-right:auto}
@media(min-width:768px){.rm-comp{left:80px}}
.rm-comp-barra{display:flex;align-items:center;gap:10px}
.rm-comp-campo{flex:1;display:flex;align-items:center;min-height:58px;padding:0 20px;border-radius:999px;cursor:text;
 background:#000;border:1px solid rgba(198,244,50,.5);
 box-shadow:inset 0 4px 10px rgba(0,0,0,.95),inset 0 -1px 0 rgba(255,255,255,.08),0 0 0 4px rgba(198,244,50,.06),0 16px 32px -16px rgba(0,0,0,.95);transition:border-color .16s,box-shadow .16s}
.rm-comp-campo:focus-within{border-color:#D6FF3A;box-shadow:inset 0 4px 10px rgba(0,0,0,.95),0 0 0 4px rgba(198,244,50,.18),0 0 26px -6px rgba(198,244,50,.45)}
.rm-comp-campo input{flex:1;min-width:0;background:transparent;border:0;outline:0;color:#FFFFFF;font-size:16px;font-weight:600}
.rm-comp-campo input::placeholder{color:#C4CEBC;font-weight:600}
.rm-comp-orb{flex-shrink:0;width:58px;height:58px;border-radius:50%;border:0;display:grid;place-items:center;cursor:pointer;color:#000;
 background:radial-gradient(circle at 34% 26%,#F4FFB8 0%,#DFFF5A 22%,#C6F432 55%,#8DB80F 100%);
 box-shadow:0 0 0 3px #000,0 0 0 4px rgba(198,244,50,.55),0 14px 28px -10px rgba(198,244,50,.6),inset 0 -6px 10px rgba(60,90,0,.45),inset 0 4px 6px rgba(255,255,255,.6);-webkit-tap-highlight-color:transparent}
.rm-comp-orb:disabled{opacity:.55;cursor:progress}
.rm-comp-orb--on{animation:rmLatido 1.3s ease-in-out infinite}
@keyframes rmLatido{50%{box-shadow:0 0 0 10px rgba(198,244,50,.12),0 12px 26px -10px rgba(198,244,50,.7),inset 0 -6px 10px rgba(60,90,0,.4),inset 0 6px 10px rgba(255,255,255,.55)}}
.rm-comp-x{flex-shrink:0;width:46px;height:46px;border-radius:50%;display:grid;place-items:center;cursor:pointer;color:#FFFFFF;
 background:linear-gradient(180deg,#1C1C1C,#0A0A0A);border:1px solid rgba(255,255,255,.22)}
.rm-comp-onda{flex:1;display:flex;align-items:center;gap:12px;min-height:54px;padding:0 16px;border-radius:999px;background:#0A0A0A;border:1px solid #C6F432}
.rm-comp-rec{width:10px;height:10px;border-radius:50%;background:#FF3B30;box-shadow:0 0 10px #FF3B30;animation:rmParpadeo 1s steps(2) infinite}
@keyframes rmParpadeo{50%{opacity:.35}}
.rm-comp-barras{flex:1;display:flex;align-items:center;justify-content:center;gap:3px;height:26px}
.rm-comp-barras i{display:block;width:3px;height:26px;border-radius:3px;background:#C6F432;transform-origin:center;transition:transform .08s linear}
.rm-comp-seg{color:#FFFFFF;font-weight:700;font-size:14px;font-variant-numeric:tabular-nums}
.rm-hilo{margin-bottom:10px;border-radius:22px;padding:10px 12px 12px;background:rgba(10,10,10,.96);border:1px solid rgba(198,244,50,.32);
 backdrop-filter:blur(18px);-webkit-backdrop-filter:blur(18px);box-shadow:0 24px 50px -20px rgba(0,0,0,.95),inset 0 1px 0 rgba(255,255,255,.07)}
.rm-hilo-cab{display:flex;align-items:center;justify-content:space-between;margin-bottom:6px}
.rm-hilo-cab button{width:32px;height:32px;border-radius:50%;display:grid;place-items:center;border:1px solid rgba(255,255,255,.16);background:#141414;color:#FFFFFF;cursor:pointer}
.rm-hilo-sello{display:flex;align-items:center;gap:7px;font-size:11.5px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:#D6FF3A}
.rm-hilo-sello i{width:8px;height:8px;border-radius:50%;background:#C6F432;box-shadow:0 0 8px #C6F432}
.rm-hilo-lista{display:flex;flex-direction:column;gap:8px;max-height:34vh;overflow-y:auto;overscroll-behavior:contain;padding:2px}
.rm-bur{margin:0;max-width:86%;padding:10px 14px;border-radius:18px;font-size:15px;line-height:1.4;font-weight:500}
.rm-bur-yo{align-self:flex-end;background:#C6F432;color:#000;font-weight:600;border-bottom-right-radius:6px}
.rm-bur-ia{align-self:flex-start;background:#1C1C1C;color:#FFFFFF;border:1px solid rgba(255,255,255,.12);border-bottom-left-radius:6px}
.rm-puntos{display:flex;gap:5px;align-items:center;min-height:40px}
.rm-puntos span{width:7px;height:7px;border-radius:50%;background:#C6F432;animation:rmPunto 1s infinite ease-in-out}
.rm-puntos span:nth-child(2){animation-delay:.15s}.rm-puntos span:nth-child(3){animation-delay:.3s}
@keyframes rmPunto{0%,80%,100%{opacity:.3;transform:translateY(0)}40%{opacity:1;transform:translateY(-3px)}}
.rm-comp-pedir{width:100%;margin-top:10px;min-height:50px;border-radius:16px;border:0;cursor:pointer;color:#000;font-weight:800;font-size:16px;
 background:linear-gradient(180deg,#E6FF7A,#C6F432 55%,#A9D41C);box-shadow:0 12px 24px -12px rgba(198,244,50,.8),inset 0 1px 0 rgba(255,255,255,.6)}
@media (prefers-reduced-motion: reduce){.rm-comp-orb--on,.rm-comp-rec,.rm-puntos span{animation:none}}
`;
