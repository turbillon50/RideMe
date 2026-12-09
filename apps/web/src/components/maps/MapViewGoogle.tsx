"use client";
// Mapa de Google (Luis 9-dic-2026): lugares reales que se tocan y abren su ficha con reseñas,
// acercamiento fluido, edificios en 3D al acercarte, tu ubicación con su radio y nada de autos de mentira.
import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useGeolocation } from '@/hooks/useGeolocation';
import { trazarRuta, type LngLat } from '@/lib/mapbox';
import type { MapViewProps } from './tipos';

const KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_KEY ?? '';
const MAP_ID = process.env.NEXT_PUBLIC_GOOGLE_MAP_ID ?? '';
const ACENTO = '#C6F432';

let carga: Promise<any> | null = null;
function cargarGoogle(): Promise<any> {
  if (typeof window === 'undefined') return Promise.reject();
  const w = window as any;
  if (w.google?.maps?.Map) return Promise.resolve(w.google);
  if (carga) return carga;
  carga = new Promise((ok, mal) => {
    w.__rmGoogle = () => ok(w.google);
    const s = document.createElement('script');
    s.src = `https://maps.googleapis.com/maps/api/js?key=${KEY}&v=weekly&libraries=marker&language=es&region=MX&loading=async&callback=__rmGoogle`;
    s.async = true; s.onerror = () => { carga = null; mal(new Error('google')); };
    document.head.appendChild(s);
  });
  return carga;
}

const AUTO = `<svg viewBox="0 0 40 40" width="34" height="34" xmlns="http://www.w3.org/2000/svg">
  <rect x="11" y="4" width="18" height="32" rx="7" fill="${ACENTO}" stroke="#0B1100" stroke-width="1.6"/>
  <path d="M13.5 12.5c2.2-2 10.8-2 13 0l-1.2 4.3h-10.6z" fill="#0B1100" opacity=".88"/>
  <path d="M14.6 29.2h10.8l1-3.6c-2.2 1.3-10.6 1.3-12.8 0z" fill="#0B1100" opacity=".78"/>
  <rect x="14.3" y="17.6" width="11.4" height="7.6" rx="2" fill="${ACENTO}" stroke="#0B1100" stroke-opacity=".25"/>
</svg>`;
const pin = (letra: string, fondo: string, tinta: string) =>
  `<div style="display:grid;place-items:center;width:34px;height:34px;border-radius:12px;background:${fondo};color:${tinta};font:800 13px/1 Sora,system-ui;box-shadow:0 6px 14px rgba(0,0,0,.35);border:2px solid #fff">${letra}</div>`;

type Ficha = {
  id: string; nombre: string; direccion: string; lat: number; lng: number;
  calificacion?: number; resenas?: number; abierto?: boolean; tipo?: string; telefono?: string; web?: string; horario?: string[]; resumen?: string; enMaps?: string; fotosMaps?: string;
  fotos: string[]; opiniones: { autor: string; estrellas: number; texto: string; cuando: string }[];
};

function el(html: string, cls = '') { const d = document.createElement('div'); if (cls) d.className = cls; d.innerHTML = html; return d; }

export function MapViewGoogle({
  center = { lat: 20.9674, lng: -89.5926 }, zoom = 16, drivers = [], userLocation, driverLocation,
  origin, destination, className = 'w-full h-full', showGpsButton = true, onRuta, desdeAuto = false, gpsArriba = false, tapaAbajo = 110,
}: MapViewProps) {
  const { location, accuracy, requestPermission, isLoading } = useGeolocation({ watch: true }) as any;
  const caja = useRef<HTMLDivElement>(null);
  const mapa = useRef<any>(null);
  const g = useRef<any>(null);
  const marcas = useRef<any[]>([]);
  const yo = useRef<{ m: any; c: any } | null>(null);
  const ruta = useRef<any[]>([]);
  const auto = useRef<{ m: any; lat: number; lng: number; raf: number } | null>(null);
  const [listo, setListo] = useState(false);
  const [falla, setFalla] = useState(false);
  const [lejos, setLejos] = useState(false);
  const [ficha, setFicha] = useState<Ficha | null>(null);
  // Con la ficha abierta, el composer se aparta (no se ve su borde debajo de la ficha).
  useEffect(() => { if (ficha) document.body.dataset.ficha = '1'; else delete document.body.dataset.ficha; return () => { delete document.body.dataset.ficha; }; }, [ficha]);
  const [cargandoFicha, setCargandoFicha] = useState(false);
  const focoRef = useRef<LngLat | null>(null);

  const gps = location ? { lat: location.latitude, lng: location.longitude } : null;
  const foco = gps || userLocation || origin || center;
  focoRef.current = gps || userLocation || null;

  // Arranque
  useEffect(() => {
    let vivo = true;
    cargarGoogle().then(async (google) => {
      if (!vivo || !caja.current) return;
      g.current = google;
      const m = new google.maps.Map(caja.current, {
        center: foco, zoom, mapId: MAP_ID || undefined, colorScheme: 'DARK',
        disableDefaultUI: true, clickableIcons: true, gestureHandling: 'greedy', keyboardShortcuts: false,
        isFractionalZoomEnabled: true, renderingType: 'VECTOR', tilt: 0, headingInteractionEnabled: true, tiltInteractionEnabled: true,
      });
      mapa.current = m;
      // Tocar un lugar del mapa abre su ficha (reseñas, fotos, horario) en vez del globo de Google.
      m.addListener('click', (e: any) => {
        if (!e.placeId) { setFicha(null); return; }
        e.stop();
        abrirFicha(e.placeId);
      });
      // Al acercarte mucho, la ciudad se inclina y aparecen los edificios en 3D.
      m.addListener('zoom_changed', () => {
        const z = m.getZoom() ?? 0;
        if (z >= 17.2 && (m.getTilt() ?? 0) < 30) m.setTilt(55);
        if (z < 16 && (m.getTilt() ?? 0) > 0) m.setTilt(0);
      });
      m.addListener('dragend', () => {
        const f = focoRef.current; if (!f) return;
        const c = m.getCenter(); if (!c) return;
        const dx = (c.lng() - f.lng) * 111320 * Math.cos(f.lat * Math.PI / 180), dy = (c.lat() - f.lat) * 110540;
        setLejos(Math.hypot(dx, dy) > 250);
      });
      google.maps.event.addListenerOnce(m, 'idle', () => vivo && setListo(true));
    }).catch(() => vivo && setFalla(true));
    return () => { vivo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const abrirFicha = async (id: string) => {
    setCargandoFicha(true);
    setFicha({ id, nombre: '', direccion: '', lat: 0, lng: 0, fotos: [], opiniones: [] });
    try {
      const r = await fetch(`/api/lugares/ficha?id=${encodeURIComponent(id)}`);
      const d = await r.json();
      if (!r.ok) throw new Error();
      setFicha({ id, ...d });
    } catch { setFicha(null); }
    finally { setCargandoFicha(false); }
  };

  // Yo: punto con pulso y el círculo de mi precisión (el radio de dónde estoy)
  useEffect(() => {
    const m = mapa.current, google = g.current;
    if (!listo || !m || !google) return;
    const p = gps || userLocation;
    if (!p || origin) { if (yo.current) { yo.current.m.map = null; yo.current.c.setMap(null); yo.current = null; } return; }
    const radio = Math.max(25, Math.min(accuracy ?? 60, 400));
    if (!yo.current) {
      const m1 = new google.maps.marker.AdvancedMarkerElement({ map: m, position: p, content: el('<i></i>', 'rm-yo'), zIndex: 5 });
      const c = new google.maps.Circle({ map: m, center: p, radius: radio, strokeColor: ACENTO, strokeOpacity: .55, strokeWeight: 1, fillColor: ACENTO, fillOpacity: .1, clickable: false });
      yo.current = { m: m1, c };
      m.panTo(p);
    } else { yo.current.m.position = p; yo.current.c.setCenter(p); yo.current.c.setRadius(radio); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listo, gps?.lat, gps?.lng, userLocation?.lat, userLocation?.lng, accuracy, !!origin]);

  // Origen, destino y conductores cercanos (reales)
  useEffect(() => {
    const m = mapa.current, google = g.current;
    if (!listo || !m || !google) return;
    marcas.current.forEach((x) => (x.map = null)); marcas.current = [];
    const poner = (node: HTMLElement, p: LngLat, z = 3) => { const mk = new google.maps.marker.AdvancedMarkerElement({ map: m, position: p, content: node, zIndex: z }); marcas.current.push(mk); };
    if (origin && !desdeAuto) poner(el(pin('A', '#0B1100', ACENTO)), origin, 6);
    if (destination) poner(el(pin('B', ACENTO, '#0B1100')), destination, 6);
    drivers.slice(0, 25).forEach((d) => { const n = el(AUTO, 'rm-car'); n.style.transform = `rotate(${d.heading ?? 0}deg)`; poner(n, { lat: d.latitude, lng: d.longitude }, 4); });
  }, [listo, origin?.lat, origin?.lng, destination?.lat, destination?.lng, drivers, desdeAuto]);

  // Conductor asignado: se desliza, no brinca
  useEffect(() => {
    const m = mapa.current, google = g.current;
    if (!listo || !m || !google) return;
    if (!driverLocation) { if (auto.current) { cancelAnimationFrame(auto.current.raf); auto.current.m.map = null; auto.current = null; } return; }
    const to = driverLocation;
    if (!auto.current) {
      const n = el(AUTO, 'rm-car');
      auto.current = { m: new google.maps.marker.AdvancedMarkerElement({ map: m, position: to, content: n, zIndex: 7 }), lat: to.lat, lng: to.lng, raf: 0 };
      return;
    }
    const a = auto.current; cancelAnimationFrame(a.raf);
    const de = { lat: a.lat, lng: a.lng };
    const dLat = to.lat - de.lat, dLng = (to.lng - de.lng) * Math.cos(de.lat * Math.PI / 180);
    if (Math.hypot(dLat, dLng) * 111000 > 4) (a.m.content as HTMLElement).style.transform = `rotate(${Math.atan2(dLng, dLat) * 180 / Math.PI}deg)`;
    const t0 = performance.now(), dur = 1400;
    const paso = (t: number) => {
      const k = Math.min(1, (t - t0) / dur), e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      a.lat = de.lat + (to.lat - de.lat) * e; a.lng = de.lng + (to.lng - de.lng) * e;
      a.m.position = { lat: a.lat, lng: a.lng };
      if (k < 1) a.raf = requestAnimationFrame(paso);
    };
    a.raf = requestAnimationFrame(paso);
  }, [listo, driverLocation?.lat, driverLocation?.lng]);

  // Ruta A → B
  useEffect(() => {
    const m = mapa.current, google = g.current;
    if (!listo || !m || !google) return;
    ruta.current.forEach((l) => l.setMap(null)); ruta.current = [];
    if (!origin || !destination) { onRuta?.(null); return; }
    let vivo = true;
    trazarRuta(origin, destination).then((r) => {
      if (!vivo) return;
      const linea = (r?.linea ?? [[origin.lng, origin.lat], [destination.lng, destination.lat]]).map(([x, y]: number[]) => ({ lat: y, lng: x }));
      ruta.current = [
        new google.maps.Polyline({ map: m, path: linea, strokeColor: '#0B1100', strokeOpacity: .9, strokeWeight: 9, zIndex: 1 }),
        new google.maps.Polyline({ map: m, path: linea, strokeColor: ACENTO, strokeOpacity: 1, strokeWeight: 5, zIndex: 2 }),
      ];
      const b = new google.maps.LatLngBounds(); linea.forEach((p: any) => b.extend(p));
      m.setTilt(0);
      m.fitBounds(b, { top: 140, bottom: tapaAbajo, left: 56, right: 56 });
      onRuta?.(r ? { km: r.km, min: r.min } : null);
    });
    return () => { vivo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listo, origin?.lat, origin?.lng, destination?.lat, destination?.lng]);

  const llevame = () => {
    if (!ficha) return;
    window.dispatchEvent(new CustomEvent('rm-destino', { detail: { nombre: ficha.nombre, direccion: ficha.direccion, lat: ficha.lat, lng: ficha.lng } }));
    setFicha(null);
  };

  if (falla) return null;

  return (
    <div className={`relative overflow-hidden ${className}`} style={{ background: '#0B0D0A' }}>
      <div ref={caja} className="rm-mapa-g" style={{ position: 'absolute', inset: 0 }} />

      {showGpsButton && (!gps || lejos) && (
        <button onClick={() => { const f = focoRef.current; if (f && mapa.current) { mapa.current.panTo(f); mapa.current.setZoom(16); setLejos(false); } else requestPermission(); }}
          aria-label="Centrar en mi ubicación" className="rm-orb"
          style={gpsArriba ? { position: 'absolute', top: 'calc(env(safe-area-inset-top) + 34px + 64px * var(--letra, 1))', right: 16, width: 44, height: 44, zIndex: 2 } : { position: 'absolute', bottom: 80, right: 14, width: 46, height: 46, zIndex: 2 }}>
          <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke={gps ? ACENTO : '#F2F5EE'} strokeWidth="2.2" style={isLoading ? { animation: 'spin 1s linear infinite' } : undefined}>
            <circle cx="12" cy="12" r="3.2" /><path d="M12 2v3.5M12 18.5V22M2 12h3.5M18.5 12H22" />
          </svg>
        </button>
      )}

      <AnimatePresence>
        {ficha && (
          <motion.div key="ficha" className="rm-ficha" role="dialog" aria-label={ficha.nombre || 'Lugar'}
            initial={{ y: '105%' }} animate={{ y: 0 }} exit={{ y: '105%' }} transition={{ type: 'spring', stiffness: 260, damping: 30 }}
            drag="y" dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0, bottom: .6 }}
            onDragEnd={(_, i) => { if (i.offset.y > 90 || i.velocity.y > 600) setFicha(null); }}>
            <span className="rm-ficha-agarre" aria-hidden />
            <button type="button" className="rm-ficha-x" aria-label="Cerrar" onClick={() => setFicha(null)}>✕</button>
            {cargandoFicha ? (
              <div className="rm-ficha-esq"><i /><i /><i /></div>
            ) : (
              <>
                {ficha.fotos.length > 0 && (
                  <div className="rm-ficha-fotos">{ficha.fotos.map((f, i) => <img key={i} src={f} alt="" loading="lazy" />)}</div>
                )}
                <h3>{ficha.nombre}</h3>
                <p className="rm-ficha-meta">
                  {ficha.calificacion != null && <><b>{ficha.calificacion.toFixed(1)}</b><span className="rm-ficha-est" style={{ ['--p' as any]: `${(ficha.calificacion / 5) * 100}%` }} />{ficha.resenas ? <span>{ficha.resenas.toLocaleString('es-MX')} reseñas</span> : null}</>}
                  {ficha.abierto != null && <span className={ficha.abierto ? 'rm-ab' : 'rm-ce'}>{ficha.abierto ? 'Abierto' : 'Cerrado'}</span>}
                  {ficha.tipo && <span>{ficha.tipo}</span>}
                </p>
                {ficha.resumen && <p className="rm-ficha-res">{ficha.resumen}</p>}
                <p className="rm-ficha-dir">{ficha.direccion}</p>
                <div className="rm-ficha-acc">
                  <button type="button" className="rm-ficha-ir" onClick={llevame}>Llévame aquí</button>
                  {ficha.telefono && <a href={`tel:${ficha.telefono.replace(/\s/g, '')}`} className="rm-ficha-sec">Llamar</a>}
                  {ficha.web && <a href={ficha.web} target="_blank" rel="noreferrer" className="rm-ficha-sec">Sitio</a>}
                </div>
                {ficha.opiniones.length > 0 && (
                  <div className="rm-ficha-ops">
                    {ficha.opiniones.map((o, i) => (
                      <div key={i} className="rm-ficha-op">
                        <p><b>{o.autor}</b> · {'★'.repeat(Math.round(o.estrellas))} · {o.cuando}</p>
                        <q>{o.texto}</q>
                      </div>
                    ))}
                    <p className="rm-ficha-g">Reseñas de Google</p>
                  </div>
                )}
                {ficha.enMaps && (
                  <div className="rm-ficha-maps">
                    {ficha.fotos.length === 0 && ficha.fotosMaps && <a href={ficha.fotosMaps} target="_blank" rel="noreferrer">Ver fotos</a>}
                    <a href={ficha.enMaps} target="_blank" rel="noreferrer">{ficha.opiniones.length ? 'Todas las reseñas' : `Leer ${ficha.resenas ? ficha.resenas.toLocaleString('es-MX') + ' ' : ''}reseñas`} en Google Maps</a>
                  </div>
                )}
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      <style dangerouslySetInnerHTML={{ __html: `
@keyframes spin { to { transform: rotate(360deg); } }
@keyframes rmPulso { 0% { transform: scale(.6); opacity: .7 } 100% { transform: scale(2.6); opacity: 0 } }
.rm-yo{position:relative;width:18px;height:18px}
.rm-yo i{position:absolute;inset:0;border-radius:50%;background:${ACENTO};border:3px solid #0B1100;box-shadow:0 0 0 2px #fff,0 4px 10px rgba(0,0,0,.4)}
.rm-yo::before{content:'';position:absolute;inset:-4px;border-radius:50%;background:${ACENTO};animation:rmPulso 2s ease-out infinite}
.rm-car svg{filter:drop-shadow(0 4px 6px rgba(0,0,0,.45))}
.rm-ficha{position:absolute;left:10px;right:10px;bottom:calc(env(safe-area-inset-bottom) + 10px);z-index:70;max-height:72%;overflow-y:auto;
  border-radius:24px;padding:14px 16px 16px;background:#10120E;color:#fff;border:1px solid rgba(198,244,50,.16);
  box-shadow:inset 0 1px 0 rgba(255,255,255,.12),0 24px 60px -12px rgba(0,0,0,.8);touch-action:pan-y}
.rm-ficha-agarre{display:block;width:38px;height:4px;border-radius:9px;background:rgba(255,255,255,.25);margin:0 auto 10px}
.rm-ficha-res{margin:6px 0 0;color:#E6ECDF;font-size:14px;line-height:1.4}
.rm-ficha-maps{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}
.rm-ficha-maps a{flex:1;min-height:44px;display:flex;align-items:center;justify-content:center;padding:0 14px;border-radius:14px;border:1px solid rgba(198,244,50,.28);color:#D6FF3A;font-weight:700;font-size:14px;text-decoration:none;text-align:center}
.rm-ficha-x{position:absolute;top:10px;right:10px;width:32px;height:32px;border-radius:50%;border:0;background:rgba(255,255,255,.1);color:#fff;font-size:14px;cursor:pointer;z-index:2}
.rm-ficha-fotos{display:flex;gap:6px;overflow-x:auto;scroll-snap-type:x mandatory;margin:0 -4px 12px;scrollbar-width:none}
.rm-ficha-fotos::-webkit-scrollbar{display:none}
.rm-ficha-fotos img{flex:0 0 78%;height:150px;object-fit:cover;border-radius:16px;scroll-snap-align:start;background:rgba(255,255,255,.06)}
.rm-ficha h3{margin:0 36px 4px 0;font-size:19px;font-weight:800;letter-spacing:-.01em}
.rm-ficha-meta{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:0 0 4px;font-size:13px;color:rgba(255,255,255,.7)}
.rm-ficha-meta b{color:#fff}
.rm-ficha-est{width:60px;height:10px;background:linear-gradient(90deg,${ACENTO} var(--p),rgba(255,255,255,.2) var(--p));
  -webkit-mask:radial-gradient(circle 4.5px at 6px 5px,#000 98%,transparent) 0 0/12px 10px repeat-x;mask:radial-gradient(circle 4.5px at 6px 5px,#000 98%,transparent) 0 0/12px 10px repeat-x}
.rm-ab{color:#7CFFB2}.rm-ce{color:#FF8A80}
.rm-ficha-dir{margin:0 0 12px;font-size:13px;color:rgba(255,255,255,.6);line-height:1.4}
.rm-ficha-acc{display:flex;gap:8px;margin-bottom:12px}
.rm-ficha-ir{flex:1;min-height:46px;border:0;border-radius:14px;font-weight:800;font-size:15px;color:#0B1100;cursor:pointer;
  background:linear-gradient(180deg,#D6FF3A,#B5E51F);box-shadow:inset 0 1px 0 rgba(255,255,255,.5),0 8px 18px -8px rgba(198,244,50,.7)}
.rm-ficha-ir:active{transform:translateY(1px) scale(.99)}
.rm-ficha-sec{display:grid;place-items:center;min-height:46px;padding:0 16px;border-radius:14px;background:rgba(255,255,255,.08);color:#fff;font-weight:700;font-size:14px;text-decoration:none}
.rm-ficha-ops{display:grid;gap:10px;border-top:1px solid rgba(255,255,255,.08);padding-top:12px}
.rm-ficha-op p{margin:0 0 3px;font-size:12.5px;color:rgba(255,255,255,.6)}
.rm-ficha-op p b{color:#fff}
.rm-ficha-op q{display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;font-size:13.5px;line-height:1.42;color:rgba(255,255,255,.85);quotes:none}
.rm-ficha-g{margin:0;font-size:11px;color:rgba(255,255,255,.4)}
.rm-ficha-esq{display:grid;gap:10px}.rm-ficha-esq i{display:block;height:18px;border-radius:8px;background:linear-gradient(90deg,rgba(255,255,255,.06),rgba(255,255,255,.14),rgba(255,255,255,.06));background-size:200% 100%;animation:rmBrillo 1.2s infinite}
.rm-ficha-esq i:first-child{height:150px;border-radius:16px}
@keyframes rmBrillo{to{background-position:-200% 0}}
` }} />
    </div>
  );
}
