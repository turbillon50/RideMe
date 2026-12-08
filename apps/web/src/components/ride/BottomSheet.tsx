import { AddressInput } from '@/components/maps/AddressInput';
"use client";
import { useEffect, useState } from "react";
import { geocodificar, type LngLat } from "@/lib/mapbox";
import { useRef } from "react";
import { useAuth } from "@clerk/nextjs";
import Link from "next/link";
import { motion } from "framer-motion";
import { useRouter } from "next/navigation";
import { LocationInputs } from "./LocationInputs";
import { VehicleSelector } from "./VehicleSelector";
import { PriceSelector } from "./PriceSelector";
import { PaymentSelector } from "./PaymentSelector";
import { DriversNearby } from "./DriversNearby";
import { useGeolocation } from "@/hooks/useGeolocation";
import { useTripStore } from "@/store/tripStore";
import { useI18n } from "@/lib/i18n";

type VehicleType = "standard" | "comfort" | "xl";
type PaymentMethod = "cash" | "card";

export function BottomSheet({ nearbyDriversCount = 0, onPuntos }: { nearbyDriversCount?: number; onPuntos?: (p: { origen?: LngLat; destino?: LngLat }) => void }) {
  const router = useRouter();
  const { location } = useGeolocation({ watch: true });
  const { t } = useI18n();
  const center = location
    ? { lat: location.latitude, lng: location.longitude }
    : { lat: 20.9674, lng: -89.5926 };

  const [pickup, setPickup] = useState("");
  const [destination, setDestination] = useState("");
  const [vehicleType, setVehicleType] = useState<VehicleType>("standard");
  const [rideType, setRideType] = useState<"standard"|"airport"|"shared">("standard");
  const [invoiceRequested, setInvoiceRequested] = useState(false);
  const [price, setPrice] = useState(95);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cash");
  const [isSearching, setIsSearching] = useState(false);
  const [error, setError] = useState("");

  // Ubica en el mapa lo que escribe el pasajero (Mérida como referencia) y traza la ruta.
  const [puntos, setPuntos] = useState<{ origen?: LngLat; destino?: LngLat }>({});
  const fijados = useRef<Record<string, LngLat>>({}); // lugares elegidos de la lista: no se vuelven a buscar
  const ubicar = (txt: string) => fijados.current[txt] ? Promise.resolve(fijados.current[txt]) : txt.trim().length >= 3 ? geocodificar(txt, center) : Promise.resolve(null);
  useEffect(() => {
    const t = setTimeout(async () => {
      const [o, d] = await Promise.all([ubicar(pickup), ubicar(destination)]);
      const p = { origen: o ?? (d ? center : undefined), destino: d ?? undefined };
      setPuntos(p); onPuntos?.(p);
    }, 650);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pickup, destination]);

  // Si no tiene cuenta: guardamos el viaje que armó, crea su cuenta y regresa a confirmarlo (no pierde nada).
  const { isSignedIn } = useAuth();
  const BORRADOR = 'rideme-borrador';
  useEffect(() => {
    try {
      const b = JSON.parse(sessionStorage.getItem(BORRADOR) || 'null');
      if (!b) return;
      sessionStorage.removeItem(BORRADOR);
      if (b.puntos?.origen) fijados.current[b.pickup] = b.puntos.origen;
      if (b.puntos?.destino) fijados.current[b.destination] = b.puntos.destino;
      setPickup(b.pickup || ''); setDestination(b.destination || ''); if (b.price) setPrice(b.price);
      if (b.vehicleType) setVehicleType(b.vehicleType); if (b.paymentMethod) setPaymentMethod(b.paymentMethod);
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSwap = () => { const tmp = pickup; setPickup(destination); setDestination(tmp); };

  const handleSearch = async () => {
    if (!pickup || !destination) return;
    if (!isSignedIn) {
      try { sessionStorage.setItem(BORRADOR, JSON.stringify({ pickup, destination, puntos, price, vehicleType, paymentMethod })); } catch {}
      router.push('/sign-up?redirect_url=' + encodeURIComponent('/bienvenida'));
      return;
    }
    setIsSearching(true);
    setError("");
    try {
      const res = await fetch("/api/rides", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          originAddress: pickup,
          originLatitude: puntos.origen?.lat ?? center.lat,
          originLongitude: puntos.origen?.lng ?? center.lng,
          destinationAddress: destination,
          destinationLatitude: puntos.destino?.lat ?? center.lat + 0.012,
          destinationLongitude: puntos.destino?.lng ?? center.lng + 0.008,
          proposedPrice: price,
          paymentMethod,
          vehicleType,
        rideType,
        invoiceRequested,
          isScheduled: false,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Error al crear viaje");
      const ride = data.data?.ride;
      if (ride) {
        useTripStore.getState().setActiveRide(ride);
        router.push("/app/offers");
      }
    } catch (err: any) {
      setError(err.message || "Error al buscar chofer");
    } finally {
      setIsSearching(false);
    }
  };

  return (
    <motion.div
      className="flex-1 rounded-t-3xl bg-card px-5 pb-28 pt-6"
      initial={{ y: 100, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ type: "spring", stiffness: 100, damping: 20 }}
    >
      <div className="mb-6 flex justify-center">
        <div className="h-1 w-12 rounded-full bg-muted" />
      </div>
      <div className="flex flex-col gap-5">
        <LocationInputs pickup={pickup} destination={destination}
          onPickupChange={setPickup} onDestinationChange={setDestination} onSwap={handleSwap}
          cerca={center} onElegir={(_, s) => { fijados.current[s.nombre] = { lat: s.lat, lng: s.lng }; }} />
        {/* Tipo de viaje */}
        <div>
          <p style={{ fontSize:11, color:'#9DA898', fontWeight:600, textTransform:'uppercase', letterSpacing:'0.08em', marginBottom:8 }}>Tipo de viaje</p>
          <div style={{ display:'flex', gap:6 }}>
            {([['standard','Estándar'],['airport','Aeropuerto '],['shared','Compartido ']] as const).map(([t,lbl]) => (
              <button key={t} onClick={() => { setRideType(t);  }}
                style={{ flex:1, padding:'7px 0', borderRadius:8, border:`1.5px solid ${rideType===t ? '#C6F432' : 'rgba(198,244,50,0.2)'}`, background: rideType===t ? 'rgba(198,244,50,0.15)' : 'transparent', color: rideType===t ? '#C6F432' : '#9DA898', fontSize:11, fontWeight:700, cursor:'pointer', transition:'all 0.2s' }}>
                {lbl}
              </button>
            ))}
          </div>
          {rideType === 'airport' && <p style={{ fontSize:11, color:'#E4F53A', marginTop:6 }}>Aeropuerto: mínimo $800 MXN · solo por reservación</p>}
        </div>

        <VehicleSelector selected={vehicleType} onSelect={setVehicleType} />
        <PriceSelector price={price} onPriceChange={setPrice} />
        <PaymentSelector selected={paymentMethod} onSelect={setPaymentMethod} />
        {/* Solicitar factura */}
        <label style={{ display:'flex', alignItems:'center', gap:8, cursor:'pointer' }}>
          <input type="checkbox" checked={invoiceRequested} onChange={e => setInvoiceRequested(e.target.checked)} />
          <span style={{ fontSize:12, color:'#9DA898' }}>Necesito factura (CFDI)</span>
        </label>

        {error && <p style={{ color: '#ef4444', fontSize: 13, textAlign: 'center' }}>{error}</p>}
        <motion.button onClick={handleSearch} data-haptic="exito"
          disabled={isSearching || !pickup || !destination}
          className="w-full rounded-xl py-4 text-base font-semibold text-white disabled:opacity-50"
          style={{ background: 'linear-gradient(135deg, #C6F432, #E4F53A)' }}
          whileTap={{ scale: 0.98 }}
        >
          {isSearching ? (
            <span className="flex items-center justify-center gap-2">
              <motion.span className="h-5 w-5 rounded-full border-2 border-white/30 border-t-white"
                animate={{ rotate: 360 }} transition={{ duration: 1, repeat: Infinity, ease: "linear" }} />
              {t('searching')}
            </span>
          ) : t('search_driver')}
        </motion.button>
        {nearbyDriversCount > 0 && <DriversNearby count={nearbyDriversCount} />}
        <p style={{ fontSize: 11, color: '#9DA898', textAlign: 'center', margin: 0, lineHeight: 1.5 }}>
          {!isSignedIn && <>Te pedimos crear tu cuenta al confirmar. </>}Al pedir aceptas los <a href="/terminos" target="_blank" style={{ color: '#C6F432' }}>Términos</a> y el <a href="/privacidad" target="_blank" style={{ color: '#C6F432' }}>Aviso de privacidad</a>.
        </p>
        <Link href="/driver/onboarding" className="mx-auto text-[13px] font-semibold text-[#C6F432]">¿Tienes auto? Maneja con nosotros</Link>
      </div>
    </motion.div>
  );
}
