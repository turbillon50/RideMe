// Hápticos: vibración corta en el celular. Android/Chrome la soporta; iOS Safari la ignora sin error.
type Patron = 'suave' | 'toque' | 'exito' | 'aviso' | 'error' | 'llegada';
const PATRONES: Record<Patron, number | number[]> = {
  suave: 5,
  toque: 8,
  exito: [12, 40, 18],
  aviso: [20, 60, 20],
  error: [40, 50, 40, 50, 40],
  llegada: [60, 80, 60, 80, 120],
};
const CLAVE = 'rideme-hapticos';
export const hapticosActivos = () => { try { return localStorage.getItem(CLAVE) !== '0'; } catch { return true; } };
export const setHapticos = (v: boolean) => { try { localStorage.setItem(CLAVE, v ? '1' : '0'); } catch {} };
export function haptic(p: Patron = 'toque') {
  if (typeof navigator === 'undefined' || !('vibrate' in navigator) || !hapticosActivos()) return;
  try { navigator.vibrate(PATRONES[p]); } catch {}
}
