"use client";
import { useEffect, useRef, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { MapView } from "@/components/maps/MapView";
import { useTripStore } from "@/store/tripStore";
import { BottomNav } from "@/components/layout/BottomNav";
import { CompartirViaje } from "@/components/ride/CompartirViaje";
import { AvisosBanner } from "@/components/AvisosBanner";
import { useI18n } from "@/lib/i18n";
import { haptic } from "@/lib/haptics";

const C = { bg: '#0B0E0A', surface: '#10140E', surface2: '#161B13',
  border: 'rgba(198,244,50,0.18)', lima: '#C6F432', lima2: '#E4F53A',
  ok: '#10b981', text: '#F6F9F2', muted: '#9DA898', ink: '#0B1100', red: '#ef4444' };

const ESTADO: Record<string, { t: string; c: string }> = {
  accepted: { t: 'Conductor confirmado · va por ti', c: C.lima },
  driver_en_route: { t: 'Tu conductor va en camino', c: C.lima2 },
  arrived: { t: 'Tu conductor llegó', c: C.lima2 },
  in_progress: { t: 'En camino a tu destino', c: C.ok },
  completed: { t: 'Llegaste', c: C.ok },
  cancelled: { t: 'Viaje cancelado', c: C.red },
};

function Estrellas({ value, onRate }: { value: number; onRate: (n: number) => void }) {
  return (
    <div style={{ display: 'flex', gap: 10, justifyContent: 'center', margin: '14px 0' }}>
      {[1, 2, 3, 4, 5].map(n => (
        <button key={n} aria-label={`${n} estrellas`} onClick={() => onRate(n)} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 2 }}>
          <svg width="34" height="34" viewBox="0 0 24 24" fill={n <= value ? C.lima : 'none'} stroke={n <= value ? C.lima : C.muted} strokeWidth="1.5"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" /></svg>
        </button>
      ))}
    </div>
  );
}

export default function TripTrackingPage() {
  const router = useRouter();
  const { activeRide, setActiveRide } = useTripStore();
  const { t } = useI18n();
  const [ride, setRide] = useState<any>(activeRide);
  const [rating, setRating] = useState(5);
  const [ratingSent, setRatingSent] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const ultimoEstado = useRef<string | null>(null);

  const poll = useCallback(async () => {
    if (!activeRide?.id) return;
    try {
      const data = await fetch(`/api/rides/${activeRide.id}`).then(r => r.json());
      if (data.ok) {
        const st = data.data.status;
        if (ultimoEstado.current && st !== ultimoEstado.current) haptic(st === 'arrived' ? 'llegada' : st === 'cancelled' ? 'error' : 'aviso');
        ultimoEstado.current = st;
        setRide(data.data); setActiveRide(data.data);
      }
    } catch {}
  }, [activeRide?.id, setActiveRide]);

  useEffect(() => {
    if (!activeRide?.id) { router.push('/app'); return; }
    poll();
    const id = setInterval(poll, 6000);
    return () => clearInterval(id);
  }, [activeRide?.id, poll, router]);

  const accion = async (action: string, extra: any = {}) => {
    if (!ride?.id) return null;
    setOcupado(true);
    try {
      const d = await fetch(`/api/rides/${ride.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, ...extra }) }).then(r => r.json());
      if (d?.data) setRide(d.data);
      return d;
    } finally { setOcupado(false); }
  };

  const cancelar = async () => { await accion('cancel'); setActiveRide(null); router.push('/app'); };
  const calificar = async () => {
    await accion('rate', { rating }); setRatingSent(true); haptic('exito');
    setTimeout(() => { setActiveRide(null); router.push('/app'); }, 1800);
  };

  if (!ride) return <div style={{ minHeight: '100vh', background: C.bg }} />;

  const status = ride.status || 'accepted';
  const est = ESTADO[status] ?? { t: status, c: C.lima };
  const terminado = status === 'completed';
  const activo = ['accepted', 'driver_en_route', 'arrived', 'in_progress'].includes(status);
  const puedeCancelar = ['searching', 'accepted', 'driver_en_route'].includes(status);
  const origen = ride.origin_latitude ? { lat: Number(ride.origin_latitude), lng: Number(ride.origin_longitude) } : undefined;
  const destino = ride.destination_latitude ? { lat: Number(ride.destination_latitude), lng: Number(ride.destination_longitude) } : undefined;
  const conductor = ride.driver_lat ? { lat: Number(ride.driver_lat), lng: Number(ride.driver_lng) } : undefined;

  return (
    <div style={{ minHeight: '100vh', background: C.bg, display: 'flex', flexDirection: 'column', paddingBottom: 90 }}>
      <div style={{ height: '44vh', position: 'relative' }}>
        <MapView center={conductor ?? origen} driverLocation={conductor} origin={origen} destination={destino} className="w-full h-full" />
      </div>

      <div style={{ background: C.surface, borderTop: `1px solid ${C.border}`, padding: '12px 20px', display: 'flex', alignItems: 'center', gap: 10 }}>
        <motion.div animate={{ scale: activo ? [1, 1.5, 1] : 1 }} transition={{ repeat: activo ? Infinity : 0, duration: 1.6 }} style={{ width: 9, height: 9, borderRadius: '50%', background: est.c, flexShrink: 0 }} />
        <span style={{ fontSize: 15, fontWeight: 800, color: est.c }}>{est.t}</span>
      </div>

      {ride.driver_name && (
        <div style={{ background: C.surface, borderBottom: `1px solid ${C.border}`, padding: '16px 20px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <div style={{ width: 52, height: 52, borderRadius: '50%', background: `linear-gradient(135deg, ${C.lima}, ${C.lima2})`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20, fontWeight: 800, color: C.ink, flexShrink: 0 }}>
              {ride.driver_name?.[0]?.toUpperCase() ?? '?'}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <p style={{ fontSize: 16, fontWeight: 800, color: C.text, margin: 0 }}>{ride.driver_name}</p>
              <p style={{ fontSize: 13, color: C.muted, margin: '2px 0 0' }}>{[ride.make, ride.model, ride.color].filter(Boolean).join(' · ')}</p>
            </div>
            <div style={{ textAlign: 'right' }}>
              {ride.plate_number && <p style={{ margin: 0, padding: '4px 8px', borderRadius: 8, background: C.surface2, border: `1px solid ${C.border}`, color: C.lima2, fontFamily: 'JetBrains Mono, monospace', fontSize: 14, fontWeight: 700 }}>{ride.plate_number}</p>}
              <p style={{ fontSize: 12, color: C.muted, margin: '6px 0 0' }}>{Number(ride.rating_average || 5).toFixed(1)} ★ · {ride.total_trips ?? 0} viajes</p>
            </div>
          </div>
          {activo && <p style={{ margin: '10px 0 0', fontSize: 12, color: C.muted }}>Antes de subir, revisa que placa, modelo y color coincidan.</p>}
          {ride.driver_phone && activo && (
            <a href={`tel:${ride.driver_phone}`} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 12, padding: '11px 14px', borderRadius: 12, background: C.surface2, border: `1px solid ${C.border}`, color: C.lima, textDecoration: 'none', fontSize: 14, fontWeight: 700 }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07A19.5 19.5 0 0 1 4.69 12 19.79 19.79 0 0 1 1.61 3.49 2 2 0 0 1 3.59 1.31h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L7.91 8.69a16 16 0 0 0 6.29 6.29l.77-.84a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z" /></svg>
              Llamar al conductor
            </a>
          )}
        </div>
      )}

      <div style={{ padding: '16px 20px', display: 'grid', gap: 14 }}>
        <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 14, padding: '14px 16px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 10 }}>
            <span style={{ fontSize: 12, color: C.muted }}>Precio acordado</span>
            <span style={{ fontSize: 22, fontWeight: 800, color: C.lima, fontFamily: 'JetBrains Mono, monospace' }}>${Number(ride.final_price ?? ride.proposed_price).toFixed(0)} MXN</span>
          </div>
          <div style={{ display: 'grid', gap: 8, fontSize: 13, color: C.text }}>
            <div style={{ display: 'flex', gap: 10 }}><span style={{ width: 10, height: 10, marginTop: 4, borderRadius: 3, background: C.text, flexShrink: 0 }} />{ride.origin_address}</div>
            <div style={{ display: 'flex', gap: 10 }}><span style={{ width: 10, height: 10, marginTop: 4, borderRadius: 3, background: C.lima, flexShrink: 0 }} />{ride.destination_address}</div>
          </div>
        </div>

        {status === 'arrived' && (
          <motion.button initial={{ scale: 0.96, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} disabled={ocupado} data-haptic="exito"
            onClick={() => accion('start')}
            style={{ width: '100%', padding: '16px 0', borderRadius: 14, border: 'none', background: `linear-gradient(135deg, ${C.lima}, ${C.lima2})`, color: C.ink, fontWeight: 800, fontSize: 16, cursor: 'pointer', boxShadow: '0 6px 18px rgba(198,244,50,.25)' }}>
            Ya estoy en el auto · iniciar viaje
          </motion.button>
        )}

        {activo && <CompartirViaje rideId={ride.id} />}

        <AnimatePresence>
          {terminado && !ride.belongings_confirmed_at && !ratingSent && (
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} style={{ background: 'rgba(228,245,58,0.08)', border: `1.5px solid ${C.lima2}`, borderRadius: 14, padding: 16, textAlign: 'center' }}>
              <p style={{ fontSize: 15, fontWeight: 800, color: C.lima2, margin: '0 0 6px' }}>Revisa tus pertenencias</p>
              <p style={{ fontSize: 13, color: C.muted, margin: '0 0 12px' }}>Celular, cartera, llaves, bolsas. Mejor ahora que después.</p>
              <button onClick={() => accion('confirm_belongings')} style={{ width: '100%', padding: '11px 0', borderRadius: 10, border: 'none', background: C.lima2, color: C.ink, fontWeight: 800, cursor: 'pointer' }}>Ya revisé</button>
            </motion.div>
          )}
          {terminado && !ratingSent && (
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 14, padding: '18px 16px', textAlign: 'center' }}>
              <p style={{ fontSize: 16, fontWeight: 800, color: C.text, margin: '0 0 2px' }}>{t('rate_driver')}</p>
              <p style={{ fontSize: 13, color: C.muted, margin: 0 }}>{ride.driver_name}</p>
              <Estrellas value={rating} onRate={(n) => { setRating(n); haptic('toque'); }} />
              <button onClick={calificar} disabled={ocupado} style={{ width: '100%', padding: '13px 0', borderRadius: 12, border: 'none', background: `linear-gradient(135deg, ${C.lima}, ${C.lima2})`, color: C.ink, fontWeight: 800, fontSize: 14, cursor: 'pointer' }}>{t('send_rating')}</button>
            </motion.div>
          )}
          {ratingSent && <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} style={{ textAlign: 'center', color: C.ok, fontSize: 16, fontWeight: 800, margin: 0 }}>Gracias por calificar</motion.p>}
        </AnimatePresence>

        {puedeCancelar && (
          <button onClick={cancelar} disabled={ocupado} data-haptic="aviso" style={{ width: '100%', padding: '13px 0', borderRadius: 12, border: '1px solid rgba(239,68,68,0.35)', background: 'transparent', color: C.red, fontWeight: 700, fontSize: 14, cursor: 'pointer' }}>
            {t('cancel_ride')}
          </button>
        )}

        {activo && (
          <a href="tel:911" data-haptic="aviso" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, padding: '12px 0', borderRadius: 12, border: '1px solid rgba(239,68,68,0.45)', background: 'rgba(239,68,68,0.08)', color: C.red, fontWeight: 800, fontSize: 14, textDecoration: 'none' }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" /><line x1="12" y1="9" x2="12" y2="13" /><line x1="12" y1="17" x2="12.01" y2="17" /></svg>
            Emergencia · llamar al 911
          </a>
        )}
      </div>
      <AvisosBanner texto="Activa los avisos y te decimos cuando tu conductor llegue." />
      <BottomNav role="passenger" />
    </div>
  );
}
