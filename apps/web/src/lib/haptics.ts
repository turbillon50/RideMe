// Hápticos (Luis 9-dic-2026): cada toque se siente en la mano.
// Android/Chrome: vibración. iPhone (Safari 17.4+ e instalada como app): el "tic" nativo del interruptor de iOS,
// que se dispara al activar un <input type="checkbox" switch> escondido. Se puede apagar en el menú.
type Patron = 'suave' | 'toque' | 'exito' | 'aviso' | 'error' | 'llegada';
const PATRONES: Record<Patron, number | number[]> = {
  suave: 5, toque: 8, exito: [12, 40, 18], aviso: [20, 60, 20], error: [40, 50, 40, 50, 40], llegada: [60, 80, 60, 80, 120],
};
// Cuántos tics da el iPhone por patrón, y cada cuánto.
const TICS: Record<Patron, number[]> = { suave: [0], toque: [0], exito: [0, 110], aviso: [0, 140], error: [0, 90, 180], llegada: [0, 120, 240] };
const CLAVE = 'rideme-hapticos';
export const hapticosActivos = () => { try { return localStorage.getItem(CLAVE) !== '0'; } catch { return true; } };
export const setHapticos = (v: boolean) => { try { localStorage.setItem(CLAVE, v ? '1' : '0'); } catch {} };

let interruptor: HTMLLabelElement | null = null;
// Si la persona está escribiendo, no hay tic: el interruptor se llevaría el foco y cerraría el teclado.
function escribiendo() {
  const a = document.activeElement as HTMLElement | null;
  if (!a) return false;
  if (a.isContentEditable || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT') return true;
  return a.tagName === 'INPUT' && !['checkbox', 'radio', 'button', 'submit', 'reset', 'range', 'file'].includes((a as HTMLInputElement).type);
}
function ticIOS() {
  if (typeof document === 'undefined' || escribiendo()) return;
  if (!interruptor) {
    interruptor = document.createElement('label');
    interruptor.setAttribute('aria-hidden', 'true');
    interruptor.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0;pointer-events:none';
    const i = document.createElement('input');
    i.type = 'checkbox'; i.setAttribute('switch', ''); i.tabIndex = -1;
    interruptor.appendChild(i);
    document.body.appendChild(interruptor);
  }
  const antes = document.activeElement as HTMLElement | null;
  interruptor.click();
  // El tic nunca se queda con el foco.
  if (document.activeElement && document.activeElement !== antes) {
    (document.activeElement as HTMLElement).blur?.();
    if (antes && antes !== document.body) antes.focus?.({ preventScroll: true });
  }
}
const esIOS = () => typeof navigator !== 'undefined' && /iP(hone|ad|od)/.test(navigator.userAgent) && !('vibrate' in navigator);

export function haptic(p: Patron = 'toque') {
  if (typeof navigator === 'undefined' || !hapticosActivos()) return;
  try {
    if ('vibrate' in navigator) { navigator.vibrate(PATRONES[p]); return; }
    if (esIOS()) TICS[p].forEach((ms) => (ms ? setTimeout(ticIOS, ms) : ticIOS()));
  } catch {}
}
