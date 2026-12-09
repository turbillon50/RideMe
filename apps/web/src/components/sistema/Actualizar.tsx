'use client';
// La app instalada (PWA/Android) siempre corre la última versión publicada:
// al volver a la app busca versión nueva y, si el service worker cambió, recarga sola.
import { useEffect } from 'react';

export function Actualizar() {
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    let recargando = false;
    const alCambiar = () => {
      if (recargando) return;
      // No interrumpir un viaje en curso ni un formulario a medio escribir.
      if (/\/(trip|viaje)\b/.test(location.pathname)) return;
      const a = document.activeElement as HTMLElement | null;
      if (a && /INPUT|TEXTAREA/.test(a.tagName)) return;
      recargando = true; location.reload();
    };
    navigator.serviceWorker.addEventListener('controllerchange', alCambiar);
    const revisar = () => { if (document.visibilityState === 'visible') navigator.serviceWorker.getRegistration().then((r) => r?.update()).catch(() => {}); };
    document.addEventListener('visibilitychange', revisar);
    const t = setInterval(revisar, 10 * 60_000);
    return () => { navigator.serviceWorker.removeEventListener('controllerchange', alCambiar); document.removeEventListener('visibilitychange', revisar); clearInterval(t); };
  }, []);
  return null;
}
