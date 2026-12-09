'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { activarAvisos, pushSoportado } from '@/lib/push-client';
import { haptic, hapticosActivos, setHapticos } from '@/lib/haptics';

const C = { surface: '#10140E', surface2: '#161B13', border: 'rgba(198,244,50,0.18)', lima: '#C6F432', text: '#F6F9F2', muted: '#9DA898', ink: '#0B1100', red: '#ef4444' };

function Interruptor({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)}
      style={{ width: 48, height: 28, borderRadius: 99, border: 'none', padding: 3, background: on ? C.lima : 'rgba(157,168,152,0.3)', cursor: 'pointer', transition: 'background .2s', flexShrink: 0 }}>
      <span style={{ display: 'block', width: 22, height: 22, borderRadius: '50%', background: on ? C.ink : '#F6F9F2', transform: `translateX(${on ? 20 : 0}px)`, transition: 'transform .2s', boxShadow: '0 1px 3px rgba(0,0,0,.4)' }} />
    </button>
  );
}

function Renglon({ titulo, sub, children }: { titulo: string; sub?: string; children?: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '14px 16px', borderTop: `1px solid ${C.border}` }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <p style={{ margin: 0, color: C.text, fontSize: 14, fontWeight: 700 }}>{titulo}</p>
        {sub && <p style={{ margin: '2px 0 0', color: C.muted, fontSize: 12, lineHeight: 1.4 }}>{sub}</p>}
      </div>
      {children}
    </div>
  );
}

/** Ajustes que exige la ley y las tiendas: avisos, hápticos, contacto de confianza, documentos legales y baja de cuenta. */
export function AjustesCuenta({ rol }: { rol: 'pasajero' | 'conductor' }) {
  const [avisos, setAvisos] = useState(false);
  const [avisosNota, setAvisosNota] = useState('');
  const [vibra, setVibra] = useState(true);
  const [contacto, setContacto] = useState({ nombre: '', tel: '' });
  const [guardado, setGuardado] = useState('');

  useEffect(() => {
    setVibra(hapticosActivos());
    if (pushSoportado()) setAvisos(Notification.permission === 'granted');
    else setAvisosNota('Instala la app en tu pantalla de inicio para recibir avisos.');
    fetch('/api/user/profile').then(r => r.json()).then(d => {
      if (d?.user) {
        setContacto({ nombre: d.user.contacto_confianza_nombre || '', tel: d.user.contacto_confianza_telefono || '' });
        if (d.user.notifications_enabled === false) setAvisos(false);
      }
    }).catch(() => {});
  }, []);

  const cambiarAvisos = async (v: boolean) => {
    if (v) {
      const r = await activarAvisos();
      setAvisos(r === 'granted');
      setAvisosNota(r === 'denied' ? 'Los bloqueaste en el navegador. Actívalos en los ajustes del celular.' : r === 'no-soportado' ? 'Instala la app en tu pantalla de inicio para recibir avisos.' : '');
    } else {
      setAvisos(false);
      await fetch('/api/user/profile', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ notifications_enabled: false }) }).catch(() => {});
    }
  };
  const guardarContacto = async () => {
    const r = await fetch('/api/user/profile', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ contacto_confianza_nombre: contacto.nombre.trim() || null, contacto_confianza_telefono: contacto.tel.trim() || null }) });
    setGuardado(r.ok ? 'Guardado' : 'No se pudo guardar'); if (r.ok) haptic('exito');
    setTimeout(() => setGuardado(''), 2500);
  };

  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 16, overflow: 'hidden' }}>
        <p style={{ margin: 0, padding: '12px 16px', color: C.muted, fontSize: 11, fontWeight: 700, letterSpacing: '.12em', textTransform: 'uppercase' }}>Avisos y sensaciones</p>
        <Renglon titulo="Avisos" sub={avisosNota || (rol === 'conductor' ? 'Viajes nuevos y ofertas aceptadas, aunque cierres la app.' : 'Ofertas, conductor en camino y llegada.')}>
          <Interruptor on={avisos} onChange={cambiarAvisos} label="Avisos" />
        </Renglon>
        <Renglon titulo="Vibración" sub="Un pulso corto al tocar botones y cuando pasa algo importante.">
          <Interruptor on={vibra} onChange={(v) => { setVibra(v); setHapticos(v); if (v) haptic('exito'); }} label="Vibración" />
        </Renglon>
      </div>

      {rol === 'pasajero' && (
        <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 16, padding: 16 }}>
          <p style={{ margin: 0, color: C.text, fontSize: 14, fontWeight: 800 }}>Contacto de confianza</p>
          <p style={{ margin: '4px 0 12px', color: C.muted, fontSize: 12, lineHeight: 1.4 }}>Con un toque le mandas tu viaje en vivo por WhatsApp. Puedes dejarlo para después.</p>
          <div style={{ display: 'grid', gap: 8 }}>
            <input value={contacto.nombre} onChange={e => setContacto(c => ({ ...c, nombre: e.target.value }))} placeholder="Nombre (ej. Mamá)" style={{ background: C.surface2, border: `1px solid ${C.border}`, borderRadius: 10, padding: '11px 12px', color: C.text, fontSize: 14, outline: 'none' }} />
            <input value={contacto.tel} onChange={e => setContacto(c => ({ ...c, tel: e.target.value }))} placeholder="WhatsApp a 10 dígitos" inputMode="tel" style={{ background: C.surface2, border: `1px solid ${C.border}`, borderRadius: 10, padding: '11px 12px', color: C.text, fontSize: 14, outline: 'none' }} />
            <button onClick={guardarContacto} style={{ padding: '11px 0', borderRadius: 10, border: 'none', background: C.lima, color: C.ink, fontWeight: 800, cursor: 'pointer' }}>{guardado || 'Guardar contacto'}</button>
          </div>
        </div>
      )}

      <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 16, overflow: 'hidden' }}>
        <p style={{ margin: 0, padding: '12px 16px', color: C.muted, fontSize: 11, fontWeight: 700, letterSpacing: '.12em', textTransform: 'uppercase' }}>Legal y cuenta</p>
        {[['/ayuda', 'Ayuda y soporte en vivo'], ['/terminos', 'Términos y condiciones'], ['/privacidad', 'Aviso de privacidad']].map(([h, t]) => (
          <Link key={h} href={h} style={{ display: 'flex', justifyContent: 'space-between', padding: '14px 16px', borderTop: `1px solid ${C.border}`, color: C.text, textDecoration: 'none', fontSize: 14, fontWeight: 600 }}>{t}<span style={{ color: C.muted }}>›</span></Link>
        ))}
        <Link href="/eliminar-cuenta" style={{ display: 'flex', justifyContent: 'space-between', padding: '14px 16px', borderTop: `1px solid ${C.border}`, color: C.red, textDecoration: 'none', fontSize: 14, fontWeight: 700 }}>Eliminar mi cuenta<span>›</span></Link>
      </div>
    </div>
  );
}
