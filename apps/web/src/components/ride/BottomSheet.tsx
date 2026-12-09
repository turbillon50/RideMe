"use client";
// Panel de pedir viaje con jerarquía clara (Luis 8-dic-2026):
// 1) Sin destino: solo la pregunta y el composer (escribir o hablar). Nada más compite.
// 2) Con destino: ruta → auto → tarifa y pago → un solo botón Pedir. El composer queda abajo, secundario.
import { useEffect, useRef, useState } from "react";
import { useAuth, useUser } from "@clerk/nextjs";
import { motion, AnimatePresence, useDragControls } from "framer-motion";
import { haptic } from "@/lib/haptics";
import { useRouter } from "next/navigation";
import { geocodificar, type LngLat } from "@/lib/mapbox";
import { LocationInputs } from "./LocationInputs";
import { VehicleSelector } from "./VehicleSelector";
import { Composer, type CambiosIA } from "./Composer";
import { buscarLugares, fijarLugar, nombreDeAqui } from "@/lib/lugares";
import { useGeolocation } from "@/hooks/useGeolocation";
import { useTripStore } from "@/store/tripStore";

type VehicleType = "standard" | "comfort" | "xl";
type PaymentMethod = "cash" | "card";
type Estado = "listo" | "mandando" | "hecho";

export function BottomSheet({ onPuntos, onFase }: {
  nearbyDriversCount?: number;
  onPuntos?: (p: { origen?: LngLat; destino?: LngLat }) => void;
  onFase?: (f: "inicio" | "armar") => void;
  abierto?: boolean; onAbierto?: (v: boolean) => void;
}) {
  const router = useRouter();
  const { location } = useGeolocation({ watch: true });
  const center = location ? { lat: location.latitude, lng: location.longitude } : { lat: 20.9674, lng: -89.5926 };
  const { isSignedIn } = useAuth();
  const { user } = useUser();

  const [pickup, setPickup] = useState("");
  const [destination, setDestination] = useState("");
  const [vehicleType, setVehicleType] = useState<VehicleType>("standard");
  const [rideType, setRideType] = useState<"standard" | "airport" | "shared">("standard");
  const [invoiceRequested, setInvoiceRequested] = useState(false);
  const [price, setPrice] = useState(95);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cash");
  const [estado, setEstado] = useState<Estado>("listo");
  const [error, setError] = useState("");
  const [manual, setManual] = useState(false);
  const [pendiente, setPendiente] = useState<{ id: string; status: string } | null>(null);
  const arrastre = useDragControls();
  const [mas, setMas] = useState(false);

  const fase: "inicio" | "armar" = destination || manual ? "armar" : "inicio";
  useEffect(() => { onFase?.(fase); }, [fase, onFase]);

  // Ubica en el mapa lo escrito y traza la ruta.
  const [puntos, setPuntos] = useState<{ origen?: LngLat; destino?: LngLat }>({});
  const fijados = useRef<Record<string, LngLat>>({});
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

  // Preferencias del perfil y viaje guardado antes de crear cuenta.
  const BORRADOR = "rideme-borrador";
  useEffect(() => {
    if (!isSignedIn) return;
    try { if (sessionStorage.getItem(BORRADOR)) return; } catch {}
    fetch("/api/user/profile").then(r => r.json()).then(d => {
      const u = d?.user; if (!u) return;
      if (["standard", "comfort", "xl"].includes(u.preferred_vehicle)) setVehicleType(u.preferred_vehicle);
      if (u.preferred_payment === "cash" || u.preferred_payment === "card") setPaymentMethod(u.preferred_payment);
    }).catch(() => {});
  }, [isSignedIn]);
  useEffect(() => {
    try {
      const b = JSON.parse(sessionStorage.getItem(BORRADOR) || "null");
      if (!b) return;
      sessionStorage.removeItem(BORRADOR);
      if (b.puntos?.origen) fijados.current[b.pickup] = b.puntos.origen;
      if (b.puntos?.destino) fijados.current[b.destination] = b.puntos.destino;
      setPickup(b.pickup || ""); setDestination(b.destination || ""); if (b.price) setPrice(b.price);
      if (b.vehicleType) setVehicleType(b.vehicleType); if (b.paymentMethod) setPaymentMethod(b.paymentMethod);
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Lo que entiende la IA se refleja en el viaje; la persona confirma con su dedo.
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
  const aqui = async () => { const a = await nombreDeAqui(center); const n = a?.nombre || "Mi ubicación"; fijados.current[n] = center; return n; };
  // Un lugar tocado en el mapa ("Llévame aquí") se vuelve el destino, ya fijado en el mapa.
  useEffect(() => {
    const f = async (e: Event) => {
      const d = (e as CustomEvent).detail as { nombre: string; lat: number; lng: number };
      if (!d?.nombre) return;
      fijados.current[d.nombre] = { lat: d.lat, lng: d.lng };
      setDestination(d.nombre);
      if (!pickup) setPickup(await aqui());
    };
    window.addEventListener('rm-destino', f);
    return () => window.removeEventListener('rm-destino', f);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pickup, center.lat, center.lng]);
  // Punto fijado moviendo el mapa.
  useEffect(() => {
    const f = (e: Event) => {
      const d = (e as CustomEvent).detail; if (!d) return;
      fijados.current[d.nombre] = { lat: d.lat, lng: d.lng };
      if (d.campo === 'destino') setDestination(d.nombre); else setPickup(d.nombre);
      setManual(true);
    };
    window.addEventListener('rm-fijado', f);
    return () => window.removeEventListener('rm-fijado', f);
  }, []);
  const aplicarIA = async (c: CambiosIA) => {
    if (!c) return;
    const tareas: Promise<void>[] = [];
    if (c.origenAqui) tareas.push(aqui().then(setPickup));
    else if (c.origen) tareas.push(fijarTexto(c.origen).then((n) => setPickup(n || c.origen)));
    if (c.destino) tareas.push(fijarTexto(c.destino).then((n) => setDestination(n || c.destino)));
    if (c.vehiculo) setVehicleType(c.vehiculo);
    if (c.tarifa) setPrice(c.tarifa);
    if (c.pago) setPaymentMethod(c.pago);
    await Promise.all(tareas);
    if (!c.origenAqui && !c.origen && !pickup && c.destino) setPickup(await aqui());
  };

  const abrirManual = async () => {
    haptic("toque"); setManual(true);
    if (!pickup) setPickup(await aqui());
  };
  const empezarDeNuevo = () => {
    haptic("toque"); setManual(false); setDestination(""); setPickup(""); setError(""); setMas(false);
    setPuntos({}); onPuntos?.({});
  };

  // Viaje que quedó abierto: se puede ver o soltar para pedir el nuevo.
  const verPendiente = async () => {
    if (!pendiente) return;
    haptic("toque");
    try {
      const r = await fetch(`/api/rides/${pendiente.id}`); const d = await r.json();
      if (d.data) useTripStore.getState().setActiveRide(d.data);
    } catch {}
    router.push(["searching", "negotiating"].includes(pendiente.status) ? "/app/offers" : "/app/trip");
  };
  const soltarPendiente = async () => {
    if (!pendiente) return;
    haptic("toque");
    const r = await fetch(`/api/rides/${pendiente.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "cancel", cancelReason: "El pasajero pidió otro viaje" }) }).catch(() => null);
    if (!r || !r.ok) { setError("No pudimos cancelar ese viaje. Ábrelo y cancélalo desde ahí."); return; }
    useTripStore.getState().setActiveRide(null as any);
    setPendiente(null); setError(""); haptic("exito");
  };

  const listoParaPedir = !!pickup && !!destination;
  const pedir = async () => {
    if (!listoParaPedir || estado !== "listo") return;
    if (!isSignedIn) {
      try { sessionStorage.setItem(BORRADOR, JSON.stringify({ pickup, destination, puntos, price, vehicleType, paymentMethod })); } catch {}
      router.push("/sign-up?redirect_url=" + encodeURIComponent("/bienvenida"));
      return;
    }
    setEstado("mandando"); setError(""); haptic("toque");
    try {
      const res = await fetch("/api/rides", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          originAddress: pickup,
          originLatitude: puntos.origen?.lat ?? center.lat, originLongitude: puntos.origen?.lng ?? center.lng,
          destinationAddress: destination,
          destinationLatitude: puntos.destino?.lat ?? center.lat + 0.012, destinationLongitude: puntos.destino?.lng ?? center.lng + 0.008,
          proposedPrice: price, paymentMethod, vehicleType, rideType, invoiceRequested, isScheduled: false,
        }),
      });
      const data = await res.json();
      if (res.status === 409 && data.data?.ride_id) {
        setPendiente({ id: data.data.ride_id, status: data.data.status || "searching" }); setEstado("listo"); haptic("aviso"); return;
      }
      if (!res.ok) throw new Error(data.error || "No se pudo mandar tu viaje");
      const ride = data.data?.ride;
      setEstado("hecho"); haptic("exito");
      setTimeout(() => {
        if (ride) { useTripStore.getState().setActiveRide(ride); router.push("/app/offers"); }
      }, 950);
    } catch (err: any) {
      setEstado("listo"); haptic("error");
      setError(err.message || "No se pudo mandar tu viaje. Intenta otra vez.");
    }
  };

  const nombre = user?.firstName || "";
  const arriba = (
    <AnimatePresence mode="wait" initial={false}>
      {fase === "inicio" ? (
        <motion.div key="inicio" className="rm-p-hero"
          initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 10 }}
          transition={{ duration: .32, ease: [.16, 1, .3, 1] }}>
          <p className="rm-p-hola">{nombre ? `Hola, ${nombre}` : "Hola"}</p>
          <h1 className="rm-p-titulo">¿A dónde vamos?</h1>
          <p className="rm-p-sub">Escríbele o háblale a Seeker. Tú pones la tarifa.</p>
        </motion.div>
      ) : (
        <motion.div key="armar" className="rm-p-hoja"
          initial={{ opacity: 0, y: 90, scale: .97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 70, scale: .98 }}
          transition={{ type: "spring", stiffness: 190, damping: 26, mass: .9 }}
          drag="y" dragListener={false} dragControls={arrastre} dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0, bottom: .6 }}
          onDragEnd={(_, i) => { if (i.offset.y > 90 || i.velocity.y > 600) empezarDeNuevo(); }}>
          <div className="rm-p-agarre" onPointerDown={(e) => arrastre.start(e)} aria-hidden><i /></div>
          <div className="rm-p-cab" onPointerDown={(e) => { if (!(e.target as HTMLElement).closest('button')) arrastre.start(e); }}>
            <span className="rm-p-paso">Tu viaje</span>
            <button type="button" className="rm-p-cerrar" onClick={empezarDeNuevo} aria-label="Cerrar">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11" /></svg>
            </button>
          </div>

          <LocationInputs pickup={pickup} destination={destination}
            onPickupChange={setPickup} onDestinationChange={setDestination}
            onSwap={() => { const t = pickup; setPickup(destination); setDestination(t); }}
            cerca={center} onElegir={(_, s) => { fijados.current[s.nombre] = { lat: s.lat, lng: s.lng }; }} />

          <VehicleSelector selected={vehicleType} onSelect={setVehicleType} />

          <div className="rm-p-fila">
            <div className="rm-p-tarifa" aria-label="Tu tarifa">
              <button type="button" className="rm-p-paso-btn" onClick={() => { setPrice((p) => Math.max(20, p - 5)); haptic("toque"); }} aria-label="Bajar $5">
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M6 12h12" /></svg>
              </button>
              <div className="rm-p-monto">
                <small>Tu tarifa</small>
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.b key={price} initial={{ y: 8, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -8, opacity: 0 }} transition={{ duration: .16 }}>${price}</motion.b>
                </AnimatePresence>
              </div>
              <button type="button" className="rm-p-paso-btn rm-p-paso-btn--on" onClick={() => { setPrice((p) => Math.min(5000, p + 5)); haptic("toque"); }} aria-label="Subir $5">
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M12 6v12M6 12h12" /></svg>
              </button>
            </div>
            <div className="rm-p-pago" role="radiogroup" aria-label="Forma de pago">
              {(["cash", "card"] as const).map((m) => (
                <button key={m} type="button" role="radio" aria-checked={paymentMethod === m} data-on={paymentMethod === m ? "1" : "0"}
                  onClick={() => { setPaymentMethod(m); haptic("toque"); }}>{m === "cash" ? "Efectivo" : "Tarjeta"}</button>
              ))}
            </div>
          </div>

          <button type="button" className="rm-p-mas" onClick={() => { setMas((v) => !v); haptic("toque"); }} aria-expanded={mas}>
            {mas ? "Menos opciones" : "Aeropuerto, compartido o factura"}
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" style={{ transform: mas ? "rotate(180deg)" : undefined, transition: "transform .2s" }}><path d="M6 9l6 6 6-6" /></svg>
          </button>
          <AnimatePresence initial={false}>
            {mas && (
              <motion.div key="mas" style={{ overflow: "hidden" }} initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }}>
                <div className="rm-p-tipos" role="radiogroup" aria-label="Tipo de viaje">
                  {([["standard", "Normal"], ["airport", "Aeropuerto"], ["shared", "Compartido"]] as const).map(([t, l]) => (
                    <button key={t} type="button" className="rm-seg" data-on={rideType === t ? "1" : "0"} role="radio" aria-checked={rideType === t}
                      onClick={() => { setRideType(t); haptic("toque"); }} style={{ minHeight: 40, fontSize: 13 }}>{l}</button>
                  ))}
                </div>
                {rideType === "airport" && <p className="rm-p-nota">Aeropuerto: mínimo $800 MXN, solo por reservación.</p>}
                <label className="rm-p-factura">
                  <input type="checkbox" checked={invoiceRequested} onChange={(e) => setInvoiceRequested(e.target.checked)} />
                  <span>Necesito factura (CFDI)</span>
                </label>
              </motion.div>
            )}
          </AnimatePresence>

          {error && <p className="rm-p-error" role="alert">{error}</p>}
          {pendiente && (
            <div className="rm-p-pend" role="alert">
              <p><b>Tienes un viaje abierto.</b> {["searching", "negotiating"].includes(pendiente.status) ? "Sigue buscando chofer." : "Ya tiene chofer asignado."}</p>
              <div>
                <button type="button" onClick={verPendiente}>Ver ese viaje</button>
                {["searching", "negotiating"].includes(pendiente.status) && <button type="button" className="is-on" onClick={soltarPendiente}>Cancelarlo y pedir este</button>}
              </div>
            </div>
          )}

          <button type="button" className="rm-p-pedir" data-estado={estado} onClick={pedir} disabled={!listoParaPedir || estado !== "listo"}>
            {estado === "mandando" ? <><span className="rm-p-giro" aria-hidden /> Mandando a choferes…</>
              : estado === "hecho" ? <><svg className="rm-p-check" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 12.5l4.5 4.5L19 7.5" /></svg> Listo</>
              : !destination ? "Elige a dónde vas"
              : <>Pedir <span className="rm-p-pedir-sep">·</span> ${price}</>}
          </button>
          {listoParaPedir && estado === "listo" && (
            <a className="rm-p-uber" target="_blank" rel="noopener noreferrer"
              href={ligaUber(puntos.origen ?? center, puntos.destino, pickup, destination)}
              onClick={() => haptic("toque")}>
              ¿De viaje o sin choferes cerca? <b>Pídelo en Uber</b>
            </a>
          )}
          <p className="rm-p-legal">{!isSignedIn && "Creas tu cuenta al pedir. "}Al pedir aceptas los <a href="/terminos" target="_blank">Términos</a> y el <a href="/privacidad" target="_blank">Aviso de privacidad</a>.</p>
        </motion.div>
      )}
    </AnimatePresence>
  );

  return (
    <>
      <Composer arriba={arriba} compacto={fase === "armar"}
        estado={{ pickup, destination, vehicleType, price, paymentMethod, lat: center.lat, lng: center.lng }} onCambios={aplicarIA}
        onPedir={pedir} puedePedir={listoParaPedir} pidiendo={estado !== "listo"}
        onDireccion={fase === "inicio" ? abrirManual : undefined} />
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
    </>
  );
}


// Respaldo de movilidad (Luis, 9-dic-2026): RideMe es tu asistente local primero; si estás de viaje o no hay choferes
// cerca, te deja pedir en Uber con tu origen y destino ya puestos. Liga universal pública de Uber (no requiere API ni
// aprobación): abre la app de Uber si está instalada o m.uber.com si no.
function ligaUber(origen: { lat: number; lng: number }, destino: { lat: number; lng: number } | undefined, nomOrigen: string, nomDestino: string) {
  const q = new URLSearchParams({ action: "setPickup" });
  q.set("pickup[latitude]", String(origen.lat)); q.set("pickup[longitude]", String(origen.lng));
  if (nomOrigen) q.set("pickup[nickname]", nomOrigen.slice(0, 60));
  if (destino) {
    q.set("dropoff[latitude]", String(destino.lat)); q.set("dropoff[longitude]", String(destino.lng));
    if (nomDestino) q.set("dropoff[nickname]", nomDestino.slice(0, 60));
  }
  return "https://m.uber.com/ul/?" + q.toString();
}

const CSS = `
.rm-p-hero{position:relative;padding:0 6px 14px}
.rm-p-hero>*{text-shadow:0 2px 14px rgba(0,0,0,.6)}
.rm-p-hola{margin:0 0 4px;color:#D6FF3A;font-weight:800;font-size:13px;letter-spacing:.08em;text-transform:uppercase}
.rm-p-titulo{margin:0;color:#FFFFFF;font-family:var(--font-display);font-weight:800;font-size:34px;line-height:1.02;letter-spacing:-.03em}
.rm-p-sub{margin:8px 0 0;color:#C4CEBC;font-size:14.5px;font-weight:500}
.rm-p-manual{display:block;margin:0 auto 10px;background:none;border:0;color:#FFFFFF;font-weight:700;font-size:14px;text-decoration:underline;text-decoration-color:rgba(198,244,50,.6);text-underline-offset:4px;cursor:pointer;padding:6px 10px}
.rm-p-hoja{zoom:.8;display:flex;flex-direction:column;gap:12px;margin-bottom:10px;padding:14px 14px 12px;border-radius:26px;overflow-y:auto;overscroll-behavior:contain;
 background:linear-gradient(180deg,#0E0E0E,#050505);border:1px solid rgba(198,244,50,.28);
 box-shadow:0 30px 60px -24px rgba(0,0,0,.95),inset 0 1px 0 rgba(255,255,255,.08)}
.rm-comp:has(.rm-hilo) .rm-p-hoja{max-height:calc(100dvh - 420px - env(safe-area-inset-top))}
.rm-p-hoja{max-height:calc(100dvh - 190px - env(safe-area-inset-top) - env(safe-area-inset-bottom))}
.rm-p-cab{display:flex;align-items:center;justify-content:space-between;touch-action:none}
.rm-p-agarre{display:grid;place-items:center;height:10px;margin:-6px 0 -4px;touch-action:none;cursor:grab}
.rm-p-agarre i{width:38px;height:4px;border-radius:4px;background:rgba(255,255,255,.22)}
.rm-p-cerrar{width:34px;height:34px;border-radius:50%;border:0;display:grid;place-items:center;cursor:pointer;color:#fff;
 background:rgba(255,255,255,.08);box-shadow:inset 0 1px 0 rgba(255,255,255,.16),inset 0 0 0 1px rgba(255,255,255,.08)}
.rm-p-cerrar:active{transform:scale(.9)}
.rm-p-paso{color:#FFFFFF;font-family:var(--font-display);font-weight:800;font-size:18px;letter-spacing:-.01em}
.rm-p-limpiar{background:none;border:0;color:#C4CEBC;font-size:13px;font-weight:700;cursor:pointer;padding:6px 2px}
.rm-p-fila{display:flex;gap:10px;align-items:stretch}
.rm-p-tarifa{flex:1.15;display:flex;align-items:center;justify-content:space-between;gap:6px;padding:6px;border-radius:18px;
 background:#000;border:1px solid rgba(255,255,255,.1);box-shadow:inset 0 3px 8px rgba(0,0,0,.9),inset 0 -1px 0 rgba(255,255,255,.06)}
.rm-p-monto{display:flex;flex-direction:column;align-items:center;line-height:1}
.rm-p-monto small{color:#C4CEBC;font-size:10.5px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;margin-bottom:3px}
.rm-p-monto b{color:#FFFFFF;font-family:var(--font-display);font-weight:800;font-size:26px;letter-spacing:-.03em;display:inline-block}
.rm-p-paso-btn{width:40px;height:40px;border-radius:50%;border:0;display:grid;place-items:center;cursor:pointer;color:#E4FF4A;
 background:radial-gradient(circle at 35% 24%,#5a5a5a 0%,#1c1c1c 40%,#000 85%);
 box-shadow:0 0 0 1px rgba(255,255,255,.1),0 6px 12px -6px rgba(0,0,0,.9),inset 0 -3px 6px rgba(0,0,0,.7),inset 0 1px 1px rgba(255,255,255,.3)}
.rm-p-paso-btn--on{color:#000;background:radial-gradient(circle at 34% 26%,#FFFFF0 0%,#F4FF8A 16%,#D6F53A 52%,#9DB80C 100%);
 box-shadow:0 0 0 1px rgba(0,0,0,.5),0 6px 14px -6px rgba(198,244,50,.7),inset 0 -3px 6px rgba(60,90,0,.45),inset 0 2px 2px rgba(255,255,255,.6)}
.rm-p-pago{flex:1;display:flex;flex-direction:column;gap:4px;padding:4px;border-radius:18px;background:#000;border:1px solid rgba(255,255,255,.1);box-shadow:inset 0 3px 8px rgba(0,0,0,.9)}
.rm-p-pago button{flex:1;border:0;border-radius:14px;cursor:pointer;font-weight:800;font-size:13.5px;color:#C4CEBC;background:transparent;min-height:34px}
.rm-p-pago button[data-on="1"]{color:#000;background:linear-gradient(180deg,#F6FF8A 0%,#D6F53A 48%,#B5D514 100%);
 box-shadow:0 4px 10px -4px rgba(198,244,50,.7),inset 0 1px 0 rgba(255,255,255,.7),inset 0 -2px 0 rgba(60,90,0,.35)}
.rm-p-mas{display:flex;align-items:center;justify-content:center;gap:6px;background:none;border:0;color:#C4CEBC;font-size:13px;font-weight:700;cursor:pointer;padding:2px}
.rm-p-tipos{display:flex;gap:8px;margin-top:4px}
.rm-p-nota{margin:8px 0 0;color:#D6FF3A;font-size:12.5px;font-weight:600}
.rm-p-factura{display:flex;align-items:center;gap:8px;margin-top:10px;color:#FFFFFF;font-size:13.5px;font-weight:600;cursor:pointer}
.rm-p-factura input{width:18px;height:18px;accent-color:#C6F432}
.rm-p-pend{border-radius:18px;padding:12px;background:#171B12;border:1px solid rgba(198,244,50,.35);display:flex;flex-direction:column;gap:10px}
.rm-p-pend p{margin:0;color:#E8ECE2;font-size:14px;line-height:1.35}.rm-p-pend b{color:#FFFFFF}
.rm-p-pend div{display:flex;gap:8px}
.rm-p-pend button{flex:1;min-height:42px;border-radius:13px;border:1px solid rgba(198,244,50,.35);background:#0E100C;color:#FFFFFF;font-weight:700;font-size:13.5px;cursor:pointer}
.rm-p-pend button.is-on{background:#C6F432;color:#0B1100;border-color:transparent}
.rm-p-pend button:active{transform:scale(.97)}
.rm-p-error{margin:0;color:#E8A49B;font-size:13.5px;font-weight:600;text-align:center}
.rm-p-pedir{position:relative;overflow:hidden;display:flex;align-items:center;justify-content:center;gap:10px;width:100%;min-height:58px;border:0;border-radius:20px;cursor:pointer;
 font-family:var(--font-display);font-weight:800;font-size:18px;letter-spacing:-.01em;color:#000;
 background:linear-gradient(180deg,#FBFF8A 0%,#E2F83C 42%,#BDDB16 100%);
 box-shadow:0 0 0 1px rgba(0,0,0,.6),0 16px 30px -12px rgba(198,244,50,.75),inset 0 -5px 0 rgba(60,90,0,.38),inset 0 2px 0 rgba(255,255,255,.75)}
.rm-p-pedir::before{content:'';position:absolute;left:6%;right:40%;top:5px;height:40%;border-radius:999px;background:linear-gradient(180deg,rgba(255,255,255,.75),rgba(255,255,255,0));pointer-events:none}
.rm-p-pedir:active:not(:disabled){transform:translateY(2px) scale(.99);box-shadow:0 0 0 1px rgba(0,0,0,.6),0 6px 14px -8px rgba(198,244,50,.6),inset 0 4px 8px rgba(60,90,0,.5)}
.rm-p-pedir:disabled{cursor:default}
.rm-p-pedir[data-estado="listo"]:disabled{color:#FFFFFF;background:#111;box-shadow:inset 0 3px 8px rgba(0,0,0,.9),0 0 0 1px rgba(198,244,50,.35)}
.rm-p-pedir[data-estado="listo"]:disabled::before{display:none}
.rm-p-pedir[data-estado="hecho"]{background:linear-gradient(180deg,#B6FF9A,#5BE36B 55%,#2FB84A)}
.rm-p-pedir-sep{opacity:.5}
.rm-p-giro{width:20px;height:20px;border-radius:50%;border:2.5px solid rgba(0,0,0,.25);border-top-color:#000;animation:rmPGiro .7s linear infinite}
@keyframes rmPGiro{to{transform:rotate(360deg)}}
.rm-p-check path{stroke-dasharray:24;stroke-dashoffset:24;animation:rmPCheck .45s .05s cubic-bezier(.16,1,.3,1) forwards}
@keyframes rmPCheck{to{stroke-dashoffset:0}}
.rm-p-legal{margin:0;color:#C4CEBC;font-size:11.5px;text-align:center;line-height:1.45}
.rm-p-uber{display:block;text-align:center;font-size:12.5px;color:#C4CEBC;text-decoration:none;padding:8px 0 2px}
.rm-p-uber b{color:#fff;font-weight:700;text-decoration:underline;text-underline-offset:3px}
.rm-p-legal a{color:#D6FF3A;font-weight:700}
`;
