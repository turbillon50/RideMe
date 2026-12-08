"use client";
import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { useTripStore } from "@/store/tripStore";
import { useI18n } from "@/lib/i18n";
import { BottomNav } from "@/components/layout/BottomNav";
import { AvisosBanner } from "@/components/AvisosBanner";
import { haptic } from "@/lib/haptics";

const C = { bg: '#0B0E0A', surface: '#10140E', border: 'rgba(198,244,50,0.18)',
  violet: '#C6F432', cyan: '#E4F53A', text: '#F6F9F2', muted: '#9DA898' };

const STEPS = [
  "Publicando tu solicitud...",
  "Notificando choferes cercanos...",
  "Esperando confirmación...",
  "Conectando con el mejor chofer...",
];

export default function OffersPage() {
  const router = useRouter();
  const { activeRide, setActiveRide } = useTripStore();
  const { t } = useI18n();
  const [stepIdx, setStepIdx] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [ofertas, setOfertas] = useState<any[]>([]);
  const [eligiendo, setEligiendo] = useState<string | null>(null);
  const [aviso, setAviso] = useState('');

  const poll = useCallback(async () => {
    if (!activeRide?.id) return;
    try {
      const res = await fetch(`/api/rides/${activeRide.id}`);
      const data = await res.json();
      const ride = data.data;
      if (!ride) return;
      setActiveRide(ride);
      if (ride.status === 'accepted' || ride.status === 'driver_en_route') {
        router.push('/app/trip'); return;
      }
      if (ride.status === 'cancelled') { setActiveRide(null); router.push('/app'); return; }
      const o = await fetch(`/api/rides/${activeRide.id}/offers`).then(r => r.json());
      if (o.ok) setOfertas(prev => { const n = o.data ?? []; if (n.length > prev.length) haptic('aviso'); return n; });
    } catch {}
  }, [activeRide?.id]);

  useEffect(() => {
    if (!activeRide?.id) { router.push('/app'); return; }
    poll();
    const pollId = setInterval(poll, 4000);
    const stepId = setInterval(() => setStepIdx(i => Math.min(i + 1, STEPS.length - 1)), 4000);
    const elId   = setInterval(() => setElapsed(e => e + 1), 1000);
    return () => { clearInterval(pollId); clearInterval(stepId); clearInterval(elId); };
  }, [activeRide?.id, poll]);

  const responder = async (offerId: string, action: 'accept' | 'reject') => {
    if (!activeRide?.id) return;
    setEligiendo(offerId); setAviso('');
    try {
      const res = await fetch(`/api/rides/${activeRide.id}/offers/${offerId}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action }) });
      const data = await res.json();
      if (!data.ok) setAviso(data.error || 'No se pudo');
      if (action === 'accept' && data.ok) { setActiveRide(data.data); router.push('/app/trip'); return; }
      setOfertas(prev => prev.filter(x => x.id !== offerId));
    } catch { setAviso('Sin conexión'); }
    setEligiendo(null);
  };

  const handleCancel = async () => {
    if (!activeRide?.id) return;
    await fetch(`/api/rides/${activeRide.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'cancel', cancelReason: 'Cancelado por pasajero' }),
    });
    setActiveRide(null);
    router.push('/app');
  };

  const mins = Math.floor(elapsed / 60), secs = elapsed % 60;

  return (
    <div style={{ minHeight: '100vh', background: C.bg, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
      {/* Radar animation */}
      <div style={{ position: 'relative', width: 140, height: 140, marginBottom: 32 }}>
        {[1,2,3].map(i => (
          <motion.div key={i} style={{ position: 'absolute', inset: 0, borderRadius: '50%', border: `1px solid ${C.violet}` }}
            animate={{ scale: [1, 2.5], opacity: [0.5, 0] }}
            transition={{ duration: 2.5, delay: i * 0.8, repeat: Infinity, ease: 'easeOut' }} />
        ))}
        <div style={{ position: 'absolute', inset: 20, borderRadius: '50%', background: C.violet + '22', border: `2px solid ${C.violet}`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke={C.violet} strokeWidth="1.5"><path d="M5 17H3a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11a2 2 0 0 1 2 2v3"/><rect x="9" y="11" width="14" height="10" rx="2"/><circle cx="12" cy="16" r="1"/></svg>
        </div>
      </div>

      <h2 style={{ fontSize: 22, fontWeight: 800, color: C.text, margin: '0 0 8px', textAlign: 'center' }}>
        {t('searching')}
      </h2>

      {activeRide && (
        <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 14, padding: '16px 20px', marginBottom: 20, width: '100%', maxWidth: 340 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: C.muted, marginBottom: 8 }}>
            <span>Solicitud enviada</span>
            <span style={{ fontFamily: 'JetBrains Mono, monospace', color: C.cyan }}>{String(mins).padStart(2,'0')}:{String(secs).padStart(2,'0')}</span>
          </div>
          <p style={{ fontSize: 13, color: C.text, margin: '0 0 4px' }}>{activeRide.origin_address || 'Tu ubicación'}</p>
          <p style={{ fontSize: 13, color: C.muted, margin: 0 }}>{activeRide.destination_address || 'Destino'}</p>
          <p style={{ fontSize: 20, fontWeight: 800, color: C.violet, margin: '10px 0 0', fontFamily: 'JetBrains Mono, monospace' }}>
            ${activeRide.proposed_price} MXN
          </p>
        </div>
      )}

      {ofertas.length > 0 && (
        <div style={{ width: '100%', maxWidth: 340, marginBottom: 20 }}>
          <p style={{ fontSize: 12, color: C.muted, margin: '0 0 8px', textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: 700 }}>Conductores que te ofrecen otro precio</p>
          <AnimatePresence>
            {ofertas.map(o => (
              <motion.div key={o.id} layout initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: -40 }}
                style={{ background: C.surface, border: `1.5px solid ${C.violet}`, borderRadius: 14, padding: '14px 16px', marginBottom: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <p style={{ fontSize: 14, fontWeight: 700, color: C.text, margin: 0 }}>{o.driver_name || 'Conductor'} · ★ {Number(o.rating_average || 5).toFixed(1)}</p>
                    <p style={{ fontSize: 12, color: C.muted, margin: '2px 0 0' }}>{[o.make, o.model, o.color].filter(Boolean).join(' ') || 'Vehículo verificado'}{o.plate_number ? ` · ${o.plate_number}` : ''}</p>
                  </div>
                  <p style={{ fontSize: 22, fontWeight: 800, color: C.violet, margin: 0, fontFamily: 'JetBrains Mono, monospace' }}>${Number(o.price).toLocaleString('es-MX')}</p>
                </div>
                <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
                  <button onClick={() => responder(o.id, 'reject')} disabled={!!eligiendo}
                    style={{ flex: 1, padding: '10px 0', borderRadius: 10, border: `1px solid ${C.border}`, background: 'transparent', color: C.muted, fontWeight: 600, cursor: 'pointer' }}>No</button>
                  <button onClick={() => responder(o.id, 'accept')} disabled={!!eligiendo}
                    style={{ flex: 2, padding: '10px 0', borderRadius: 10, border: 'none', background: C.violet, color: '#0B1100', fontWeight: 800, cursor: 'pointer' }}>{eligiendo === o.id ? '...' : 'Aceptar'}</button>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}
      {aviso && <p style={{ fontSize: 13, color: '#F87171', margin: '0 0 12px' }}>{aviso}</p>}

      <AnimatePresence mode="wait">
        <motion.p key={stepIdx} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}
          style={{ fontSize: 13, color: C.muted, marginBottom: 32, textAlign: 'center' }}>
          {STEPS[stepIdx]}
        </motion.p>
      </AnimatePresence>

      <button onClick={handleCancel} style={{ background: 'transparent', border: `1px solid rgba(239,68,68,0.3)`, color: '#ef4444', padding: '10px 28px', borderRadius: 10, fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
        {t('cancel_ride')}
      </button>

      <AvisosBanner texto="¿Te avisamos cuando lleguen ofertas, aunque cierres la app?" />
      <BottomNav role="passenger" />
    </div>
  );
}
