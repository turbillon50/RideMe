'use client';
// Letra a la medida (Luis 9-dic-2026): por defecto sigue el tamaño de letra que la persona tiene en su teléfono
// (Dynamic Type del iPhone); en el menú puede escoger otro. Escribe --letra en <html>.
import { useEffect } from 'react';

export const TAMANOS = [
  { v: 'auto', t: 'Como mi teléfono' },
  { v: '0.92', t: 'Chica' },
  { v: '1', t: 'Normal' },
  { v: '1.15', t: 'Grande' },
  { v: '1.3', t: 'Muy grande' },
] as const;
const CLAVE = 'rideme-letra';
export const letraGuardada = () => { try { return localStorage.getItem(CLAVE) || 'auto'; } catch { return 'auto'; } };

function delTelefono(): number {
  try {
    const s = document.createElement('span');
    s.style.cssText = 'position:absolute;visibility:hidden;font:-apple-system-body';
    document.body.appendChild(s);
    const px = parseFloat(getComputedStyle(s).fontSize);
    s.remove();
    // 17 px es el tamaño normal del iPhone; fuera de iOS no hay dato y queda en 1.
    return px && Math.abs(px - 16) > 0.01 ? Math.min(1.4, Math.max(0.9, px / 17)) : 1;
  } catch { return 1; }
}
export function aplicarLetra(v: string) {
  try { localStorage.setItem(CLAVE, v); } catch {}
  const f = v === 'auto' ? delTelefono() : Number(v) || 1;
  document.documentElement.style.setProperty('--letra', String(Math.round(f * 100) / 100));
}

export function Letra() {
  useEffect(() => {
    aplicarLetra(letraGuardada());
    const al = () => { if (letraGuardada() === 'auto') aplicarLetra('auto'); };
    window.addEventListener('focus', al);
    return () => window.removeEventListener('focus', al);
  }, []);
  return null;
}
