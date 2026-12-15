"use client";
// Mapa de Google (Luis 9-dic-2026): lugares reales que se tocan y abren su ficha con reseñas,
// acercamiento fluido, edificios en 3D al acercarte, tu ubicación con su radio y nada de autos de mentira.
import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useGeolocation } from '@/hooks/useGeolocation';
import { trazarRuta, type LngLat } from '@/lib/mapbox';
import { puntoEnCalle } from '@/lib/lugares';
import { haptic } from '@/lib/haptics';
import type { MapViewProps } from './tipos';
import { CENTRO_MX } from '@/lib/zona';

const KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_KEY ?? '';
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
    s.src = `https://maps.googleapis.com/maps/api/js?key=${KEY}&v=weekly&language=es&region=MX&loading=async&callback=__rmGoogle`;
    s.async = true; s.onerror = () => { carga = null; mal(new Error('google')); };
    document.head.appendChild(s);
  });
  return carga;
}

// Auto visto desde arriba: carrocería negra con volumen, cristales, faros lima y sombra. Gira hacia donde va.
const AUTO = `<svg viewBox="0 0 44 44" width="38" height="38" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="rmCarC" x1="0" x2="1"><stop offset="0" stop-color="#050605"/><stop offset=".22" stop-color="#2E322A"/><stop offset=".5" stop-color="#4A4F44"/><stop offset=".78" stop-color="#2E322A"/><stop offset="1" stop-color="#050605"/></linearGradient>
    <linearGradient id="rmCarV" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1B2A33"/><stop offset="1" stop-color="#0A0F12"/></linearGradient>
    <radialGradient id="rmCarS"><stop offset="0" stop-color="#000" stop-opacity=".45"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>
  </defs>
  <ellipse cx="22" cy="23" rx="13" ry="20" fill="url(#rmCarS)"/>
  <rect x="12.5" y="3" width="19" height="37" rx="8" fill="url(#rmCarC)" stroke="#000" stroke-width=".8"/>
  <rect x="10.6" y="12" width="2.6" height="4.2" rx="1.2" fill="#0B0D09"/><rect x="30.8" y="12" width="2.6" height="4.2" rx="1.2" fill="#0B0D09"/>
  <path d="M14.6 11.2c2.6-2.4 12.2-2.4 14.8 0l-1.6 5.4H16.2z" fill="url(#rmCarV)"/>
  <rect x="15.8" y="17.6" width="12.4" height="11" rx="3" fill="#1E2119" stroke="#000" stroke-opacity=".5" stroke-width=".6"/>
  <path d="M16 30.4h12l-1.1 4.2c-2.6 1-7.2 1-9.8 0z" fill="url(#rmCarV)" opacity=".9"/>
  <rect x="14.2" y="3.6" width="4.6" height="1.8" rx=".9" fill="${ACENTO}"/><rect x="25.2" y="3.6" width="4.6" height="1.8" rx=".9" fill="${ACENTO}"/>
  <rect x="14.6" y="38" width="3.8" height="1.3" rx=".6" fill="#8A1C14"/><rect x="25.6" y="38" width="3.8" height="1.3" rx=".6" fill="#8A1C14"/>
  <path d="M19 5.5c1.6-.5 4.4-.5 6 0v26c-1.6.4-4.4.4-6 0z" fill="#fff" opacity=".07"/>
</svg>`;
// Recogida: pin con volumen, negro con corazón lima y etiqueta. Destino: cuadro negro con borde lima. Hechos con código.
const pinRecogida = (etiqueta: string) => `<div class="rm-pin rm-pin--a">${etiqueta ? `<span class="rm-pin-tag">${etiqueta}</span>` : ''}<span class="rm-pin-cab"><i></i></span><span class="rm-pin-palo"></span><span class="rm-pin-piso"></span></div>`;
const pinDestino = () => `<div class="rm-pin rm-pin--b"><span class="rm-pin-cab"><i></i></span><span class="rm-pin-palo"></span><span class="rm-pin-piso"></span></div>`;

type Ficha = {
  id: string; nombre: string; direccion: string; lat: number; lng: number;
  calificacion?: number; resenas?: number; abierto?: boolean; tipo?: string; telefono?: string; web?: string; horario?: string[]; resumen?: string; enMaps?: string; fotosMaps?: string;
  fotos: string[]; opiniones: { autor: string; estrellas: number; texto: string; cuando: string }[];
};

// Mapa claro de RideMe (9-dic-2026): gris frío, calles blancas, agua y parques apagados; el lima queda solo para lo nuestro.
const ESTILO_CLARO = [
  { elementType: 'geometry', stylers: [{ color: '#EEF0EC' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#4A5045' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#FFFFFF' }, { weight: 3 }] },
  { featureType: 'landscape.man_made', elementType: 'geometry', stylers: [{ color: '#E6E8E3' }] },
  { featureType: 'landscape.natural', elementType: 'geometry', stylers: [{ color: '#ECEEE9' }] },
  { featureType: 'poi', elementType: 'geometry', stylers: [{ color: '#E4E7E1' }] },
  { featureType: 'poi', elementType: 'labels.icon', stylers: [{ saturation: -100 }, { lightness: 25 }] },
  { featureType: 'poi', elementType: 'labels.text.fill', stylers: [{ color: '#8A9084' }] },
  { featureType: 'poi.business', stylers: [{ visibility: 'simplified' }] },
  { featureType: 'poi.park', elementType: 'geometry', stylers: [{ color: '#D9E6CF' }] },
  { featureType: 'poi.park', elementType: 'labels.text.fill', stylers: [{ color: '#6F8063' }] },
  { featureType: 'road', elementType: 'geometry.fill', stylers: [{ color: '#FFFFFF' }] },
  { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: '#DADDD6' }] },
  { featureType: 'road', elementType: 'labels.text.fill', stylers: [{ color: '#5E6459' }] },
  { featureType: 'road.highway', elementType: 'geometry.fill', stylers: [{ color: '#FFFFFF' }] },
  { featureType: 'road.highway', elementType: 'geometry.stroke', stylers: [{ color: '#C9CDC4' }] },
  { featureType: 'road.highway', elementType: 'labels.icon', stylers: [{ saturation: -100 }, { lightness: 15 }] },
  { featureType: 'road.arterial', elementType: 'geometry.stroke', stylers: [{ color: '#D2D5CE' }] },
  { featureType: 'transit', elementType: 'geometry', stylers: [{ color: '#DCDFD8' }] },
  { featureType: 'transit.station', elementType: 'labels.icon', stylers: [{ saturation: -100 }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#C7DBE3' }] },
  { featureType: 'water', elementType: 'labels.text.fill', stylers: [{ color: '#6E8A96' }] },
  { featureType: 'administrative', elementType: 'geometry.stroke', stylers: [{ color: '#C9CDC4' }] },
  { featureType: 'administrative.locality', elementType: 'labels.text.fill', stylers: [{ color: '#2A2E26' }] },
  { featureType: 'administrative.neighborhood', elementType: 'labels.text.fill', stylers: [{ color: '#8A9084' }] },
];

// Marcador propio (HTML encima del mapa): nuestros pines y autos, sin depender de un ID de mapa en la consola.
class Marca {
  private ov: any; private div: HTMLDivElement; private pos: LngLat; content: HTMLElement;
  constructor(google: any, o: { map: any; position: LngLat; content: HTMLElement; zIndex?: number }) {
    this.content = o.content; this.pos = o.position;
    const div = document.createElement('div');
    div.style.cssText = `position:absolute;z-index:${o.zIndex ?? 1};transform:translate(-50%,-100%);pointer-events:none`;
    div.appendChild(o.content); this.div = div;
    const ov = new google.maps.OverlayView();
    ov.onAdd = () => ov.getPanes().overlayMouseTarget.appendChild(div);
    ov.draw = () => {
      const pr = ov.getProjection(); if (!pr) return;
      const pt = pr.fromLatLngToDivPixel(new google.maps.LatLng(this.pos.lat, this.pos.lng));
      if (pt) { div.style.left = pt.x + 'px'; div.style.top = pt.y + 'px'; }
    };
    ov.onRemove = () => div.remove();
    this.ov = ov; ov.setMap(o.map);
  }
  set map(m: any) { this.ov.setMap(m); }
  get position() { return this.pos; }
  set position(p: LngLat) { this.pos = p; this.ov.draw(); }
}

function el(html: string, cls = '') { const d = document.createElement('div'); if (cls) d.className = cls; d.innerHTML = html; return d; }

export function MapViewGoogle({
  center = CENTRO_MX, zoom = 16, drivers = [], userLocation, driverLocation,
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
        center: foco, zoom, styles: ESTILO_CLARO, backgroundColor: '#EEF0EC',
        disableDefaultUI: true, clickableIcons: true, gestureHandling: 'greedy', keyboardShortcuts: false,
        isFractionalZoomEnabled: true,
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
      const m1 = new Marca(google, { map: m, position: p, content: el('<i></i>', 'rm-yo'), zIndex: 5 });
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
    const poner = (node: HTMLElement, p: LngLat, z = 3) => { const mk = new Marca(google, { map: m, position: p, content: node, zIndex: z }); marcas.current.push(mk); };
    if (origin && !desdeAuto) poner(el(pinRecogida(destination ? 'Recogida' : 'Te recogen aquí')), origin, 6);
    if (destination) poner(el(pinDestino()), destination, 6);
    drivers.slice(0, 25).forEach((d) => { const n = el(`<div class="rm-car-g" style="transform:rotate(${d.heading ?? 0}deg)">${AUTO}</div>`, 'rm-car'); poner(n, { lat: d.latitude, lng: d.longitude }, 4); });
  }, [listo, origin?.lat, origin?.lng, destination?.lat, destination?.lng, drivers, desdeAuto]);

  // Conductor asignado: se desliza, no brinca
  useEffect(() => {
    const m = mapa.current, google = g.current;
    if (!listo || !m || !google) return;
    if (!driverLocation) { if (auto.current) { cancelAnimationFrame(auto.current.raf); auto.current.m.map = null; auto.current = null; } return; }
    const to = driverLocation;
    if (!auto.current) {
      const n = el(`<div class="rm-car-g">${AUTO}</div>`, 'rm-car');
      auto.current = { m: new Marca(google, { map: m, position: to, content: n, zIndex: 7 }), lat: to.lat, lng: to.lng, raf: 0 };
      return;
    }
    const a = auto.current; cancelAnimationFrame(a.raf);
    const de = { lat: a.lat, lng: a.lng };
    const dLat = to.lat - de.lat, dLng = (to.lng - de.lng) * Math.cos(de.lat * Math.PI / 180);
    if (Math.hypot(dLat, dLng) * 111000 > 4) ((a.m.content as HTMLElement).firstElementChild as HTMLElement).style.transform = `rotate(${Math.atan2(dLng, dLat) * 180 / Math.PI}deg)`;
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

  // Fijar en el mapa (estilo Uber): el pin se queda en el centro, tú mueves el mapa y al soltar sale la dirección exacta.
  const [fijar, setFijar] = useState<null | 'origen' | 'destino'>(null);
  const [fijo, setFijo] = useState<{ nombre: string; lat: number; lng: number } | null>(null);
  const [moviendo, setMoviendo] = useState(false);
  useEffect(() => {
    const f = (e: Event) => {
      const campo = (e as CustomEvent).detail?.campo === 'destino' ? 'destino' : 'origen';
      const m = mapa.current; if (!m) return;
      const p = (campo === 'origen' ? origin : destination) || focoRef.current || foco;
      m.setTilt(0); m.panTo(p); m.setZoom(18);
      setFijo(null); setFijar(campo); haptic('toque');
    };
    window.addEventListener('rm-fijar', f);
    return () => window.removeEventListener('rm-fijar', f);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [origin?.lat, origin?.lng, destination?.lat, destination?.lng]);
  useEffect(() => {
    if (fijar) document.body.dataset.fijando = '1'; else delete document.body.dataset.fijando;
    const m = mapa.current; if (!fijar || !m) return;
    let n = 0, pegando = false;
    const l1 = m.addListener('dragstart', () => { setMoviendo(true); setFijo(null); });
    const l2 = m.addListener('idle', async () => {
      setMoviendo(false);
      if (pegando) { pegando = false; return; }
      const c = m.getCenter(); if (!c) return;
      const q = ++n, p = { lat: c.lat(), lng: c.lng() };
      const a = await puntoEnCalle(p);
      if (q !== n) return;
      // Si el punto quedó a media manzana, el mapa se desliza solo hasta la banqueta más cercana.
      if (a?.pegado && a.lat != null && a.lng != null) {
        const dx = (a.lng - p.lng) * 111320 * Math.cos(p.lat * Math.PI / 180), dy = (a.lat - p.lat) * 110540;
        if (Math.hypot(dx, dy) > 3) { pegando = true; m.panTo({ lat: a.lat, lng: a.lng }); }
      }
      setFijo({ nombre: a?.nombre || 'Punto en el mapa', lat: a?.lat ?? p.lat, lng: a?.lng ?? p.lng }); haptic('suave');
    });
    return () => { l1.remove(); l2.remove(); delete document.body.dataset.fijando; };
  }, [fijar, listo]);
  const confirmarFijo = () => {
    if (!fijar || !fijo) return;
    window.dispatchEvent(new CustomEvent('rm-fijado', { detail: { campo: fijar, ...fijo } }));
    haptic('exito'); setFijar(null); setFijo(null);
  };

  const llevame = () => {
    if (!ficha) return;
    window.dispatchEvent(new CustomEvent('rm-destino', { detail: { nombre: ficha.nombre, direccion: ficha.direccion, lat: ficha.lat, lng: ficha.lng } }));
    setFicha(null);
  };

  if (falla) return null;

  return (
    <div className={`relative overflow-hidden ${className}`} style={{ background: '#EEF0EC' }}>
      <div ref={caja} className="rm-mapa-g" style={{ position: 'absolute', inset: 0 }} />
      {fijar && (
        <>
          <div className={`rm-fijar-pin ${moviendo ? 'is-mov' : ''}`} aria-hidden
            dangerouslySetInnerHTML={{ __html: fijar === 'origen' ? pinRecogida('') : pinDestino() }} />
          <div className="rm-fijar-hoja" role="dialog" aria-label={fijar === 'origen' ? 'Fijar punto de recogida' : 'Fijar destino'}>
            <p className="rm-fijar-tit">{fijar === 'origen' ? 'Mueve el mapa a donde te recogen' : 'Mueve el mapa a tu destino'}</p>
            <p className="rm-fijar-dir">{moviendo ? 'Suelta para ver la dirección…' : fijo ? fijo.nombre : 'Buscando la dirección…'}</p>
            <div className="rm-fijar-acc">
              <button type="button" onClick={() => { setFijar(null); haptic('toque'); }}>Cancelar</button>
              <button type="button" className="is-on" disabled={!fijo || moviendo} onClick={confirmarFijo}>
                {fijar === 'origen' ? 'Confirmar recogida' : 'Confirmar destino'}</button>
            </div>
          </div>
        </>
      )}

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
.rm-yo{position:relative;width:18px;height:18px;transform:translateY(50%)}
.rm-yo i{position:absolute;inset:0;border-radius:50%;background:${ACENTO};border:3px solid #0B1100;box-shadow:0 0 0 2px #fff,0 4px 10px rgba(0,0,0,.4)}
.rm-yo::before{content:'';position:absolute;inset:-4px;border-radius:50%;background:${ACENTO};animation:rmPulso 2s ease-out infinite}
.rm-car{transform:translateY(50%)}
.rm-fijar-pin{position:absolute;left:50%;top:50%;z-index:60;transform:translate(-50%,calc(-100% + 3px));transition:transform .2s cubic-bezier(.16,1,.3,1);pointer-events:none}
.rm-fijar-pin.is-mov{transform:translate(-50%,calc(-100% - 10px))}
.rm-fijar-pin .rm-pin{animation:none}
.rm-fijar-hoja{position:absolute;left:10px;right:10px;bottom:calc(env(safe-area-inset-bottom) + 12px);z-index:70;padding:14px;border-radius:22px;
 background:#10120E;border:1px solid rgba(198,244,50,.3);box-shadow:0 24px 60px -12px rgba(0,0,0,.8),inset 0 1px 0 rgba(255,255,255,.1)}
.rm-fijar-tit{margin:0;color:#C4CEBC;font-size:12.5px;font-weight:700}
.rm-fijar-dir{margin:4px 0 12px;color:#fff;font-size:17px;font-weight:800;line-height:1.25;min-height:22px}
.rm-fijar-acc{display:flex;gap:8px}
.rm-fijar-acc button{flex:1;min-height:46px;border-radius:14px;border:1px solid rgba(198,244,50,.3);background:#0B0D09;color:#fff;font-weight:700;font-size:14px;cursor:pointer}
.rm-fijar-acc button.is-on{flex:1.4;border:0;color:#0B1100;font-weight:800;background:linear-gradient(180deg,#F6FF8A,#D6F53A 50%,#B5D514)}
.rm-fijar-acc button:disabled{opacity:.5}
.rm-car-g{width:38px;height:38px;transition:transform .5s cubic-bezier(.16,1,.3,1)}
.rm-pin{position:relative;display:flex;flex-direction:column;align-items:center;pointer-events:none;animation:rmPinIn .45s cubic-bezier(.2,1.4,.4,1) both}
@keyframes rmPinIn{from{transform:translateY(-14px) scale(.6);opacity:0}}
.rm-pin-tag{margin-bottom:6px;padding:5px 10px;border-radius:999px;white-space:nowrap;font:800 12px/1 Sora,system-ui;color:#fff;letter-spacing:-.01em;
 background:linear-gradient(180deg,#2A2E25,#0B0D09);box-shadow:0 6px 14px -4px rgba(0,0,0,.55),inset 0 1px 0 rgba(255,255,255,.18),0 0 0 1px rgba(198,244,50,.45)}
.rm-pin-cab{position:relative;width:28px;height:28px;border-radius:50%;display:grid;place-items:center;
 background:radial-gradient(circle at 34% 28%,#5B6052 0%,#1D2119 45%,#030403 100%);box-shadow:0 8px 14px -6px rgba(0,0,0,.7),inset 0 1px 1px rgba(255,255,255,.35),0 0 0 2px #fff}
.rm-pin-cab i{width:11px;height:11px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#F4FF9A,${ACENTO} 60%,#8FB80A);box-shadow:0 0 8px rgba(198,244,50,.8)}
.rm-pin--b .rm-pin-cab{border-radius:9px}
.rm-pin--b .rm-pin-cab i{border-radius:3px;background:#0B0D09;box-shadow:0 0 0 2.5px ${ACENTO}}
.rm-pin-palo{width:3px;height:12px;margin-top:-1px;border-radius:0 0 2px 2px;background:linear-gradient(#1D2119,#000)}
.rm-pin-piso{width:14px;height:5px;margin-top:-2px;border-radius:50%;background:rgba(0,0,0,.35);filter:blur(1px)}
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
