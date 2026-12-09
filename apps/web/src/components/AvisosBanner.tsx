'use client';
import { useEffect, useState } from 'react';
import { activarAvisos, pushSoportado } from '@/lib/push-client';
import { haptic } from '@/lib/haptics';

/** Pide permiso de avisos en el momento en que sirve (Ley del Onboarding: se pide cuando hace falta). */
export function AvisosBanner({ texto, abajo = 84 }: { texto: string; abajo?: number }) {
  const [ver, setVer] = useState(false);
  useEffect(() => {
    if (!pushSoportado()) return;
    let cerrado = false; try { cerrado = sessionStorage.getItem('rideme-avisos-cerrado') === '1'; } catch {}
    if (Notification.permission === 'default' && !cerrado) setVer(true);
    // Si ya dio permiso, re-registra el dispositivo en silencio (por si cambió de cuenta).
    if (Notification.permission === 'granted') activarAvisos().catch(() => {});
  }, []);
  if (!ver) return null;
  return (
    <div style={{ position: 'fixed', left: 12, right: 12, bottom: abajo, zIndex: 60, maxWidth: 480, margin: '0 auto', background: '#141414', border: '1px solid rgba(198,244,50,0.35)', borderRadius: 16, padding: '12px 14px', display: 'flex', gap: 12, alignItems: 'center', boxShadow: '0 10px 30px rgba(0,0,0,.45)' }}>
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#C6F432" strokeWidth="1.8" style={{ flexShrink: 0 }}><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" /><path d="M13.73 21a2 2 0 0 1-3.46 0" /></svg>
      <p style={{ margin: 0, flex: 1, color: '#FFFFFF', fontSize: 13, lineHeight: 1.4 }}>{texto}</p>
      <button onClick={async () => { const r = await activarAvisos(); if (r === 'granted') haptic('exito'); setVer(false); }} style={{ padding: '8px 12px', borderRadius: 10, border: 'none', background: '#C6F432', color: '#0B1100', fontWeight: 800, fontSize: 12, cursor: 'pointer', whiteSpace: 'nowrap' }}>Activar</button>
      <button aria-label="Cerrar" onClick={() => { try { sessionStorage.setItem('rideme-avisos-cerrado', '1'); } catch {} setVer(false); }} style={{ background: 'none', border: 'none', color: '#C4CEBC', fontSize: 18, cursor: 'pointer', padding: 2 }}>×</button>
    </div>
  );
}
