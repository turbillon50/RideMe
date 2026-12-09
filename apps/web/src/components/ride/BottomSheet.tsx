import { AddressInput } from '@/components/maps/AddressInput';
"use client";
import { useEffect, useState } from "react";
import { geocodificar, type LngLat } from "@/lib/mapbox";
import { useRef } from "react";
import { useAuth } from "@clerk/nextjs";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import { haptic } from "@/lib/haptics";
import { useRouter } from "next/navigation";
import { LocationInputs } from "./LocationInputs";
import { VehicleSelector } from "./VehicleSelector";
import { PriceSelector } from "./PriceSelector";
import { PaymentSelector } from "./PaymentSelector";
import { DriversNearby } from "./DriversNearby";
import { Composer, type CambiosIA } from "./Composer";
import { buscarLugares, fijarLugar, nombreDeAqui } from "@/lib/lugares";
import { useGeolocation } from "@/hooks/useGeolocation";
import { useTripStore } from "@/store/tripStore";
import { useI18n } from "@/lib/i18n";

type VehicleType = "standard" | "comfort" | "xl";
type PaymentMethod = "cash" | "card";

export function BottomSheet({ nearbyDriversCount = 0, onPuntos, abierto = false, onAbierto }: { nearbyDriversCount?: number; onPuntos?: (p: { origen?: LngLat; destino?: LngLat }) => void; abierto?: boolean; onAbierto?: (v: boolean) => void }) {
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
  const yaAbrio = useRef(false);
  const fijados = useRef<Record<string, LngLat>>({}); // lugares elegidos de la lista: no se vuelven a buscar
  const ubicar = (txt: string) => fijados.current[txt] ? Promise.resolve(fijados.current[txt]) : txt.trim().length >= 3 ? geocodificar(txt, center) : Promise.resolve(null);
  useEffect(() => {
    const t = setTimeout(async () => {
      const [o, d] = await Promise.all([ubicar(pickup), ubicar(destination)]);
      const p = { origen: o ?? (d ? center : undefined), destino: d ?? undefined };
      setPuntos(p); onPuntos?.(p);
      if (p.destino && !yaAbrio.current) { yaAbrio.current = true; onAbierto?.(true); }
    }, 650);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pickup, destination]);

  // Si no tiene cuenta: guardamos el viaje que armó, crea su cuenta y regresa a confirmarlo (no pierde nada).
  const { isSignedIn } = useAuth();
  const BORRADOR = 'rideme-borrador';
  // Lo que el pasajero dejó como preferido en su perfil llega ya marcado (sin esconder la elección).
  useEffect(() => {
    if (!isSignedIn) return;
    try { if (sessionStorage.getItem(BORRADOR)) return; } catch {}
    fetch('/api/user/profile').then(r => r.json()).then(d => {
      const u = d?.user; if (!u) return;
      if (u.preferred_vehicle === 'standard' || u.preferred_vehicle === 'comfort' || u.preferred_vehicle === 'xl') setVehicleType(u.preferred_vehicle);
      if (u.preferred_payment === 'cash' || u.preferred_payment === 'card') setPaymentMethod(u.preferred_payment);
    }).catch(() => {});
  }, [isSignedIn]);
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

  // Lo que la IA entendió se refleja en el viaje; el pasajero siempre confirma con su dedo.
  const fijarTexto = async (q: string): Promise<string | null> => {
    try {
      const [l] = await buscarLugares(q, center);
      if (!l) return null;
      const f = await fijarLugar(l);
      if (!f || f.lat == null || f.lng == null) return null;
      fijados.current[f.nombre] = { lat: f.lat, lng: f.lng };
      return f.nombre;
    } catch { return null; }
  };
  const aplicarIA = async (c: CambiosIA) => {
    if (!c) return;
    const tareas: Promise<void>[] = [];
    if (c.origenAqui) tareas.push(nombreDeAqui(center).then((a) => { const n = a?.nombre || 'Mi ubicación'; fijados.current[n] = center; setPickup(n); }));
    else if (c.origen) tareas.push(fijarTexto(c.origen).then((n) => setPickup(n || c.origen)));
    if (c.destino) tareas.push(fijarTexto(c.destino).then((n) => setDestination(n || c.destino)));
    if (c.vehiculo) setVehicleType(c.vehiculo);
    if (c.tarifa) setPrice(c.tarifa);
    if (c.pago) setPaymentMethod(c.pago);
    await Promise.all(tareas);
  };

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
      className="rm-hoja flex-1 px-5"
      style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 132px)' }}
      initial={{ y: 100, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ type: "spring", stiffness: 100, damping: 20 }}
    >
      {/* Asa: se toca o se arrastra para abrir/cerrar las opciones y darle aire al mapa */}
      <motion.button type="button" className="rm-asa" aria-label={abierto ? 'Ver más mapa' : 'Ver opciones del viaje'} aria-expanded={abierto}
        drag="y" dragConstraints={{ top: 0, bottom: 0 }} dragElastic={0.25} dragSnapToOrigin
        onDragEnd={(_, i) => { if (i.offset.y < -30 && !abierto) { onAbierto?.(true); haptic('toque') } else if (i.offset.y > 30 && abierto) { onAbierto?.(false); haptic('toque') } }}
        onClick={() => { onAbierto?.(!abierto); haptic('toque') }}>
        <span className="rm-asa-barra" />
      </motion.button>
      <div className="flex flex-col gap-3">
        <LocationInputs pickup={pickup} destination={destination}
          onPickupChange={setPickup} onDestinationChange={setDestination} onSwap={handleSwap}
          cerca={center} onElegir={(_, s) => { fijados.current[s.nombre] = { lat: s.lat, lng: s.lng }; }} />
        <VehicleSelector selected={vehicleType} onSelect={setVehicleType} />
        <AnimatePresence initial={false}>
        {!abierto && (
          <motion.button key="resumen" type="button" className="rm-ajustar" onClick={() => { onAbierto?.(true); haptic('toque') }}
            initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} transition={{ duration: .22 }}>
            <span>Tu tarifa <b>${price}</b> · {paymentMethod === 'cash' ? 'Efectivo' : 'Tarjeta'}{rideType !== 'standard' ? (rideType === 'airport' ? ' · Aeropuerto' : ' · Compartido') : ''}</span>
            <span className="rm-ajustar-ir">Ajustar
              <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M6 15l6-6 6 6" /></svg>
            </span>
          </motion.button>
        )}
        {abierto && (
        <motion.div key="opciones" className="flex flex-col gap-5" style={{ overflow: 'hidden' }}
          initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}
          transition={{ type: 'spring', stiffness: 260, damping: 30 }}>
        {/* Tipo de viaje */}
        <div>
          <p style={{ fontSize:11.5, color:'var(--text-secondary)', fontWeight:700, textTransform:'uppercase', letterSpacing:'0.08em', marginBottom:8 }}>Tipo de viaje</p>
          <div style={{ display:'flex', gap:8 }}>
            {([['standard','Estándar'],['airport','Aeropuerto'],['shared','Compartido']] as const).map(([t,lbl]) => (
              <button key={t} type="button" onClick={() => { setRideType(t); }} className="rm-seg" data-on={rideType===t ? '1' : '0'}
                aria-pressed={rideType===t} style={{ minHeight:40, fontSize:13 }}>
                {lbl}
              </button>
            ))}
          </div>
          {rideType === 'airport' && <p style={{ fontSize:12, color:'var(--accent-text)', fontWeight:600, marginTop:8 }}>Aeropuerto: mínimo $800 MXN · solo por reservación</p>}
        </div>

        <PriceSelector price={price} onPriceChange={setPrice} />
        <PaymentSelector selected={paymentMethod} onSelect={setPaymentMethod} />
        {/* Solicitar factura */}
        <label style={{ display:'flex', alignItems:'center', gap:8, cursor:'pointer' }}>
          <input type="checkbox" checked={invoiceRequested} onChange={e => setInvoiceRequested(e.target.checked)} />
          <span style={{ fontSize:13, color:'var(--text-secondary)', fontWeight:600 }}>Necesito factura (CFDI)</span>
        </label>
        </motion.div>
        )}
        </AnimatePresence>

        {error && <p style={{ color: '#ef4444', fontSize: 13, textAlign: 'center' }}>{error}</p>}
        <motion.button onClick={handleSearch} data-haptic="exito"
          disabled={isSearching || !pickup || !destination}
          className="rm-cta"
          whileTap={{ scale: 0.98 }}
        >
          {isSearching ? (
            <span className="flex items-center justify-center gap-2">
              <motion.span className="h-5 w-5 rounded-full border-2 border-black/20 border-t-black"
                animate={{ rotate: 360 }} transition={{ duration: 1, repeat: Infinity, ease: "linear" }} />
              {t('searching')}
            </span>
          ) : (!pickup || !destination) ? 'Pon de dónde y a dónde' : t('search_driver')}
        </motion.button>
        {nearbyDriversCount > 0 && <DriversNearby count={nearbyDriversCount} />}
        <p style={{ fontSize: 12, color: 'var(--text-secondary)', textAlign: 'center', margin: 0, lineHeight: 1.5 }}>
          {!isSignedIn && <>Te pedimos crear tu cuenta al confirmar. </>}Al pedir aceptas los <a href="/terminos" target="_blank" style={{ color: 'var(--accent-text)', fontWeight: 700 }}>Términos</a> y el <a href="/privacidad" target="_blank" style={{ color: 'var(--accent-text)', fontWeight: 700 }}>Aviso de privacidad</a>.
        </p>
        <Link href="/driver/onboarding" className="mx-auto text-[14px] font-bold" style={{ color: 'var(--accent-text)' }}>¿Tienes auto? Maneja con nosotros</Link>
      </div>
      <Composer estado={{ pickup, destination, vehicleType, price, paymentMethod }} onCambios={aplicarIA}
        onPedir={handleSearch} puedePedir={!!pickup && !!destination} pidiendo={isSearching} />
    </motion.div>
  );
}

// Hoja inferior con volumen y asa
if (typeof document !== 'undefined' && !document.getElementById('rm-hoja-css')) {
  const st = document.createElement('style'); st.id = 'rm-hoja-css';
  st.textContent = `
.rm-hoja{position:relative;margin-top:-22px;z-index:5;border-radius:28px 28px 0 0;background:var(--surface);
 box-shadow:0 -18px 40px -18px rgba(0,0,0,.55),inset 0 1px 0 rgba(255,255,255,.07);border-top:1px solid var(--border-hover)}
.rm-asa{display:flex;justify-content:center;align-items:center;width:100%;height:34px;margin-bottom:6px;border:0;background:transparent;cursor:grab;touch-action:none;-webkit-tap-highlight-color:transparent}
.rm-asa:active{cursor:grabbing}
.rm-asa-barra{width:46px;height:5px;border-radius:99px;background:var(--text-muted);transition:width .15s,background .15s}
.rm-asa:hover .rm-asa-barra,.rm-asa:active .rm-asa-barra{width:62px;background:#C6F432}
.rm-ajustar{display:flex;align-items:center;justify-content:space-between;gap:10px;width:100%;padding:2px 4px;border:0;background:transparent;cursor:pointer;
 color:var(--text-secondary);font-size:13.5px;font-weight:600;overflow:hidden}
.rm-ajustar b{color:var(--text-primary);font-weight:800}
.rm-ajustar-ir{display:flex;align-items:center;gap:4px;color:var(--accent-text);font-weight:800;flex-shrink:0;padding:6px 10px;border-radius:999px;background:rgba(198,244,50,.1);border:1px solid rgba(198,244,50,.3)}
`;
  document.head.appendChild(st);
}
