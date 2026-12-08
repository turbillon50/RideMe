'use client';
import { useEffect } from 'react';
import { haptic } from '@/lib/haptics';

/** Toque háptico global: cada botón o liga con aspecto de botón da un pulso corto al presionarlo. */
export function Hapticos() {
  useEffect(() => {
    const on = (ev: PointerEvent) => {
      const t = (ev.target as HTMLElement | null)?.closest?.('button, [role="button"], a[data-haptic], input[type="submit"]');
      if (!t || (t as HTMLButtonElement).disabled) return;
      haptic((t.getAttribute('data-haptic') as any) || 'toque');
    };
    document.addEventListener('pointerdown', on, { passive: true });
    return () => document.removeEventListener('pointerdown', on);
  }, []);
  return null;
}
