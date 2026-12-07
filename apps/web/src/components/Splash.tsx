'use client';
// Splash de carga de la casa (Luis 28-nov: toda app arranca con splash). Una vez por sesión. Vulcano.
import { useEffect, useState } from 'react';
import { LogoMark } from './Logo';

export function Splash() {
  const [fase, setFase] = useState<'on' | 'saliendo' | 'off'>('on');
  useEffect(() => {
    let visto = false;
    try { visto = sessionStorage.getItem('rideme-splash') === '1'; sessionStorage.setItem('rideme-splash', '1'); } catch {}
    if (visto) { setFase('off'); return; }
    const t0 = performance.now();
    const cerrar = () => {
      const espera = Math.max(0, 1100 - (performance.now() - t0));
      setTimeout(() => { setFase('saliendo'); setTimeout(() => setFase('off'), 450); }, espera);
    };
    if (document.readyState === 'complete') cerrar(); else window.addEventListener('load', cerrar, { once: true });
    const tope = setTimeout(cerrar, 2600);
    return () => clearTimeout(tope);
  }, []);
  if (fase === 'off') return null;
  return (
    <div aria-hidden="true" className="rm-splash" data-fase={fase}>
      <div className="rm-splash-in">
        <div className="rm-splash-mark"><LogoMark size={76} /></div>
        <div className="rm-splash-word">Ride<span>Me</span></div>
        <div className="rm-splash-bar"><i /></div>
      </div>
    </div>
  );
}
