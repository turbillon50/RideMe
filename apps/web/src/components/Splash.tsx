'use client';
// Carga de RideMe (Luis 9-dic-2026): blanco total; entra la pieza de cristal negro, una luz lima la escanea,
// el marco se cierra en un punto, late y todo pasa a negro. Sin texto: evoca identidad antes de "Tu cara es tu llave".
// Una vez por sesión. Se va antes si la app ya cargó y ya terminó el escaneo.
import { useEffect, useState } from 'react';

export function Splash() {
  const [fase, setFase] = useState<'on' | 'off'>('on');
  useEffect(() => {
    let visto = false;
    try { visto = sessionStorage.getItem('rideme-splash') === '1'; sessionStorage.setItem('rideme-splash', '1'); } catch {}
    if (visto) { setFase('off'); return; }
    const t0 = performance.now();
    const cerrar = () => setTimeout(() => setFase('off'), Math.max(0, 3250 - (performance.now() - t0)));
    if (document.readyState === 'complete') cerrar(); else window.addEventListener('load', cerrar, { once: true });
    const tope = setTimeout(() => setFase('off'), 4500);
    return () => clearTimeout(tope);
  }, []);
  if (fase === 'off') return null;
  return (
    <div aria-hidden="true" className="rmc">
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <div className="rmc-pos">
        <span className="rmc-onda" />
        <div className="rmc-orb">
          <span className="rmc-brillo" />
          <svg className="rmc-marco" viewBox="0 0 72 72" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round"><path d="M2 20V10a8 8 0 0 1 8-8h10M52 2h10a8 8 0 0 1 8 8v10M70 52v10a8 8 0 0 1-8 8H52M20 70H10a8 8 0 0 1-8-8V52" /></svg>
          <span className="rmc-barra" />
          <span className="rmc-punto" />
        </div>
      </div>
    </div>
  );
}

const CSS = `
.rmc{position:fixed;inset:0;z-index:9999;display:grid;place-items:center;background:#fff;animation:rmcFondo 3.2s cubic-bezier(.4,0,.2,1) forwards}
@keyframes rmcFondo{0%,78%{background:#fff;opacity:1}96%{background:#000;opacity:1}100%{background:#000;opacity:0}}
.rmc-pos{position:relative}
.rmc-orb{position:relative;width:132px;height:132px;border-radius:40px;overflow:hidden;
 background:radial-gradient(circle at 34% 24%,#4a4a4a 0%,#1e1e1e 26%,#0a0a0a 60%,#000 100%);
 box-shadow:0 30px 60px -20px rgba(0,0,0,.55),0 0 0 1px rgba(198,244,50,.4),inset 0 -14px 22px rgba(255,255,255,.06),inset 0 10px 16px rgba(255,255,255,.14);
 opacity:0;transform:scale(.6) translateY(18px);filter:blur(10px);
 animation:rmcEntra .8s cubic-bezier(.16,1,.3,1) .1s forwards,rmcLate 1.1s cubic-bezier(.34,1.56,.64,1) 1.75s forwards,rmcSale .7s cubic-bezier(.4,0,.2,1) 2.55s forwards}
@keyframes rmcEntra{to{opacity:1;transform:none;filter:none}}
@keyframes rmcLate{0%{transform:scale(1)}35%{transform:scale(.92)}100%{transform:scale(1.04)}}
@keyframes rmcSale{to{transform:scale(1.9);opacity:0;filter:blur(6px)}}
.rmc-brillo{position:absolute;top:5%;left:24%;width:52%;height:26%;border-radius:50%;background:linear-gradient(180deg,rgba(255,255,255,.26),rgba(255,255,255,0))}
.rmc-marco{position:absolute;left:30px;top:30px;width:72px;height:72px;color:#D6FF3A;filter:drop-shadow(0 0 8px rgba(214,255,58,.5));transform-origin:50% 50%;
 animation:rmcJunta .55s cubic-bezier(.65,0,.35,1) 1.55s forwards,rmcMarcoFin .35s ease-out 2.25s forwards}
@keyframes rmcJunta{to{transform:scale(.5)}}
@keyframes rmcMarcoFin{to{opacity:0;transform:scale(.38)}}
.rmc-barra{position:absolute;left:28px;right:28px;height:3px;border-radius:3px;top:34px;background:#D6FF3A;box-shadow:0 0 14px 3px rgba(214,255,58,.65);opacity:0;
 animation:rmcEscanea 1s cubic-bezier(.45,0,.55,1) .55s forwards}
@keyframes rmcEscanea{0%{opacity:0;top:34px}12%{opacity:1}88%{opacity:1;top:94px}100%{opacity:0;top:94px}}
.rmc-punto{position:absolute;left:50%;top:50%;width:18px;height:18px;margin:-9px 0 0 -9px;border-radius:50%;background:#D6FF3A;box-shadow:0 0 22px 6px rgba(214,255,58,.6);
 transform:scale(0);animation:rmcPunto .45s cubic-bezier(.34,1.56,.64,1) 1.95s forwards}
@keyframes rmcPunto{to{transform:scale(1)}}
.rmc-onda{position:absolute;left:50%;top:50%;width:132px;height:132px;margin:-66px 0 0 -66px;border-radius:40px;border:2px solid #D6FF3A;opacity:0;animation:rmcOnda 1s ease-out 2.05s forwards}
@keyframes rmcOnda{0%{opacity:.8;transform:scale(1)}100%{opacity:0;transform:scale(2.2)}}
@media (prefers-reduced-motion: reduce){.rmc,.rmc *{animation-duration:.01s!important;animation-delay:0s!important}}
`;
