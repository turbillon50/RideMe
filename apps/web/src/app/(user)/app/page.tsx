'use client';
// Inicio del pasajero (Luis 8-dic-2026): mapa a pantalla completa; arriba solo menú y tu foto;
// abajo la pregunta y el composer. Lo demás aparece cuando ya hay a dónde ir.
import { MenuApp, BotonUsuario } from '@/components/layout/MenuApp';
import { useAuth } from '@clerk/nextjs';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { MapView } from '@/components/maps/MapView';
import { BottomSheet } from '@/components/ride/BottomSheet';
import { useGeolocation } from '@/hooks/useGeolocation';
import { useTripStore } from '@/store/tripStore';
import { CENTRO_MX } from '@/lib/zona';

export default function PassengerMapPage() {
  const router = useRouter();
  const { activeRide } = useTripStore();
  const { location } = useGeolocation({ watch: true, enableHighAccuracy: true });

  const [nearbyDrivers, setNearbyDrivers] = useState<Array<{ id: string; latitude: number; longitude: number }>>([]);
  const [mounted, setMounted] = useState(false);
  const [puntos, setPuntos] = useState<{ origen?: { lat: number; lng: number }; destino?: { lat: number; lng: number } }>({});
  const [ruta, setRuta] = useState<{ km: number; min: number } | null>(null);
  const [fase, setFase] = useState<'inicio' | 'armar'>('inicio');
  useEffect(() => { setMounted(true); document.body.classList.add('rm-mapa'); return () => document.body.classList.remove('rm-mapa'); }, []);

  // Cuenta nueva sin sus datos: primero la bienvenida corta.
  const { isSignedIn } = useAuth();
  useEffect(() => {
    if (!isSignedIn) return;
    fetch('/api/user/profile').then(r => r.json()).then(d => {
      const u = d?.user;
      if (u && !u.onboarding_completado_at && u.role === 'passenger' && !Number(u.total_rides)) router.replace('/bienvenida');
    }).catch(() => {});
  }, [isSignedIn, router]);

  const center = location ? { lat: location.latitude, lng: location.longitude } : CENTRO_MX;

  useEffect(() => {
    if (activeRide?.status === 'accepted' || activeRide?.status === 'driver_en_route') router.push('/app/trip');
    if (activeRide?.status === 'searching' || activeRide?.status === 'negotiating') router.push('/app/offers');
  }, [activeRide?.status, router]);

  useEffect(() => {
    if (!location) return;
    fetch(`/api/drivers/nearby?lat=${location.latitude}&lng=${location.longitude}&radius=8000`)
      .then((r) => r.json()).then((d) => setNearbyDrivers(d.data ?? [])).catch(() => {});
  }, [location?.latitude, location?.longitude]);

  if (!mounted) return <div className="min-h-screen bg-black" />;

  return (
    <div style={{ position: 'fixed', inset: 0, background: '#000', overflow: 'hidden' }}>
      <MapView
        center={center}
        userLocation={location ? { lat: location.latitude, lng: location.longitude } : undefined}
        drivers={nearbyDrivers}
        origin={puntos.destino ? puntos.origen : undefined}
        destination={puntos.destino}
        onRuta={setRuta}
        gpsArriba
        tapaAbajo={fase === 'armar' ? 440 : 300}
        className="w-full h-full"
      />

      {/* Velo arriba: que la marca y los botones se lean sobre cualquier parte del mapa */}
      <div aria-hidden style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 'calc(env(safe-area-inset-top) + 110px)', zIndex: 15, pointerEvents: 'none', background: 'linear-gradient(180deg,rgba(0,0,0,.72),rgba(0,0,0,0))' }} />
      {/* Arriba: menú en una esquina, tu foto en la otra. Nada más. */}
      <div className="rm-escala" style={{ position: 'absolute', top: 0, left: 0, right: 0, zIndex: 20, padding: 'calc(14px + env(safe-area-inset-top)) 16px 0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', pointerEvents: 'none' }}>
        <div style={{ pointerEvents: 'auto' }}><MenuApp /></div>
        {!(ruta && fase === 'armar') && <span className="rm-marca-top" aria-label="RideMe">Ride<span>Me</span></span>}
        <AnimatePresence>
          {ruta && fase === 'armar' && (
            <motion.div key="ruta" initial={{ opacity: 0, y: -8, scale: .96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -8 }}
              className="rm-vidrio" style={{ pointerEvents: 'auto', padding: '10px 15px', borderRadius: 999, color: '#fff', fontWeight: 700, fontSize: 13.5 }}>
              <span style={{ color: '#D6FF3A' }}>{ruta.km.toFixed(1)} km</span> · {Math.max(1, Math.round(ruta.min))} min
            </motion.div>
          )}
        </AnimatePresence>
        <div style={{ pointerEvents: 'auto' }}><BotonUsuario /></div>
      </div>

      <BottomSheet onPuntos={setPuntos} onFase={setFase} />
    </div>
  );
}
