'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useUser } from '@clerk/nextjs';
import { motion, AnimatePresence } from 'framer-motion';
import { MARCA } from '@/lib/marca';
import { activarAvisos, pushSoportado } from '@/lib/push-client';
import { haptic } from '@/lib/haptics';

// Después de crear su cuenta, el pasajero deja lo mínimo para viajar: datos, cómo paga y avisos. Luego regresa
// al mapa con el viaje que estaba armando. (Luis, 8-dic-2026: "entras, ves, te registras, método de pago, tus datos".)
const C = { bg: '#0B0E0A', surface: '#10140E', surface2: '#161B13', line: 'rgba(198,244,50,0.2)', lima: '#C6F432', lima2: '#E4F53A', text: '#F6F9F2', muted: '#9DA898', ink: '#0B1100', red: '#ef4444' };
const PASOS = ['Tus datos', 'Cómo pagas', 'Avisos'];
const PAGOS = [
  { id: 'cash', t: 'Efectivo', s: 'Le pagas al conductor al llegar.' },
  { id: 'transfer', t: 'Transferencia', s: 'Le transfieres al conductor desde tu banco.' },
  { id: 'mercado_pago', t: 'Mercado Pago', s: 'Con tu cuenta o tarjeta, cuando el conductor lo acepte.' },
];

export default function Bienvenida() {
  const router = useRouter();
  const { user, isLoaded } = useUser();
  const [paso, setPaso] = useState(0);
  const [nombre, setNombre] = useState('');
  const [tel, setTel] = useState('');
  const [pago, setPago] = useState('cash');
  const [avisos, setAvisos] = useState<'pendiente' | 'ok' | 'no'>('pendiente');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const [hayViaje, setHayViaje] = useState(false);

  useEffect(() => {
    try { setHayViaje(!!sessionStorage.getItem('rideme-borrador')); } catch {}
    if (!pushSoportado()) setAvisos('no'); else if (Notification.permission === 'granted') setAvisos('ok');
    fetch('/api/user/profile').then(r => r.json()).then(d => {
      const u = d?.user; if (!u) return;
      if (u.onboarding_completado_at) { router.replace('/app'); return; }
      if (u.phone) setTel(u.phone); if (u.preferred_payment) setPago(u.preferred_payment);
      if (u.name && u.name !== 'Usuario') setNombre(u.name);
    }).catch(() => {});
  }, [router]);
  useEffect(() => { if (user && !nombre) setNombre(user.fullName || ''); }, [user]); // eslint-disable-line react-hooks/exhaustive-deps

  const ok0 = nombre.trim().length >= 2 && tel.replace(/\D/g, '').length >= 10;

  const terminar = async () => {
    setGuardando(true); setError('');
    try {
      const r = await fetch('/api/user/profile', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: nombre.trim(), phone: tel.trim(), preferred_payment: pago }) });
      if (!r.ok) throw new Error();
      await fetch('/api/legal/aceptar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ documentos: ['terminos', 'privacidad'], completarOnboarding: true }) });
      if (user && nombre.trim() !== user.fullName) { const [f, ...l] = nombre.trim().split(' '); user.update({ firstName: f, lastName: l.join(' ') || undefined }).catch(() => {}); }
      haptic('exito');
      router.replace('/app');
    } catch { setError('No se pudo guardar. Revisa tu conexión e intenta otra vez.'); haptic('error'); setGuardando(false); }
  };

  const siguiente = () => { if (paso < 2) { setPaso(p => p + 1); } else terminar(); };

  if (!isLoaded) return <div style={{ minHeight: '100vh', background: C.bg }} />;

  return (
    <div style={{ minHeight: '100vh', background: C.bg, color: C.text, padding: 'calc(20px + env(safe-area-inset-top)) 20px 120px', maxWidth: 480, margin: '0 auto' }}>
      <div style={{ display: 'flex', gap: 5, marginBottom: 10 }}>
        {PASOS.map((_, i) => <div key={i} style={{ flex: 1, height: 3, borderRadius: 99, background: paso > i ? C.lima2 : paso === i ? C.lima : C.line, transition: 'background .3s' }} />)}
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 22 }}>
        <p style={{ margin: 0, fontSize: 11, color: C.muted, textTransform: 'uppercase', letterSpacing: '.12em' }}>Paso {paso + 1} de 3 · {PASOS[paso]}</p>
        {paso === 2 && <button onClick={terminar} style={{ background: 'none', border: 'none', color: C.muted, fontSize: 13, cursor: 'pointer' }}>Saltar</button>}
      </div>

      <AnimatePresence mode="wait">
        <motion.div key={paso} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: .22 }}>
          {paso === 0 && (
            <div style={{ display: 'grid', gap: 14 }}>
              <h1 style={{ margin: 0, fontSize: 26, fontWeight: 800 }}>Bienvenido a {MARCA.app}</h1>
              <p style={{ margin: 0, color: C.muted, fontSize: 15, lineHeight: 1.5 }}>Tu nombre y celular son lo que ve el conductor para encontrarte. Nada más.</p>
              {[['Tu nombre', nombre, setNombre, 'name', 'text', 'Como te dicen'], ['Celular', tel, setTel, 'tel', 'tel', '999 123 4567']].map(([l, v, f, ac, ty, ph]: any) => (
                <label key={l} style={{ display: 'grid', gap: 6 }}>
                  <span style={{ fontSize: 12, fontWeight: 600, color: C.muted }}>{l}</span>
                  <input value={v} onChange={e => f(e.target.value)} autoComplete={ac} type={ty} inputMode={ty === 'tel' ? 'tel' : undefined} placeholder={ph}
                    style={{ background: C.surface2, border: `1px solid ${C.line}`, borderRadius: 12, padding: '13px 14px', color: C.text, fontSize: 16, outline: 'none' }} />
                </label>
              ))}
            </div>
          )}

          {paso === 1 && (
            <div style={{ display: 'grid', gap: 12 }}>
              <h1 style={{ margin: 0, fontSize: 26, fontWeight: 800 }}>¿Cómo pagas tus viajes?</h1>
              <p style={{ margin: 0, color: C.muted, fontSize: 15, lineHeight: 1.5 }}>Le pagas directo al conductor el precio que acordaron. Lo cambias en cada viaje si quieres.</p>
              {PAGOS.map(p => (
                <button key={p.id} type="button" onClick={() => setPago(p.id)}
                  style={{ display: 'flex', alignItems: 'center', gap: 14, textAlign: 'left', padding: '16px', borderRadius: 16, border: `1.5px solid ${pago === p.id ? C.lima : C.line}`, background: pago === p.id ? 'rgba(198,244,50,0.1)' : C.surface, color: C.text, cursor: 'pointer', boxShadow: pago === p.id ? '0 6px 18px rgba(198,244,50,.12)' : 'none' }}>
                  <span style={{ width: 22, height: 22, borderRadius: '50%', border: `2px solid ${pago === p.id ? C.lima : C.muted}`, display: 'grid', placeItems: 'center', flexShrink: 0 }}>
                    {pago === p.id && <span style={{ width: 10, height: 10, borderRadius: '50%', background: C.lima }} />}
                  </span>
                  <span><span style={{ display: 'block', fontWeight: 800, fontSize: 15 }}>{p.t}</span><span style={{ display: 'block', color: C.muted, fontSize: 13, marginTop: 2 }}>{p.s}</span></span>
                </button>
              ))}
            </div>
          )}

          {paso === 2 && (
            <div style={{ display: 'grid', gap: 14 }}>
              <h1 style={{ margin: 0, fontSize: 26, fontWeight: 800 }}>Te avisamos de tu viaje</h1>
              <p style={{ margin: 0, color: C.muted, fontSize: 15, lineHeight: 1.5 }}>Cuando un conductor te haga una oferta, vaya en camino o llegue por ti, aunque tengas la app cerrada.</p>
              <div style={{ background: C.surface, border: `1px solid ${avisos === 'ok' ? C.lima : C.line}`, borderRadius: 16, padding: 16, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                <span style={{ fontWeight: 800 }}>Avisos</span>
                {avisos === 'ok' ? <span style={{ color: C.lima, fontWeight: 700, fontSize: 14 }}>Activados</span>
                  : avisos === 'no' ? <span style={{ color: C.muted, fontSize: 12, textAlign: 'right' }}>Instala la app en tu pantalla de inicio para activarlos</span>
                  : <button type="button" onClick={async () => { const r = await activarAvisos(); if (r === 'granted') { setAvisos('ok'); haptic('exito'); } }} style={{ padding: '10px 16px', borderRadius: 10, border: 'none', background: C.lima, color: C.ink, fontWeight: 800, cursor: 'pointer' }}>Permitir</button>}
              </div>
            </div>
          )}
        </motion.div>
      </AnimatePresence>

      {error && <p style={{ color: C.red, fontSize: 13, marginTop: 14 }}>{error}</p>}

      <div style={{ position: 'fixed', left: 0, right: 0, bottom: 0, padding: '14px 20px calc(16px + env(safe-area-inset-bottom))', background: 'linear-gradient(180deg, rgba(11,14,10,0), rgba(11,14,10,.96) 30%)' }}>
        <div style={{ maxWidth: 480, margin: '0 auto', display: 'grid', gap: 10 }}>
          {paso === 0 && <p style={{ margin: 0, fontSize: 11, color: C.muted, textAlign: 'center' }}>Al continuar aceptas los <a href="/terminos" target="_blank" style={{ color: C.lima }}>Términos</a> y el <a href="/privacidad" target="_blank" style={{ color: C.lima }}>Aviso de privacidad</a>.</p>}
          <div style={{ display: 'flex', gap: 10 }}>
            {paso > 0 && <button type="button" onClick={() => setPaso(p => p - 1)} style={{ flex: 1, padding: '15px 0', borderRadius: 14, border: `1px solid ${C.line}`, background: C.surface, color: C.muted, fontWeight: 700, cursor: 'pointer' }}>Atrás</button>}
            <button type="button" onClick={siguiente} disabled={(paso === 0 && !ok0) || guardando} data-haptic={paso === 2 ? 'exito' : undefined}
              style={{ flex: 2.4, padding: '15px 0', borderRadius: 14, border: 'none', background: (paso !== 0 || ok0) ? `linear-gradient(135deg, ${C.lima}, ${C.lima2})` : 'rgba(198,244,50,0.18)', color: (paso !== 0 || ok0) ? C.ink : C.muted, fontWeight: 800, fontSize: 15, cursor: 'pointer', opacity: guardando ? .7 : 1, boxShadow: '0 6px 18px rgba(198,244,50,.22), inset 0 -2px 0 rgba(0,0,0,.18)' }}>
              {guardando ? 'Guardando…' : paso < 2 ? 'Continuar' : hayViaje ? 'Listo · confirmar mi viaje' : 'Listo · ir al mapa'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
