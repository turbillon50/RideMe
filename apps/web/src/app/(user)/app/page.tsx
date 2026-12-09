'use client';

import { Logo } from '@/components/Logo';
import { MenuApp, BotonUsuario } from '@/components/layout/MenuApp';
import { useAuth } from '@clerk/nextjs';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { MapView } from '@/components/maps/MapView';
import { BottomSheet } from '@/components/ride/BottomSheet';
import { BottomNav } from '@/components/layout/BottomNav';
import { useGeolocation } from '@/hooks/useGeolocation';
import { useAuthStore } from '@/store/authStore';
import { useTripStore } from '@/store/tripStore';

export default function PassengerMapPage() {
  const router = useRouter();
  const { user } = useAuthStore();
  const { activeRide } = useTripStore();
  const { location, requestPermission } = useGeolocation({ watch: true, enableHighAccuracy: true });

  const [nearbyDrivers, setNearbyDrivers] = useState<Array<{ id: string; latitude: number; longitude: number }>>([]);
  const [mounted, setMounted] = useState(false);
  const [puntos, setPuntos] = useState<{ origen?: { lat: number; lng: number }; destino?: { lat: number; lng: number } }>({});
  const [ruta, setRuta] = useState<{ km: number; min: number } | null>(null);
  const [hojaAbierta, setHojaAbierta] = useState(false);
  useEffect(() => { setMounted(true); }, []);
  // Cuenta nueva sin sus datos (entró por "Entrar" y se registró ahí): primero la bienvenida corta.
  const { isSignedIn } = useAuth();
  useEffect(() => {
    if (!isSignedIn) return;
    fetch('/api/user/profile').then(r => r.json()).then(d => {
      const u = d?.user;
      if (u && !u.onboarding_completado_at && u.role === 'passenger' && !Number(u.total_rides)) router.replace('/bienvenida');
    }).catch(() => {});
  }, [isSignedIn, router]);

  const center = location
    ? { lat: location.latitude, lng: location.longitude }
    : { lat: 20.9674, lng: -89.5926 };

  useEffect(() => {
    if (activeRide?.status === 'accepted' || activeRide?.status === 'driver_en_route') {
      router.push('/app/trip');
    }
    if (activeRide?.status === 'searching' || activeRide?.status === 'negotiating') {
      router.push('/app/offers');
    }
  }, [activeRide?.status]);

  useEffect(() => {
    if (!location) return;
    fetch(`/api/drivers/nearby?lat=${location.latitude}&lng=${location.longitude}&radius=8000`)
      .then((r) => r.json())
      .then((d) => setNearbyDrivers(d.data ?? []))
      .catch(() => {});
  }, [location?.latitude, location?.longitude]);

  if (!mounted) return <div className='flex min-h-screen items-center justify-center bg-background' />;

  return (
    <div className="mx-auto flex min-h-screen max-w-[430px] flex-col overflow-x-hidden bg-background md:max-w-none md:pl-20">
      {/* Map area */}
      <div className="relative w-full" style={{ height: hojaAbierta ? '30vh' : 'max(260px, calc(100dvh - 470px))', transition: 'height .38s cubic-bezier(.2,.8,.2,1)' }}>
        <MapView
          center={center}
          userLocation={location ? { lat: location.latitude, lng: location.longitude } : undefined}
          drivers={nearbyDrivers}
          origin={puntos.destino ? puntos.origen : undefined}
          destination={puntos.destino}
          onRuta={setRuta}
          className="w-full h-full"
        />
        {ruta && (
          <div className="absolute left-1/2 top-[76px] z-10 -translate-x-1/2 rounded-full bg-[#0B1100] px-4 py-2 text-[13px] font-semibold text-white shadow-lg">
            <span className="text-[#C6F432]">{ruta.km.toFixed(1)} km</span> · {Math.max(1, Math.round(ruta.min))} min
          </div>
        )}

        {/* Top bar: menú en una esquina, usuario en la otra */}
        <div className="absolute top-0 left-0 right-0 z-20 px-4" style={{ paddingTop: 'calc(14px + env(safe-area-inset-top))' }}>
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <MenuApp />
              <div className="flex items-center surface-glass backdrop-blur-xl rounded-2xl px-3 py-1.5 border border-[var(--border)]">
                <Logo size={24} />
              </div>
            </div>
            <BotonUsuario />
          </div>
        </div>

        {/* Bottom gradient overlay */}
        <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-background to-transparent" />
      </div>

      {/* Bottom sheet — always visible */}
      <BottomSheet nearbyDriversCount={nearbyDrivers.length} onPuntos={setPuntos} abierto={hojaAbierta} onAbierto={setHojaAbierta} />

      <BottomNav role="passenger" />
    </div>
  );
}
