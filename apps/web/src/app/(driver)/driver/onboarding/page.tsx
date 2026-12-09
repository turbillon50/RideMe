'use client';
import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useUser } from '@clerk/nextjs';
import { useRouter } from 'next/navigation';
import { MARCA } from '@/lib/marca';
import { activarAvisos, pushSoportado } from '@/lib/push-client';
import { haptic } from '@/lib/haptics';

// Onboarding del conductor — modo guiado de la Ley del Onboarding (Vulcano, 8-dic-2026):
// te recibe y dice qué es / qué no es → tus datos → tu vehículo → documentos → permisos → acuerdo → llegada.
// Guarda cada paso (servidor + este dispositivo) y retoma donde te quedaste.

const C = {
  bg: '#000000', surface: '#0A0A0A', surface2: '#141414',
  border:'rgba(198,244,50,0.26)', lima: '#C6F432', lima2: '#E4F53A',
  text: '#FFFFFF', muted:'#C4CEBC', ok: '#10b981', red: '#ef4444', ink: '#0B1100',
};
const PASOS = ['Bienvenida', 'Tus datos', 'Tu vehículo', 'Documentos', 'Permisos', 'Acuerdo'];
const CLAVE = 'rideme-onb-conductor';

const Si = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={C.lima} strokeWidth="2.4" style={{ flexShrink: 0, marginTop: 2 }}><polyline points="20 6 9 17 4 12" /></svg>;
const No = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={C.red} strokeWidth="2.4" style={{ flexShrink: 0, marginTop: 2 }}><line x1="6" y1="6" x2="18" y2="18" /><line x1="18" y1="6" x2="6" y2="18" /></svg>;

function Campo({ label, id, ...props }: any) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <label htmlFor={id} style={{ fontSize: 12, fontWeight: 600, color: C.muted, letterSpacing: '0.04em' }}>{label}</label>
      <input id={id} {...props} style={{ background: C.surface2, border: `1px solid ${C.border}`, borderRadius: 12, padding: '12px 14px', color: C.text, fontSize: 15, outline: 'none', width: '100%', boxSizing: 'border-box' }} />
    </div>
  );
}

function Subir({ label, tipo, valor, onListo, obligatorio }: { label: string; tipo: string; valor?: string; onListo: (url: string) => void; obligatorio?: boolean }) {
  const [subiendo, setSubiendo] = useState(false);
  const [error, setError] = useState('');
  const ref = useRef<HTMLInputElement>(null);
  const subir = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]; if (!f) return;
    if (f.size > 2 * 1024 * 1024) { setError('Máximo 2 MB. Toma la foto otra vez o redúcela.'); return; }
    setSubiendo(true); setError('');
    const form = new FormData(); form.append('file', f); form.append('doc_type', tipo);
    try {
      const d = await fetch('/api/upload', { method: 'POST', body: form }).then(r => r.json());
      if (d.ok) { onListo(d.url); haptic('exito'); } else setError(d.error || 'No se pudo subir');
    } catch { setError('Sin conexión'); }
    setSubiendo(false);
  };
  return (
    <button type="button" onClick={() => ref.current?.click()} style={{ cursor: 'pointer', border: `1.5px dashed ${valor ? C.lima : C.border}`, borderRadius: 14, padding: 12, textAlign: 'center', background: valor ? 'rgba(198,244,50,0.06)' : 'transparent', minHeight: 116, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6, color: C.text }}>
      <input ref={ref} type="file" accept="image/*,application/pdf" capture="environment" onChange={subir} style={{ display: 'none' }} />
      {valor && valor.startsWith('data:image')
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={valor} alt="" style={{ maxHeight: 64, borderRadius: 8 }} />
        : <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke={valor ? C.lima : C.muted} strokeWidth="1.6"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="17 8 12 3 7 8" /><line x1="12" y1="3" x2="12" y2="15" /></svg>}
      <span style={{ fontSize: 12, fontWeight: 600 }}>{label}{obligatorio ? ' *' : ''}</span>
      <span style={{ fontSize: 11, color: error ? C.red : valor ? C.lima : C.muted }}>{error || (subiendo ? 'Subiendo…' : valor ? 'Listo · toca para cambiar' : 'Foto o PDF')}</span>
    </button>
  );
}

export default function OnboardingConductor() {
  const { user, isLoaded, isSignedIn } = useUser();
  const router = useRouter();
  const [paso, setPaso] = useState(0);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const [terminado, setTerminado] = useState(false);
  const [datos, setDatos] = useState({ full_name: '', phone: '', license_number: '', license_expiry: '' });
  const [auto, setAuto] = useState({ make: '', model: '', year: '', color: '', plate_number: '', vehicle_type: 'sedan' });
  const [docs, setDocs] = useState<Record<string, string>>({});
  const [ubic, setUbic] = useState<'pendiente' | 'ok' | 'negado'>('pendiente');
  const [avisos, setAvisos] = useState<'pendiente' | 'ok' | 'negado' | 'no'>('pendiente');
  const [acepto, setAcepto] = useState(false);

  // Retomar lo guardado en el dispositivo
  useEffect(() => {
    try {
      const g = JSON.parse(localStorage.getItem(CLAVE) || 'null');
      if (g) { setPaso(g.paso ?? 0); g.datos && setDatos(g.datos); g.auto && setAuto(g.auto); }
    } catch {}
    if (typeof navigator !== 'undefined' && navigator.permissions) {
      navigator.permissions.query({ name: 'geolocation' as PermissionName }).then(r => setUbic(r.state === 'granted' ? 'ok' : r.state === 'denied' ? 'negado' : 'pendiente')).catch(() => {});
    }
    if (typeof Notification !== 'undefined') setAvisos(Notification.permission === 'granted' ? 'ok' : Notification.permission === 'denied' ? 'negado' : 'pendiente');
    if (!pushSoportado()) setAvisos('no');
  }, []);
  useEffect(() => {
    if (user) setDatos(d => ({ ...d, full_name: d.full_name || user.fullName || '', phone: d.phone || user.primaryPhoneNumber?.phoneNumber || '' }));
  }, [user]);
  useEffect(() => { try { localStorage.setItem(CLAVE, JSON.stringify({ paso, datos, auto })); } catch {} }, [paso, datos, auto]);

  const ok1 = datos.full_name.trim() && datos.phone.replace(/\D/g, '').length >= 10 && datos.license_number.trim() && datos.license_expiry;
  const ok2 = auto.make.trim() && auto.model.trim() && /^\d{4}$/.test(auto.year) && auto.color.trim() && auto.plate_number.trim().length >= 5;
  const ok3 = docs.photo_selfie && docs.license_front && docs.vehicle_registration && docs.insurance;
  const puede = paso === 0 || paso === 4 || (paso === 1 && ok1) || (paso === 2 && ok2) || (paso === 3 && ok3) || (paso === 5 && acepto);

  const guardar = async (step: number) => {
    const r = await fetch('/api/driver/onboarding', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: user?.primaryEmailAddress?.emailAddress, ...datos,
        vehicle_make: auto.make, vehicle_model: auto.model, vehicle_year: parseInt(auto.year) || null,
        vehicle_color: auto.color, plate_number: auto.plate_number.toUpperCase(), vehicle_type: auto.vehicle_type,
        step_completed: step,
      }),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || 'No se pudo guardar');
  };

  const siguiente = async () => {
    setError('');
    if (paso === 0 && isLoaded && !isSignedIn) {
      try { localStorage.setItem(CLAVE, JSON.stringify({ paso: 1, datos, auto })); } catch {}
      router.push('/sign-up?redirect_url=' + encodeURIComponent('/driver/onboarding'));
      return;
    }
    setGuardando(true);
    try {
      if (paso === 1) await guardar(1);
      if (paso === 2) await guardar(2);
      if (paso === 5) {
        await guardar(3);
        await fetch('/api/legal/aceptar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ documentos: ['terminos', 'privacidad', 'conductor'], completarOnboarding: true }) });
        try { localStorage.removeItem(CLAVE); } catch {}
        haptic('exito'); setTerminado(true); setGuardando(false); return;
      }
      setPaso(p => p + 1);
    } catch (e: any) { setError(e.message || 'Algo falló, intenta otra vez'); haptic('error'); }
    setGuardando(false);
  };

  const pedirUbicacion = () => navigator.geolocation?.getCurrentPosition(() => { setUbic('ok'); haptic('exito'); }, (e) => setUbic(e.code === 1 ? 'negado' : 'pendiente'), { enableHighAccuracy: true, timeout: 15000 });
  const pedirAvisos = async () => { const r = await activarAvisos(); setAvisos(r === 'granted' ? 'ok' : r === 'denied' ? 'negado' : r === 'no-soportado' ? 'no' : 'pendiente'); if (r === 'granted') haptic('exito'); };

  if (terminado) return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: C.bg, padding: 24 }}>
      <motion.div initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} style={{ textAlign: 'center', maxWidth: 400 }}>
        <div style={{ width: 68, height: 68, borderRadius: '50%', background: 'rgba(198,244,50,0.14)', border: `2px solid ${C.lima}`, display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 20px' }}>
          <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke={C.lima} strokeWidth="2.4"><polyline points="20 6 9 17 4 12" /></svg>
        </div>
        <h2 style={{ color: C.text, fontSize: 24, fontWeight: 800, margin: '0 0 8px' }}>Solicitud enviada</h2>
        <p style={{ color: C.muted, fontSize: 15, lineHeight: 1.6 }}>Revisamos tus documentos y te avisamos en cuanto tu cuenta quede aprobada. Mientras, ya puedes ver tu panel de conductor.</p>
        <button onClick={() => router.push('/driver')} style={{ marginTop: 24, width: '100%', padding: '15px 0', borderRadius: 14, border: 'none', background: `linear-gradient(135deg, ${C.lima}, ${C.lima2})`, color: C.ink, fontWeight: 800, fontSize: 15, cursor: 'pointer' }}>Ir a mi panel</button>
      </motion.div>
    </div>
  );

  return (
    <div style={{ minHeight: '100vh', background: C.bg, padding: 'calc(env(safe-area-inset-top) + 10px) 18px 120px', maxWidth: 520, margin: '0 auto' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14, minHeight: 44 }}>
        <button type="button" aria-label="Regresar"
          onClick={() => { if (paso > 0) { setError(''); setPaso(p => p - 1); } else if (window.history.length > 1) router.back(); else router.push('/app'); }}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 44, padding: '0 14px 0 10px', borderRadius: 999, border: `1px solid ${C.border}`, background: C.surface, color: C.text, fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6" /></svg>
          {paso > 0 ? 'Atrás' : 'Salir'}
        </button>
        {paso === 4 && <button onClick={() => setPaso(5)} style={{ background: 'none', border: 'none', color: C.muted, fontSize: 13, cursor: 'pointer' }}>Saltar</button>}
      </div>

      {paso > 0 && <>
        <div style={{ display: 'flex', gap: 5, marginBottom: 10 }}>
          {PASOS.slice(1).map((_, i) => <div key={i} style={{ flex: 1, height: 3, borderRadius: 99, background: paso > i + 1 ? C.lima2 : paso === i + 1 ? C.lima : C.border, transition: 'background .3s' }} />)}
        </div>
        <p style={{ fontSize: 11, color: C.muted, textTransform: 'uppercase', letterSpacing: '0.12em', marginBottom: 18 }}>Paso {paso} de {PASOS.length - 1} · {PASOS[paso]}</p>
      </>}

      <AnimatePresence mode="wait">
        <motion.div key={paso} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.22 }}>

          {paso === 0 && (
            <div>
              <div style={{ borderRadius: 20, overflow: 'hidden', position: 'relative', height: 200, marginBottom: 20 }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/brand/driver.jpg" alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(180deg, transparent 40%, rgba(11,14,10,.92))' }} />
                <p style={{ position: 'absolute', left: 16, bottom: 14, margin: 0, color: C.text, fontSize: 24, fontWeight: 800 }}>Maneja con {MARCA.app}</p>
              </div>
              <p style={{ color: C.text, fontSize: 15, lineHeight: 1.6, margin: '0 0 16px' }}>Recibes viajes de pasajeros de {MARCA.ciudad} cerca de ti. Tú decides cuándo conectarte, qué viajes tomar y puedes contraofertar el precio.</p>
              <div style={{ display: 'grid', gap: 10, background: C.surface, border: `1px solid ${C.border}`, borderRadius: 16, padding: 16 }}>
                {[
                  [true, 'El precio del viaje es tuyo completo: no cobramos porcentaje.'],
                  [true, `Pagas $${MARCA.cuotaSemanal} a la semana y $${MARCA.cuotaServicio} por cada viaje que te dé la app.`],
                  [true, 'Ves tu saldo y pagas con Mercado Pago desde "Mi plan".'],
                  [false, 'No somos una flotilla: necesitas tu propio vehículo, licencia y seguro vigentes.'],
                  [false, 'No se activa sin revisar tus documentos; te avisamos al aprobarte.'],
                ].map(([si, t], i) => <div key={i} style={{ display: 'flex', gap: 10, color: C.text, fontSize: 14, lineHeight: 1.45 }}>{si ? <Si /> : <No />}<span>{t as string}</span></div>)}
              </div>
              <p style={{ color: C.muted, fontSize: 13, margin: '14px 0 0' }}>Te toma unos 5 minutos. Ten a la mano tu licencia, tarjeta de circulación y póliza de seguro. Si te sales, retomas donde te quedaste.</p>
            </div>
          )}

          {paso === 1 && (
            <div style={{ display: 'grid', gap: 14 }}>
              <h2 style={{ color: C.text, fontSize: 22, fontWeight: 800, margin: 0 }}>Tus datos</h2>
              <Campo label="Nombre completo, como en tu licencia" id="n" value={datos.full_name} onChange={(e: any) => setDatos(d => ({ ...d, full_name: e.target.value }))} placeholder="Juan García López" autoComplete="name" />
              <Campo label="Celular" id="t" type="tel" inputMode="tel" value={datos.phone} onChange={(e: any) => setDatos(d => ({ ...d, phone: e.target.value }))} placeholder="999 123 4567" autoComplete="tel" />
              <Campo label="Número de licencia" id="l" value={datos.license_number} onChange={(e: any) => setDatos(d => ({ ...d, license_number: e.target.value }))} placeholder="Como aparece en tu licencia" />
              <Campo label="Vence" id="v" type="date" value={datos.license_expiry} onChange={(e: any) => setDatos(d => ({ ...d, license_expiry: e.target.value }))} />
            </div>
          )}

          {paso === 2 && (
            <div style={{ display: 'grid', gap: 14 }}>
              <h2 style={{ color: C.text, fontSize: 22, fontWeight: 800, margin: 0 }}>Tu vehículo</h2>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <Campo label="Marca" id="mk" value={auto.make} onChange={(e: any) => setAuto(a => ({ ...a, make: e.target.value }))} placeholder="Nissan" />
                <Campo label="Modelo" id="md" value={auto.model} onChange={(e: any) => setAuto(a => ({ ...a, model: e.target.value }))} placeholder="Versa" />
                <Campo label="Año" id="yr" inputMode="numeric" maxLength={4} value={auto.year} onChange={(e: any) => setAuto(a => ({ ...a, year: e.target.value.replace(/\D/g, '') }))} placeholder="2022" />
                <Campo label="Color" id="cl" value={auto.color} onChange={(e: any) => setAuto(a => ({ ...a, color: e.target.value }))} placeholder="Blanco" />
              </div>
              <Campo label="Placas" id="pl" value={auto.plate_number} onChange={(e: any) => setAuto(a => ({ ...a, plate_number: e.target.value.toUpperCase() }))} placeholder="YZA-123-B" autoCapitalize="characters" />
              <div>
                <p style={{ fontSize: 12, fontWeight: 600, color: C.muted, margin: '0 0 8px' }}>Tipo</p>
                <div style={{ display: 'flex', gap: 8 }}>
                  {[['sedan', 'Sedán'], ['suv', 'SUV'], ['van', 'Van']].map(([v, l]) => (
                    <button key={v} type="button" onClick={() => setAuto(a => ({ ...a, vehicle_type: v }))} style={{ flex: 1, padding: '11px 0', borderRadius: 12, border: `1.5px solid ${auto.vehicle_type === v ? C.lima : C.border}`, background: auto.vehicle_type === v ? 'rgba(198,244,50,0.12)' : 'transparent', color: auto.vehicle_type === v ? C.lima : C.muted, fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>{l}</button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {paso === 3 && (
            <div style={{ display: 'grid', gap: 14 }}>
              <h2 style={{ color: C.text, fontSize: 22, fontWeight: 800, margin: 0 }}>Documentos</h2>
              <p style={{ fontSize: 14, color: C.muted, margin: 0, lineHeight: 1.5 }}>Con la cámara del celular basta. Solo los revisa el equipo de aprobación.</p>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <Subir label="Selfie de frente" tipo="photo_selfie" valor={docs.photo_selfie} obligatorio onListo={u => setDocs(d => ({ ...d, photo_selfie: u }))} />
                <Subir label="Licencia (frente)" tipo="license_front" valor={docs.license_front} obligatorio onListo={u => setDocs(d => ({ ...d, license_front: u }))} />
                <Subir label="Licencia (reverso)" tipo="license_back" valor={docs.license_back} onListo={u => setDocs(d => ({ ...d, license_back: u }))} />
                <Subir label="Tarjeta de circulación" tipo="vehicle_registration" valor={docs.vehicle_registration} obligatorio onListo={u => setDocs(d => ({ ...d, vehicle_registration: u }))} />
                <Subir label="Póliza de seguro" tipo="insurance" valor={docs.insurance} obligatorio onListo={u => setDocs(d => ({ ...d, insurance: u }))} />
                <Subir label="INE (frente)" tipo="id_front" valor={docs.id_front} onListo={u => setDocs(d => ({ ...d, id_front: u }))} />
              </div>
            </div>
          )}

          {paso === 4 && (
            <div style={{ display: 'grid', gap: 14 }}>
              <h2 style={{ color: C.text, fontSize: 22, fontWeight: 800, margin: 0 }}>Para que te lleguen viajes</h2>
              {[
                { t: 'Ubicación', d: 'Te mostramos viajes cerca y guiamos al pasajero hacia ti. Solo se usa mientras estás conectado o en un viaje.', e: ubic, a: pedirUbicacion },
                { t: 'Avisos', d: 'Te avisamos al instante cuando hay un viaje nuevo o aceptan tu oferta, aunque tengas la app cerrada.', e: avisos, a: pedirAvisos },
              ].map((p) => (
                <div key={p.t} style={{ background: C.surface, border: `1px solid ${p.e === 'ok' ? C.lima : C.border}`, borderRadius: 16, padding: 16 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                    <p style={{ margin: 0, color: C.text, fontWeight: 800, fontSize: 16 }}>{p.t}</p>
                    {p.e === 'ok' ? <span style={{ color: C.lima, fontSize: 13, fontWeight: 700 }}>Activado</span>
                      : p.e === 'no' ? <span style={{ color: C.muted, fontSize: 12 }}>Instala la app para activarlo</span>
                      : <button type="button" onClick={p.a} style={{ padding: '9px 16px', borderRadius: 10, border: 'none', background: C.lima, color: C.ink, fontWeight: 800, fontSize: 13, cursor: 'pointer' }}>Permitir</button>}
                  </div>
                  <p style={{ margin: '8px 0 0', color: C.muted, fontSize: 13, lineHeight: 1.5 }}>{p.d}</p>
                  {p.e === 'negado' && <p style={{ margin: '8px 0 0', color: C.lima2, fontSize: 12 }}>Lo bloqueaste antes. Actívalo en los ajustes del navegador o del celular.</p>}
                </div>
              ))}
              <p style={{ color: C.muted, fontSize: 13, margin: 0 }}>Puedes dejarlo para después; lo cambias cuando quieras en tu perfil.</p>
            </div>
          )}

          {paso === 5 && (
            <div style={{ display: 'grid', gap: 14 }}>
              <h2 style={{ color: C.text, fontSize: 22, fontWeight: 800, margin: 0 }}>El acuerdo, en corto</h2>
              <div style={{ display: 'grid', gap: 10, background: C.surface, border: `1px solid ${C.border}`, borderRadius: 16, padding: 16 }}>
                {[
                  `Cuota de $${MARCA.cuotaSemanal} por semana con la cuenta aprobada y $${MARCA.cuotaServicio} por viaje captado por la app. Se generan cada lunes y en cada viaje.`,
                  'El precio que acuerdas con el pasajero es tuyo. Cobras directo en efectivo o transferencia.',
                  'Licencia, tarjeta de circulación y seguro siempre vigentes. Si vencen, se pausa tu cuenta.',
                  'Respeto, cero alcohol al volante y nada de discriminar. Los reportes fundados suspenden la cuenta.',
                  'Tus documentos y tu ubicación se usan solo para operar y por seguridad, como dice el aviso de privacidad.',
                ].map((t, i) => <div key={i} style={{ display: 'flex', gap: 10, color: C.text, fontSize: 14, lineHeight: 1.45 }}><Si /><span>{t}</span></div>)}
              </div>
              <label style={{ display: 'flex', gap: 12, alignItems: 'flex-start', cursor: 'pointer', background: C.surface2, border: `1px solid ${acepto ? C.lima : C.border}`, borderRadius: 14, padding: 14 }}>
                <input type="checkbox" checked={acepto} onChange={e => setAcepto(e.target.checked)} style={{ marginTop: 3, width: 18, height: 18, accentColor: C.lima }} />
                <span style={{ fontSize: 14, color: C.text, lineHeight: 1.5 }}>
                  Soy mayor de edad, mis datos son verdaderos y acepto los <a href="/terminos" target="_blank" style={{ color: C.lima }}>Términos y condiciones</a> (incluidas las cuotas para conductores) y el <a href="/privacidad" target="_blank" style={{ color: C.lima }}>Aviso de privacidad</a>.
                </span>
              </label>
            </div>
          )}
        </motion.div>
      </AnimatePresence>

      {error && <p style={{ color: C.red, fontSize: 13, marginTop: 14 }}>{error}</p>}

      <div style={{ position: 'fixed', left: 0, right: 0, bottom: 0, padding: '14px 18px calc(14px + env(safe-area-inset-bottom))', background: 'linear-gradient(180deg, rgba(11,14,10,0), rgba(11,14,10,.96) 30%)' }}>
        <div style={{ maxWidth: 520, margin: '0 auto', display: 'flex', gap: 10 }}>
          {paso > 0 && <button type="button" onClick={() => { setError(''); setPaso(p => p - 1); }} style={{ flex: 1, padding: '15px 0', borderRadius: 14, border: `1px solid ${C.border}`, background: C.surface, color: C.muted, fontWeight: 700, fontSize: 14, cursor: 'pointer' }}>Atrás</button>}
          <button type="button" onClick={siguiente} disabled={!puede || guardando} data-haptic={paso === 5 ? 'exito' : undefined}
            style={{ flex: 2.4, padding: '15px 0', borderRadius: 14, border: 'none', background: puede ? `linear-gradient(135deg, ${C.lima}, ${C.lima2})` : 'rgba(198,244,50,0.18)', color: puede ? C.ink : C.muted, fontWeight: 800, fontSize: 15, cursor: puede ? 'pointer' : 'not-allowed', opacity: guardando ? 0.7 : 1, boxShadow: puede ? '0 6px 18px rgba(198,244,50,0.25), inset 0 -2px 0 rgba(0,0,0,0.18)' : 'none' }}>
            {guardando ? 'Guardando…' : paso === 0 ? (isSignedIn ? 'Empezar' : 'Crear mi cuenta y empezar') : paso === 4 ? 'Siguiente: el acuerdo' : paso === 5 ? 'Enviar solicitud' : `Siguiente: ${PASOS[paso + 1].toLowerCase()}`}
          </button>
        </div>
      </div>
    </div>
  );
}
