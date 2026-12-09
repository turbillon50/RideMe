"use client";
// Mapa claro interactivo (Luis 7-dic-2026): autos bien definidos, ruta trazada y modo claro.
// Mapbox GL con su token público; si el navegador no tiene WebGL cae a la imagen estática clara.
import { useEffect, useRef, useState } from 'react';
import 'mapbox-gl/dist/mapbox-gl.css';
import { useGeolocation } from '@/hooks/useGeolocation';
import { trazarRuta, type LngLat } from '@/lib/mapbox';

interface Driver { id: string; latitude: number; longitude: number; heading?: number }
interface MapViewProps {
  center?: LngLat;
  zoom?: number;
  drivers?: Driver[];
  userLocation?: LngLat;
  driverLocation?: LngLat;
  origin?: LngLat;
  destination?: LngLat;
  className?: string;
  showGpsButton?: boolean;
  onRuta?: (r: { km: number; min: number } | null) => void;
  /** El origen es el propio auto (vista del conductor): no se pinta el pin A encima del coche. */
  desdeAuto?: boolean;
  /** Dónde va el botón de GPS y cuánto tapa la hoja de abajo (para encuadrar la ruta). */
  gpsArriba?: boolean;
  tapaAbajo?: number;
}

const TOKEN = process.env.NEXT_PUBLIC_MAPBOX_TOKEN ?? '';
// Mapa oscuro (Luis 9-dic-2026): la app es negra y el cristal flota encima; un mapa claro se peleaba con todo.
const ESTILO = 'mapbox://styles/mapbox/dark-v11';

// Auto visto desde arriba: carrocería lima, cristales oscuros, faros.
const AUTO = (color = '#C6F432') => `
<svg viewBox="0 0 40 40" width="34" height="34" xmlns="http://www.w3.org/2000/svg">
  <rect x="11" y="4" width="18" height="32" rx="7" fill="${color}" stroke="#0B1100" stroke-width="1.6"/>
  <path d="M13.5 12.5c2.2-2 10.8-2 13 0l-1.2 4.3h-10.6z" fill="#0B1100" opacity=".88"/>
  <path d="M14.6 29.2h10.8l1-3.6c-2.2 1.3-10.6 1.3-12.8 0z" fill="#0B1100" opacity=".78"/>
  <rect x="14.3" y="17.6" width="11.4" height="7.6" rx="2" fill="${color}" stroke="#0B1100" stroke-opacity=".25"/>
  <rect x="12.6" y="5.2" width="3.6" height="1.8" rx=".9" fill="#FFFDE6"/><rect x="23.8" y="5.2" width="3.6" height="1.8" rx=".9" fill="#FFFDE6"/>
  <rect x="12.6" y="33.2" width="3.2" height="1.6" rx=".8" fill="#E5484D"/><rect x="24.2" y="33.2" width="3.2" height="1.6" rx=".8" fill="#E5484D"/>
</svg>`;
const PIN = (letra: string, fondo: string, tinta: string) => `
<div style="display:grid;place-items:center;width:34px;height:34px;border-radius:12px;background:${fondo};color:${tinta};
 font:800 13px/1 Sora,system-ui;box-shadow:0 6px 14px rgba(0,0,0,.28);border:2px solid #fff">${letra}</div>`;

function esDemo() { try { return document.cookie.split('; ').some((c) => c === 'rideme_demo=1'); } catch { return false; } }

export function MapView({
  center = { lat: 20.9674, lng: -89.5926 }, zoom = 14, drivers = [], userLocation, driverLocation,
  origin, destination, className = 'w-full h-full', showGpsButton = true, onRuta, desdeAuto = false, gpsArriba = false, tapaAbajo = 110,
}: MapViewProps) {
  const { location, requestPermission, isLoading } = useGeolocation({ watch: true });
  const caja = useRef<HTMLDivElement>(null);
  const mapa = useRef<any>(null);
  const gl = useRef<any>(null);
  const marcas = useRef<any[]>([]);
  const auto = useRef<{ m: any; lng: number; lat: number; rumbo: number; raf: number } | null>(null);
  const fantasmas = useRef<{ m: any; lng: number; lat: number; rumbo: number }[]>([]);
  const [listo, setListo] = useState(false);
  const [sinGL, setSinGL] = useState(false);
  // El botón de ubicarte solo aparece cuando moviste el mapa lejos de ti (o falta el permiso de GPS).
  const [lejos, setLejos] = useState(false);
  const focoRef = useRef<LngLat | null>(null);

  const gps = location ? { lat: location.latitude, lng: location.longitude } : null;
  const foco = gps || userLocation || origin || center;
  focoRef.current = gps || userLocation || null;

  // Arranque del mapa
  useEffect(() => {
    let vivo = true;
    (async () => {
      if (!TOKEN || !caja.current) { setSinGL(true); return; }
      try {
        const mod = await import('mapbox-gl'); const mapboxgl: any = (mod as any).default ?? mod;
        if (!vivo || !caja.current) return;
        if (typeof mapboxgl.supported === 'function' && !mapboxgl.supported()) { setSinGL(true); return; }
        mapboxgl.accessToken = TOKEN; gl.current = mapboxgl;
        const m = new mapboxgl.Map({ container: caja.current, style: ESTILO, center: [foco.lng, foco.lat], zoom, attributionControl: false, pitchWithRotate: false });
        mapa.current = m;
        // Si la hoja de abajo se abre o se cierra, el mapa se reacomoda sin dejar huecos.
        try { const ro = new ResizeObserver(() => { try { m.resize(); } catch {} }); if (caja.current) ro.observe(caja.current); (m as any).__ro = ro; } catch {}
        m.on('load', () => {
          if (!vivo) return;
          m.addSource('ruta', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
          m.addLayer({ id: 'ruta-borde', type: 'line', source: 'ruta', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#0B1100', 'line-width': 9, 'line-opacity': 0.9 } });
          m.addLayer({ id: 'ruta-linea', type: 'line', source: 'ruta', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#C6F432', 'line-width': 5 } });
          setListo(true);
        });
        m.on('moveend', (ev: any) => {
          if (!ev?.originalEvent) return; // solo cuando la persona arrastró el mapa
          const f = focoRef.current; if (!f) return;
          const c = m.getCenter();
          const dx = (c.lng - f.lng) * 111320 * Math.cos(f.lat * Math.PI / 180), dy = (c.lat - f.lat) * 110540;
          setLejos(Math.hypot(dx, dy) > 250);
        });
        m.on('error', () => {});
      } catch { setSinGL(true); }
    })();
    return () => { vivo = false; try { mapa.current?.__ro?.disconnect(); mapa.current?.remove(); } catch {} mapa.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Marcas: yo, origen, destino, conductor asignado y autos cercanos
  useEffect(() => {
    const m = mapa.current, mb = gl.current;
    if (!listo || !m || !mb) return;
    marcas.current.forEach((x) => x.remove()); marcas.current = [];
    const poner = (html: string, p: LngLat, rot = 0) => {
      const el = document.createElement('div'); el.innerHTML = html; el.style.transform = `rotate(${rot}deg)`;
      const mk = new mb.Marker({ element: el, rotationAlignment: 'map' }).setLngLat([p.lng, p.lat]).addTo(m); marcas.current.push(mk); return mk;
    };
    if (!origin) { const el = document.createElement('div'); el.className = 'rm-me'; marcas.current.push(new mb.Marker({ element: el }).setLngLat([foco.lng, foco.lat]).addTo(m)); }
    if (origin && !desdeAuto) poner(PIN('A', '#0B1100', '#C6F432'), origin);
    if (destination) poner(PIN('B', '#C6F432', '#0B1100'), destination);
    drivers.slice(0, 25).forEach((d) => poner(`<div class="rm-car">${AUTO()}</div>`, { lat: d.latitude, lng: d.longitude }, d.heading ?? 0));
    if (!origin && !destination) m.easeTo({ center: [foco.lng, foco.lat], duration: 600 });
  }, [listo, foco.lat, foco.lng, origin?.lat, origin?.lng, destination?.lat, destination?.lng, drivers, desdeAuto]);

  // Auto asignado: un solo coche que se desliza a su nueva posición y gira hacia donde avanza (no brinca).
  useEffect(() => {
    const m = mapa.current, mb = gl.current;
    if (!listo || !m || !mb) return;
    if (!driverLocation) { if (auto.current) { cancelAnimationFrame(auto.current.raf); auto.current.m.remove(); auto.current = null; } return; }
    const to = driverLocation;
    if (!auto.current) {
      const el = document.createElement('div'); el.className = 'rm-car'; el.innerHTML = AUTO();
      const mk = new mb.Marker({ element: el, rotationAlignment: 'map' }).setLngLat([to.lng, to.lat]).addTo(m);
      auto.current = { m: mk, lng: to.lng, lat: to.lat, rumbo: 0, raf: 0 };
      return;
    }
    const a = auto.current; cancelAnimationFrame(a.raf);
    const de = { lng: a.lng, lat: a.lat };
    const dLat = to.lat - de.lat, dLng = (to.lng - de.lng) * Math.cos((de.lat * Math.PI) / 180);
    if (Math.hypot(dLat, dLng) * 111000 > 4) a.rumbo = (Math.atan2(dLng, dLat) * 180) / Math.PI;
    a.m.setRotation(a.rumbo);
    const t0 = performance.now(), dur = 1400;
    const paso = (t: number) => {
      const k = Math.min(1, (t - t0) / dur), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      a.lng = de.lng + (to.lng - de.lng) * e; a.lat = de.lat + (to.lat - de.lat) * e;
      a.m.setLngLat([a.lng, a.lat]);
      if (k < 1) a.raf = requestAnimationFrame(paso);
    };
    a.raf = requestAnimationFrame(paso);
  }, [listo, driverLocation?.lat, driverLocation?.lng]);
  useEffect(() => () => { if (auto.current) { cancelAnimationFrame(auto.current.raf); auto.current = null; } }, []);

  // Ruta A → B
  useEffect(() => {
    const m = mapa.current;
    if (!listo || !m) return;
    const src = m.getSource('ruta');
    if (!origin || !destination) { src?.setData({ type: 'FeatureCollection', features: [] }); onRuta?.(null); return; }
    let vivo = true;
    trazarRuta(origin, destination).then((r) => {
      if (!vivo) return;
      const linea = r?.linea ?? [[origin.lng, origin.lat], [destination.lng, destination.lat]];
      src?.setData({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: linea } });
      const b = linea.reduce((acc: number[], [x, y]) => [Math.min(acc[0], x), Math.min(acc[1], y), Math.max(acc[2], x), Math.max(acc[3], y)], [180, 90, -180, -90]);
      m.fitBounds([[b[0], b[1]], [b[2], b[3]]], { padding: { top: 140, bottom: tapaAbajo, left: 56, right: 56 }, duration: 800, maxZoom: 15.5 });
      onRuta?.(r ? { km: r.km, min: r.min } : null);
    });
    return () => { vivo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listo, origin?.lat, origin?.lng, destination?.lat, destination?.lng]);

  // Demostración: autos circulando cerca cuando no hay conductores reales
  useEffect(() => {
    const m = mapa.current, mb = gl.current;
    fantasmas.current.forEach((f) => f.m.remove()); fantasmas.current = [];
    if (!listo || !m || !mb || drivers.length || driverLocation || !esDemo()) return;
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2, r = 0.004 + (i % 3) * 0.0028;
      const p = { lng: foco.lng + Math.cos(a) * r, lat: foco.lat + Math.sin(a) * r * 0.9 };
      const rumbo = Math.floor(Math.random() * 4) * 90;
      const el = document.createElement('div'); el.className = 'rm-car'; el.innerHTML = AUTO();
      const mk = new mb.Marker({ element: el, rotation: rumbo, rotationAlignment: 'map' }).setLngLat([p.lng, p.lat]).addTo(m);
      fantasmas.current.push({ m: mk, ...p, rumbo });
    }
    const t = setInterval(() => {
      fantasmas.current.forEach((f) => {
        if (Math.random() < 0.12) f.rumbo = (f.rumbo + (Math.random() < 0.5 ? 90 : -90) + 360) % 360;
        const rad = (f.rumbo * Math.PI) / 180, paso = 0.00018;
        f.lng += Math.sin(rad) * paso; f.lat += Math.cos(rad) * paso * 0.9;
        f.m.setLngLat([f.lng, f.lat]); f.m.setRotation(f.rumbo);
      });
    }, 900);
    return () => clearInterval(t);
  }, [listo, foco.lat, foco.lng, drivers.length, driverLocation?.lat]);

  const estatica = sinGL && TOKEN
    ? `https://api.mapbox.com/styles/v1/mapbox/dark-v11/static/${[
        origin && `pin-l-a+0b1100(${origin.lng.toFixed(5)},${origin.lat.toFixed(5)})`,
        destination && `pin-l-b+c6f432(${destination.lng.toFixed(5)},${destination.lat.toFixed(5)})`,
        ...drivers.slice(0, 10).map((d) => `pin-s-car+c6f432(${d.longitude.toFixed(5)},${d.latitude.toFixed(5)})`),
        !origin && `pin-s+0b1100(${foco.lng.toFixed(5)},${foco.lat.toFixed(5)})`,
      ].filter(Boolean).join(',')}/${origin && destination ? 'auto' : `${foco.lng.toFixed(5)},${foco.lat.toFixed(5)},${zoom},0`}/600x500@2x?access_token=${TOKEN}&logo=false&attribution=false&padding=60`
    : null;

  return (
    <div className={`relative overflow-hidden ${className}`} style={{ background: '#0B0D0A' }}>
      {estatica
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={estatica} alt="Mapa" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
        : <div ref={caja} style={{ position: 'absolute', inset: 0 }} />}

      {showGpsButton && (!gps || lejos) && (
        <button onClick={() => { const f = focoRef.current; if (f && mapa.current) { mapa.current.easeTo({ center: [f.lng, f.lat], duration: 600 }); setLejos(false); } else requestPermission(); }} aria-label="Centrar en mi ubicación" className="rm-orb"
          style={gpsArriba ? { position: 'absolute', top: 'calc(env(safe-area-inset-top) + 78px)', right: 16, width: 44, height: 44, zIndex: 2 } : { position: 'absolute', bottom: 80, right: 14, width: 46, height: 46, zIndex: 2 }}>
          <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke={gps ? '#E4FF4A' : '#F2F5EE'} strokeWidth="2.2"
            style={isLoading ? { animation: 'spin 1s linear infinite' } : undefined}>
            <circle cx="12" cy="12" r="3.2" /><path d="M12 2v3.5M12 18.5V22M2 12h3.5M18.5 12H22" />
          </svg>
        </button>
      )}

      <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: 56, zIndex: 1,
        background: 'linear-gradient(to top, var(--bg, #000000), transparent)', pointerEvents: 'none' }} />
      <style dangerouslySetInnerHTML={{ __html: `@keyframes spin { to { transform: rotate(360deg); } }` }} />
    </div>
  );
}
