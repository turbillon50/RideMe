// Cliente del buscador de lugares (mezcla de fuentes en /api/lugares).
import type { Lugar } from './lugares-motor';
export type { Lugar };
export type LngLat = { lat: number; lng: number };

let sesion = '';
const nuevaSesion = () => { sesion = (globalThis.crypto?.randomUUID?.() || String(Math.random()).slice(2)); return sesion; };

export async function buscarLugares(q: string, cerca: LngLat, senal?: AbortSignal): Promise<Lugar[]> {
  if (!sesion) nuevaSesion();
  const r = await fetch(`/api/lugares?q=${encodeURIComponent(q)}&lat=${cerca.lat}&lng=${cerca.lng}&s=${sesion}`, { signal: senal });
  const d = await r.json();
  return d.lugares || [];
}

/** Completa coordenadas si el lugar vino de Google (solo trae id) y cierra la sesión de búsqueda. */
export async function fijarLugar(l: Lugar): Promise<Lugar | null> {
  const s = sesion; nuevaSesion();
  if (l.lat != null && l.lng != null) return l;
  if (!l.placeId) return null;
  const r = await fetch(`/api/lugares/detalle?id=${encodeURIComponent(l.placeId)}&s=${s}`);
  if (!r.ok) return null;
  const d = await r.json();
  return { ...l, lat: d.lat, lng: d.lng, direccion: l.direccion || d.direccion };
}

export function miUbicacion(): Promise<LngLat> {
  return new Promise((ok, mal) => {
    if (!('geolocation' in navigator)) return mal(new Error('sin gps'));
    navigator.geolocation.getCurrentPosition((p) => ok({ lat: p.coords.latitude, lng: p.coords.longitude }), mal, { enableHighAccuracy: true, timeout: 9000, maximumAge: 20000 });
  });
}

export async function puntoEnCalle(c: LngLat): Promise<{ nombre: string; direccion: string; lat?: number; lng?: number; pegado?: boolean }> {
  try { const r = await fetch(`/api/lugares/aqui?lat=${c.lat}&lng=${c.lng}&pegar=1`); return await r.json(); } catch { return { nombre: 'Punto en el mapa', direccion: '' }; }
}
export async function nombreDeAqui(c: LngLat): Promise<{ nombre: string; direccion: string }> {
  try { const r = await fetch(`/api/lugares/aqui?lat=${c.lat}&lng=${c.lng}`); return await r.json(); } catch { return { nombre: 'Mi ubicación', direccion: '' }; }
}
