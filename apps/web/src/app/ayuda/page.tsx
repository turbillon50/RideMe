'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@clerk/nextjs';
import { LogoMark } from '@/components/Logo';
import { haptic } from '@/lib/haptics';
import { MARCA } from '@/lib/marca';

// Soporte en vivo: contesta una IA al momento con tus datos reales; si hace falta, una persona del equipo
// toma la conversación aquí mismo. (Luis, 8-dic-2026: "lígale una IA para soporte en tiempo real".)
const C = { bg: '#000000', surface: '#141414', surface2: '#1A2015', line: 'rgba(198,244,50,0.16)', lima: '#C6F432', text: '#FFFFFF', muted:'#C4CEBC', ink: '#0B1100', persona: '#7DD3FC' };
type M = { id: string; autor: 'cliente' | 'ia' | 'persona'; texto: string; cuando: string };

const SUGERENCIAS = ['¿Cómo pido un viaje?', 'Me cobraron de más', 'Olvidé algo en el auto', '¿Cuánto debo a RideMe?', 'Quiero hablar con una persona'];

export default function Ayuda() {
  const { isSignedIn, isLoaded } = useAuth();
  const [mensajes, setMensajes] = useState<M[]>([]);
  const [modo, setModo] = useState<'ia' | 'persona' | 'cerrado'>('ia');
  const [texto, setTexto] = useState('');
  const [pensando, setPensando] = useState(false);
  const [cargado, setCargado] = useState(false);
  const [error, setError] = useState('');
  const fin = useRef<HTMLDivElement>(null);

  async function trae() {
    try {
      const r = await fetch('/api/soporte/chat', { cache: 'no-store' });
      const d = await r.json();
      if (d.ok) { setMensajes((prev) => (d.mensajes.length !== prev.length ? d.mensajes : prev)); setModo(d.modo); }
    } catch { /* sin red: se reintenta solo */ }
    setCargado(true);
  }

  useEffect(() => {
    if (!isSignedIn) return;
    trae();
    // Tiempo real: cuando una persona contesta desde el panel, aparece aquí sin recargar.
    const t = setInterval(() => { if (document.visibilityState === 'visible') trae(); }, 4000);
    return () => clearInterval(t);
  }, [isSignedIn]);

  useEffect(() => { fin.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }); }, [mensajes.length, pensando]);

  async function manda(t?: string) {
    const v = (t ?? texto).trim();
    if (!v || pensando) return;
    haptic('toque'); setError(''); setTexto(''); setPensando(true);
    setMensajes((m) => [...m, { id: 'tmp-' + Date.now(), autor: 'cliente', texto: v, cuando: new Date().toISOString() }]);
    try {
      const r = await fetch('/api/soporte/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ texto: v }) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || 'No se pudo mandar.');
      setMensajes(d.mensajes); setModo(d.modo); haptic('exito');
    } catch (e: any) { setError(e.message || 'No se pudo mandar. Revisa tu conexión.'); haptic('error'); }
    setPensando(false);
  }

  const hora = (s: string) => new Date(s).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });

  return (
    <div style={{ minHeight: '100dvh', background: C.bg, color: C.text, display: 'flex', flexDirection: 'column' }}>
      <header style={{ position: 'sticky', top: 0, zIndex: 5, display: 'flex', alignItems: 'center', gap: 12, padding: 'calc(env(safe-area-inset-top) + 12px) 16px 12px', background: 'rgba(11,14,10,.92)', backdropFilter: 'blur(16px)', borderBottom: `1px solid ${C.line}` }}>
        <Link href="/app" aria-label="Regresar" data-haptic="toque" style={{ width: 38, height: 38, borderRadius: 12, display: 'grid', placeItems: 'center', border: '1px solid var(--border)', color: C.text, textDecoration: 'none' }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6" /></svg>
        </Link>
        <LogoMark size={34} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <p style={{ margin: 0, fontWeight: 800, fontSize: 16 }}>Soporte {MARCA.app}</p>
          <p style={{ margin: 0, fontSize: 12, color: modo === 'persona' ? C.persona : C.muted, display: 'flex', alignItems: 'center', gap: 6 }}>
            <span style={{ width: 7, height: 7, borderRadius: 9, background: modo === 'persona' ? C.persona : C.lima, boxShadow: `0 0 0 3px ${modo === 'persona' ? 'rgba(125,211,252,.18)' : 'rgba(198,244,50,.18)'}` }} />
            {modo === 'persona' ? 'Te atiende una persona del equipo' : 'Asistente con IA · responde al momento'}
          </p>
        </div>
      </header>

      <main style={{ flex: 1, padding: '18px 14px 120px', maxWidth: 720, width: '100%', margin: '0 auto' }}>
        {isLoaded && !isSignedIn && (
          <div style={{ marginTop: 40, textAlign: 'center' }}>
            <p style={{ fontSize: 18, fontWeight: 800, margin: '0 0 8px' }}>Entra para hablar con soporte</p>
            <p style={{ color: C.muted, fontSize: 14, margin: '0 0 20px' }}>Así podemos ver tus viajes y tu cuenta para ayudarte rápido.</p>
            <Link href="/sign-in?redirect_url=/ayuda" style={{ display: 'inline-block', padding: '13px 24px', borderRadius: 14, background: C.lima, color: C.ink, fontWeight: 800, textDecoration: 'none' }}>Entrar</Link>
            <p style={{ color: C.muted, fontSize: 13, marginTop: 22 }}>O escríbenos a {MARCA.correoSoporte}</p>
          </div>
        )}

        {isSignedIn && !cargado && [0, 1, 2].map((i) => (
          <div key={i} className="animate-pulse" style={{ height: 52, width: i % 2 ? '60%' : '78%', marginLeft: i % 2 ? 'auto' : 0, borderRadius: 16, background: C.surface, marginBottom: 12 }} />
        ))}

        {isSignedIn && cargado && mensajes.length === 0 && (
          <div style={{ padding: '6px 2px 14px' }}>
            <p style={{ fontSize: 20, fontWeight: 800, margin: '0 0 6px' }}>¿En qué te ayudo?</p>
            <p style={{ color: C.muted, fontSize: 14, margin: '0 0 16px', lineHeight: 1.5 }}>Soy el asistente de {MARCA.app} y soy una IA. Veo tus viajes y tu cuenta para contestarte al momento. Si hace falta, una persona del equipo toma la conversación aquí mismo.</p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {SUGERENCIAS.map((s) => (
                <button key={s} onClick={() => manda(s)} data-haptic="toque" style={{ padding: '9px 13px', borderRadius: 999, border: `1px solid ${C.line}`, background: C.surface, color: C.text, fontSize: 13, cursor: 'pointer' }}>{s}</button>
              ))}
            </div>
          </div>
        )}

        {mensajes.map((m) => {
          const mio = m.autor === 'cliente';
          return (
            <div key={m.id} style={{ display: 'flex', justifyContent: mio ? 'flex-end' : 'flex-start', marginBottom: 10, animation: 'rmFade .25s ease' }}>
              <div style={{ maxWidth: '82%' }}>
                {!mio && <p style={{ margin: '0 0 4px 4px', fontSize: 11, fontWeight: 700, color: m.autor === 'persona' ? C.persona : C.muted }}>{m.autor === 'persona' ? 'Equipo RideMe' : 'Asistente (IA)'}</p>}
                <div style={{ padding: '11px 14px', borderRadius: mio ? '18px 18px 6px 18px' : '18px 18px 18px 6px', background: mio ? C.lima : C.surface, color: mio ? C.ink : C.text, border: mio ? 'none' : `1px solid ${m.autor === 'persona' ? 'rgba(125,211,252,.3)' : 'rgba(255,255,255,.06)'}`, fontSize: 15, lineHeight: 1.45, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{m.texto}</div>
                <p style={{ margin: '4px 6px 0', fontSize: 10.5, color: C.muted, textAlign: mio ? 'right' : 'left' }}>{hora(m.cuando)}</p>
              </div>
            </div>
          );
        })}

        {pensando && modo !== 'persona' && (
          <div style={{ display: 'inline-flex', gap: 5, padding: '14px 16px', borderRadius: '18px 18px 18px 6px', background: C.surface, border: '1px solid var(--border)' }}>
            {[0, 1, 2].map((i) => <span key={i} style={{ width: 7, height: 7, borderRadius: 9, background: C.muted, animation: `rmPunto 1s ${i * 0.15}s infinite ease-in-out` }} />)}
          </div>
        )}
        {error && <p style={{ color: '#f87171', fontSize: 13, margin: '8px 4px' }}>{error}</p>}
        <div ref={fin} />
      </main>

      {isSignedIn && (
        <form onSubmit={(e) => { e.preventDefault(); manda(); }} style={{ position: 'fixed', left: 0, right: 0, bottom: 0, padding: '10px 12px calc(env(safe-area-inset-bottom) + 10px)', background: 'rgba(11,14,10,.94)', backdropFilter: 'blur(16px)', borderTop: `1px solid ${C.line}` }}>
          <div style={{ maxWidth: 720, margin: '0 auto', display: 'flex', gap: 8, alignItems: 'flex-end' }}>
            <textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={1} placeholder="Escribe tu mensaje…" maxLength={1500}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); manda(); } }}
              style={{ flex: 1, resize: 'none', maxHeight: 120, padding: '12px 14px', borderRadius: 16, border: '1px solid rgba(255,255,255,.12)', background: C.surface2, color: C.text, fontSize: 16, outline: 'none', fontFamily: 'inherit' }} />
            <button type="submit" aria-label="Mandar" disabled={!texto.trim() || pensando} data-haptic="toque"
              style={{ width: 46, height: 46, borderRadius: 15, border: 'none', background: texto.trim() ? C.lima : C.surface2, color: texto.trim() ? C.ink : C.muted, display: 'grid', placeItems: 'center', cursor: 'pointer', transition: 'transform .12s', boxShadow: texto.trim() ? '0 6px 18px rgba(198,244,50,.25)' : 'none' }}>
              <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
            </button>
          </div>
        </form>
      )}
      <style dangerouslySetInnerHTML={{ __html: `@keyframes rmPunto{0%,80%,100%{opacity:.3;transform:translateY(0)}40%{opacity:1;transform:translateY(-3px)}}@keyframes rmFade{from{opacity:0}to{opacity:1}}` }} />
    </div>
  );
}
