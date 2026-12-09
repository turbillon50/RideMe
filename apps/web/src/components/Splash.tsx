'use client';
// Splash de RideMe (Luis 9-dic-2026): blanco total, solo la marca al centro. Al cargar, se va y entras al negro.
// Sin cochecitos ni adornos. Una vez por sesión. (La marca se cambia por el logo definitivo cuando se apruebe.)
import { useEffect, useState } from 'react';

export function Splash() {
  const [fase, setFase] = useState<'on' | 'saliendo' | 'off'>('on');
  useEffect(() => {
    let visto = false;
    try { visto = sessionStorage.getItem('rideme-splash') === '1'; sessionStorage.setItem('rideme-splash', '1'); } catch {}
    if (visto) { setFase('off'); return; }
    const t0 = performance.now();
    const cerrar = () => {
      const espera = Math.max(0, 1300 - (performance.now() - t0));
      setTimeout(() => { setFase('saliendo'); setTimeout(() => setFase('off'), 560); }, espera);
    };
    if (document.readyState === 'complete') cerrar(); else window.addEventListener('load', cerrar, { once: true });
    const tope = setTimeout(cerrar, 2800);
    return () => clearTimeout(tope);
  }, []);
  if (fase === 'off') return null;
  return (
    <div aria-hidden="true" className="rms" data-fase={fase}>
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <div className="rms-marca">Ride<span>Me</span></div>
    </div>
  );
}

const CSS = `
.rms{position:fixed;inset:0;z-index:9999;background:#FFFFFF;display:grid;place-items:center;transition:background-color .56s cubic-bezier(.4,0,.2,1),opacity .56s ease}
.rms[data-fase="saliendo"]{background:#000;opacity:0}
.rms-marca{font-family:var(--font-display);font-weight:800;font-size:44px;letter-spacing:-.045em;color:#000;line-height:1;
 opacity:0;transform:scale(.96);animation:rmsEntra .7s cubic-bezier(.16,1,.3,1) .08s forwards;transition:opacity .3s ease}
.rms-marca span{color:#6E9600}
.rms[data-fase="saliendo"] .rms-marca{opacity:0}
@keyframes rmsEntra{to{opacity:1;transform:none}}
@media (prefers-reduced-motion: reduce){.rms-marca{animation:none;opacity:1;transform:none}}
`;
