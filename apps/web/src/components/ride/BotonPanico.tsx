'use client';
// Botón de pánico (Luis 8-dic-2026): se MANTIENE presionado 1.5 s para que no se active por accidente.
// Al activarse avisa al panel en vivo y por correo con la ubicación, sigue mandando la ubicación
// y deja a la mano el 911 y compartir el viaje.
import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { haptic } from '@/lib/haptics';

const MANTENER = 1500;

function posicion(): Promise<{ lat: number; lng: number } | null> {
  return new Promise((ok) => {
    if (!('geolocation' in navigator)) return ok(null);
    navigator.geolocation.getCurrentPosition((p) => ok({ lat: p.coords.latitude, lng: p.coords.longitude }), () => ok(null), { enableHighAccuracy: true, timeout: 6000, maximumAge: 10000 });
  });
}

export function BotonPanico({ rideId, rol = 'pasajero', onCompartir }: { rideId?: string; rol?: 'pasajero' | 'conductor'; onCompartir?: () => void }) {
  const [avance, setAvance] = useState(0);
  const [activa, setActiva] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState('');
  const t0 = useRef(0), raf = useRef(0), pulsos = useRef(0);

  const soltar = () => { cancelAnimationFrame(raf.current); if (!activa) setAvance(0); pulsos.current = 0; };
  const empezar = () => {
    if (activa || enviando) return;
    t0.current = performance.now(); pulsos.current = 0; haptic('toque');
    const paso = (t: number) => {
      const k = Math.min(1, (t - t0.current) / MANTENER);
      setAvance(k);
      const n = Math.floor(k * 4);
      if (n > pulsos.current) { pulsos.current = n; haptic(n >= 3 ? 'aviso' : 'toque'); }
      if (k < 1) raf.current = requestAnimationFrame(paso); else activar();
    };
    raf.current = requestAnimationFrame(paso);
  };

  const activar = async () => {
    setEnviando(true); haptic('error');
    const p = await posicion();
    const r = await fetch('/api/panico', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ accion: 'activar', rideId, rol, ...(p || {}) }) }).then((x) => x.json()).catch(() => null);
    setEnviando(false); setActiva(true); setAvance(1);
    setAviso(r?.ok ? 'Alerta enviada. Una persona de RideMe ya la está viendo.' : 'No pudimos avisar a RideMe. Llama al 911 ahora.');
  };

  // Mientras la alerta esté abierta, la ubicación se actualiza sola cada 20 s
  useEffect(() => {
    if (!activa) return;
    const id = setInterval(async () => { const p = await posicion(); if (p) fetch('/api/panico', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ accion: 'ubicacion', ...p }) }).catch(() => {}); }, 20000);
    return () => clearInterval(id);
  }, [activa]);

  const estoyBien = async () => {
    haptic('exito');
    await fetch('/api/panico', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ accion: 'cancelar' }) }).catch(() => {});
    setActiva(false); setAvance(0); setAviso('');
  };

  const R = 30, C = 2 * Math.PI * R;
  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <div className="rmp">
        <button type="button" className={`rmp-boton ${avance > 0 && !activa ? 'is-carga' : ''} ${activa ? 'is-activa' : ''}`}
          aria-label="Botón de pánico: mantén presionado"
          onPointerDown={(e) => { e.preventDefault(); empezar(); }} onPointerUp={soltar} onPointerLeave={soltar} onPointerCancel={soltar}
          onContextMenu={(e) => e.preventDefault()}>
          <svg className="rmp-aro" viewBox="0 0 68 68" aria-hidden>
            <circle cx="34" cy="34" r={R} fill="none" stroke="rgba(255,255,255,.14)" strokeWidth="4" />
            <circle cx="34" cy="34" r={R} fill="none" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round"
              strokeDasharray={C} strokeDashoffset={C * (1 - avance)} transform="rotate(-90 34 34)" />
          </svg>
          <span className="rmp-sos">{enviando ? '…' : 'SOS'}</span>
        </button>
        <div className="rmp-txt">
          <b>{activa ? 'Alerta activa' : 'Botón de pánico'}</b>
          <span>{activa ? 'Tu ubicación se sigue enviando' : 'Mantén presionado para pedir ayuda'}</span>
        </div>
      </div>

      <AnimatePresence>
        {activa && (
          <motion.div className="rmp-hoja" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 30 }} transition={{ type: 'spring', stiffness: 320, damping: 30 }}>
            <p className="rmp-aviso">{aviso}</p>
            <a className="rmp-911" href="tel:911" data-haptic="aviso">Llamar al 911</a>
            {onCompartir && <button type="button" className="rmp-sec" onClick={() => { haptic('toque'); onCompartir(); }}>Mandar mi viaje en vivo a alguien</button>}
            <button type="button" className="rmp-bien" onClick={estoyBien}>Ya estoy bien, cancelar alerta</button>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

const CSS = `
.rmp{display:flex;align-items:center;gap:14px;padding:12px 14px;border-radius:18px;background:var(--surface);border:1px solid rgba(255,77,77,.35);
 box-shadow:inset 0 1px 0 rgba(255,255,255,.05),0 12px 28px -16px rgba(0,0,0,.8)}
.rmp-boton{position:relative;flex-shrink:0;width:68px;height:68px;border-radius:50%;border:0;cursor:pointer;display:grid;place-items:center;touch-action:none;user-select:none;-webkit-user-select:none;
 background:radial-gradient(circle at 34% 26%,#FF9A9A 0%,#FF4D4D 32%,#C81E1E 72%,#7A0B0B 100%);
 box-shadow:0 10px 24px -8px rgba(255,60,60,.7),inset 0 -6px 12px rgba(80,0,0,.55),inset 0 3px 6px rgba(255,255,255,.4)}
.rmp-boton::before{content:'';position:absolute;top:6%;left:20%;width:60%;height:38%;border-radius:50%;background:linear-gradient(180deg,rgba(255,255,255,.6),rgba(255,255,255,0));pointer-events:none}
.rmp-boton.is-carga{transform:scale(.94)}
.rmp-boton.is-activa{animation:rmpLatido 1.1s ease-in-out infinite}
@keyframes rmpLatido{0%,100%{box-shadow:0 0 0 0 rgba(255,60,60,.6),inset 0 -6px 12px rgba(80,0,0,.55)}50%{box-shadow:0 0 0 14px rgba(255,60,60,0),inset 0 -6px 12px rgba(80,0,0,.55)}}
.rmp-aro{position:absolute;inset:0;width:100%;height:100%}
.rmp-sos{position:relative;font-family:var(--font-display);font-weight:800;font-size:17px;letter-spacing:.04em;color:#fff;text-shadow:0 1px 2px rgba(0,0,0,.4)}
.rmp-txt{display:flex;flex-direction:column;gap:2px;min-width:0}
.rmp-txt b{font-size:15px;color:#fff;font-weight:800}
.rmp-txt span{font-size:12.5px;color:var(--text-secondary);font-weight:600}
.rmp-hoja{margin-top:10px;display:grid;gap:8px;padding:14px;border-radius:18px;background:#120404;border:1px solid rgba(255,77,77,.5)}
.rmp-aviso{margin:0 0 2px;font-size:14px;font-weight:700;color:#FFD2D2}
.rmp-911{display:grid;place-items:center;height:54px;border-radius:16px;text-decoration:none;font-family:var(--font-display);font-weight:800;font-size:17px;color:#fff;
 background:linear-gradient(180deg,#FF6B6B,#D42121);box-shadow:0 12px 26px -10px rgba(255,60,60,.75),inset 0 -3px 0 rgba(90,0,0,.45),inset 0 1px 0 rgba(255,255,255,.45)}
.rmp-sec,.rmp-bien{height:48px;border-radius:14px;cursor:pointer;font-weight:800;font-size:14px}
.rmp-sec{border:1px solid var(--border-hover);background:var(--surface-2);color:#fff}
.rmp-bien{border:0;background:transparent;color:var(--text-secondary)}
`;
