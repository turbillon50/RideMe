'use client';
// "Que RideMe te conozca" (Luis 9-dic-2026): con permiso de la persona, la app lee el movimiento del teléfono
// mientras está abierta y lo resume en contexto humano (postura, si va caminando o en un vehículo, si hubo un golpe).
// Ese contexto viaja con cada mensaje a la IA. Nada se lee sin el switch encendido.
export type Contexto = {
  postura?: 'de pie' | 'sentado' | 'acostado boca arriba' | 'acostado boca abajo' | 'de lado';
  movimiento?: 'quieto' | 'caminando' | 'en un vehículo';
  golpe?: boolean;
  hora: string;
};
const CLAVE = 'rideme-sensores';
export const sensoresActivos = () => { try { return localStorage.getItem(CLAVE) === '1'; } catch { return false; } };

let escuchando = false;
let beta = 0, gamma = 0, hayOrientacion = false;
const ventana: number[] = [];   // magnitud de aceleración (sin gravedad) de los últimos ~4 s
let golpeEn = 0;

function onOrientacion(e: DeviceOrientationEvent) {
  if (e.beta == null || e.gamma == null) return;
  beta = e.beta; gamma = e.gamma; hayOrientacion = true;
}
function onMovimiento(e: DeviceMotionEvent) {
  const a = e.acceleration;
  if (!a || a.x == null || a.y == null || a.z == null) return;
  const m = Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z);
  ventana.push(m); if (ventana.length > 240) ventana.shift();
  if (m > 25) golpeEn = Date.now();   // ~2.5 g sin gravedad: caída o golpe fuerte
}
function escuchar() {
  if (escuchando || typeof window === 'undefined') return;
  window.addEventListener('deviceorientation', onOrientacion);
  window.addEventListener('devicemotion', onMovimiento);
  escuchando = true;
}
function dejar() {
  window.removeEventListener('deviceorientation', onOrientacion);
  window.removeEventListener('devicemotion', onMovimiento);
  escuchando = false;
}

/** Prende o apaga. En iPhone pide el permiso de Movimiento (tiene que llamarse desde un toque). */
export async function setSensores(v: boolean): Promise<boolean> {
  if (!v) { try { localStorage.setItem(CLAVE, '0'); } catch {} dejar(); return false; }
  try {
    const DM: any = (window as any).DeviceMotionEvent, DO: any = (window as any).DeviceOrientationEvent;
    if (DM?.requestPermission) { if ((await DM.requestPermission()) !== 'granted') return false; }
    if (DO?.requestPermission) { await DO.requestPermission().catch(() => 'denied'); }
  } catch { return false; }
  try { localStorage.setItem(CLAVE, '1'); } catch {}
  escuchar();
  return true;
}
/** Al abrir la app: si ya estaba encendido, vuelve a escuchar (en Android no pide nada; en iPhone el permiso ya quedó). */
export function reanudarSensores() { if (sensoresActivos()) escuchar(); }

export function contexto(): Contexto {
  const ahora = new Date();
  const c: Contexto = { hora: ahora.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' }) };
  if (!sensoresActivos() || !escuchando) return c;
  if (hayOrientacion) {
    const b = beta, g = Math.abs(gamma);
    c.postura = b > 60 ? 'de pie' : b > 25 ? 'sentado' : g > 55 ? 'de lado' : b < -25 ? 'acostado boca abajo' : 'acostado boca arriba';
  }
  if (ventana.length > 30) {
    const prom = ventana.reduce((s, x) => s + x, 0) / ventana.length;
    const vari = Math.sqrt(ventana.reduce((s, x) => s + (x - prom) ** 2, 0) / ventana.length);
    c.movimiento = vari > 1.6 && prom > 1.2 ? 'caminando' : prom > 0.35 && vari < 1.6 ? 'en un vehículo' : 'quieto';
  }
  if (Date.now() - golpeEn < 60_000) c.golpe = true;
  return c;
}
