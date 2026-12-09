'use client';
// Splash de RideMe (Luis 8-dic-2026): negro absoluto, la ruta se dibuja en lima y los cochecitos la recorren;
// al llegar el principal a su destino aparece la marca. Una vez por sesión.
import { useEffect, useState } from 'react';
import { LogoMark } from './Logo';

const RUTA = 'M-40 520 C 80 520, 120 380, 200 360 S 330 300, 340 200 S 300 70, 440 40';

function Auto({ dur, retraso, color = '#D6FF3A', escala = 1 }: { dur: number; retraso: number; color?: string; escala?: number }) {
  return (
    <g>
      <g transform={`scale(${escala})`}>
        <rect x="-9" y="-15" width="18" height="30" rx="7" fill={color} stroke="#000" strokeWidth="1.4" />
        <path d="M-6.5 -7.5c2-1.8 11-1.8 13 0l-1 3.6h-11z" fill="#000" opacity=".9" />
        <path d="M-5.5 9h11l.8-3c-2 1.2-10.6 1.2-12.6 0z" fill="#000" opacity=".8" />
        <rect x="-7.4" y="-14" width="3.4" height="1.7" rx=".8" fill="#FFFDE6" />
        <rect x="4" y="-14" width="3.4" height="1.7" rx=".8" fill="#FFFDE6" />
      </g>
      <animateMotion dur={`${dur}s`} begin={`${retraso}s`} repeatCount="indefinite" rotate="auto" keyPoints="0;1" keyTimes="0;1" calcMode="spline" keySplines=".45 0 .25 1" path={RUTA} />
    </g>
  );
}

export function Splash() {
  const [fase, setFase] = useState<'on' | 'saliendo' | 'off'>('on');
  useEffect(() => {
    let visto = false;
    try { visto = sessionStorage.getItem('rideme-splash') === '1'; sessionStorage.setItem('rideme-splash', '1'); } catch {}
    if (visto) { setFase('off'); return; }
    const t0 = performance.now();
    const cerrar = () => {
      const espera = Math.max(0, 2100 - (performance.now() - t0));
      setTimeout(() => { setFase('saliendo'); setTimeout(() => setFase('off'), 520); }, espera);
    };
    if (document.readyState === 'complete') cerrar(); else window.addEventListener('load', cerrar, { once: true });
    const tope = setTimeout(cerrar, 3200);
    return () => clearTimeout(tope);
  }, []);
  if (fase === 'off') return null;
  return (
    <div aria-hidden="true" className="rms" data-fase={fase}>
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <svg className="rms-mapa" viewBox="0 0 400 560" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id="rmsL" x1="0" y1="1" x2="1" y2="0">
            <stop offset="0" stopColor="#D6FF3A" stopOpacity=".15" />
            <stop offset=".5" stopColor="#D6FF3A" />
            <stop offset="1" stopColor="#F4FF8A" />
          </linearGradient>
          <filter id="rmsG" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="6" /></filter>
        </defs>
        {/* cuadrícula de calles apenas visible */}
        <g stroke="rgba(255,255,255,.05)" strokeWidth="1">
          {Array.from({ length: 9 }).map((_, i) => <path key={'h' + i} d={`M0 ${i * 70} H400`} />)}
          {Array.from({ length: 7 }).map((_, i) => <path key={'v' + i} d={`M${i * 70} 0 V560`} />)}
        </g>
        <path d={RUTA} fill="none" stroke="rgba(255,255,255,.07)" strokeWidth="26" strokeLinecap="round" />
        <path className="rms-ruta-glow" d={RUTA} fill="none" stroke="#D6FF3A" strokeWidth="10" filter="url(#rmsG)" strokeLinecap="round" pathLength={1} />
        <path className="rms-ruta" d={RUTA} fill="none" stroke="url(#rmsL)" strokeWidth="4" strokeLinecap="round" pathLength={1} />
        <Auto dur={2.6} retraso={0} escala={1.15} />
        <Auto dur={3.4} retraso={0.9} color="#FFFFFF" escala={0.9} />
        <Auto dur={4.2} retraso={1.7} color="#8C9488" escala={0.8} />
      </svg>
      <div className="rms-marca">
        <div className="rms-logo"><LogoMark size={74} /></div>
        <div className="rms-word">Ride<span>Me</span></div>
        <div className="rms-lema">Tú pones la tarifa</div>
      </div>
    </div>
  );
}

const CSS = `
.rms{position:fixed;inset:0;z-index:9999;background:#000;display:grid;place-items:center;overflow:hidden;transition:opacity .52s ease,transform .52s cubic-bezier(.2,.8,.2,1)}
.rms[data-fase="saliendo"]{opacity:0;transform:scale(1.04)}
.rms-mapa{position:absolute;inset:0;width:100%;height:100%}
.rms-ruta{stroke-dasharray:1;stroke-dashoffset:1;animation:rmsDibuja 1.3s cubic-bezier(.6,0,.2,1) .1s forwards}
.rms-ruta-glow{stroke-dasharray:1;stroke-dashoffset:1;opacity:.55;animation:rmsDibuja 1.3s cubic-bezier(.6,0,.2,1) .1s forwards}
@keyframes rmsDibuja{to{stroke-dashoffset:0}}
.rms-marca{position:relative;display:flex;flex-direction:column;align-items:center;gap:10px;padding:26px 34px;border-radius:30px;
 background:radial-gradient(closest-side,rgba(0,0,0,.92),rgba(0,0,0,.6) 70%,rgba(0,0,0,0));opacity:0;transform:translateY(12px) scale(.96);animation:rmsMarca .7s cubic-bezier(.2,.9,.25,1.2) 1.05s forwards}
@keyframes rmsMarca{to{opacity:1;transform:none}}
.rms-logo{filter:drop-shadow(0 12px 30px rgba(214,255,58,.45))}
.rms-word{font-family:var(--font-display);font-weight:800;font-size:38px;letter-spacing:-.03em;color:#fff;line-height:1}
.rms-word span{color:#D6FF3A}
.rms-lema{font-size:12px;font-weight:800;letter-spacing:.22em;text-transform:uppercase;color:#C4CEBC}
@media (prefers-reduced-motion: reduce){.rms-ruta,.rms-ruta-glow{animation:none;stroke-dashoffset:0}.rms-marca{animation:none;opacity:1;transform:none}}
`;
