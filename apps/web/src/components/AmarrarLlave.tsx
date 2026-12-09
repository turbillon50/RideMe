'use client';
// Si se tomó la cara antes de tener cuenta, en cuanto la persona entra (Google o datos) la llave se vuelve suya.
import { useEffect } from 'react';
import { useAuth } from '@clerk/nextjs';

export function AmarrarLlave() {
  const { isSignedIn } = useAuth();
  useEffect(() => {
    if (!isSignedIn) return;
    let l = ''; try { l = localStorage.getItem('rideme-llave') || ''; } catch {}
    if (l !== 'espera') return;
    fetch('/api/llave/amarrar', { method: 'POST' }).then((r) => r.json()).then((d) => {
      try { d?.amarrada ? localStorage.setItem('rideme-llave', 'amarrada') : localStorage.removeItem('rideme-llave'); } catch {}
    }).catch(() => {});
  }, [isSignedIn]);
  return null;
}
