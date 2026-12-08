// Geocodificación y rutas con Mapbox (token público). Vulcano, 7-dic-2026.
export type LngLat = { lat: number; lng: number };
const TOKEN = process.env.NEXT_PUBLIC_MAPBOX_TOKEN ?? '';
// Zona de operación (referencia): Mérida y alrededores. La búsqueda cubre todo México con prioridad a lo cercano (Progreso, Umán, Kanasí, aeropuerto). Cambiar aquí para otra ciudad.
const ZONA = '-90.05,20.70,-89.35,21.35';

export async function geocodificar(texto: string, cerca: LngLat): Promise<LngLat | null> {
  const q = texto.trim();
  if (q.length < 3 || !TOKEN) return null;
  // Search Box API (8-dic-2026): encuentra lugares por nombre (aeropuerto, plazas, hospitales) mucho mejor que el geocoder clásico.
  const sb = `https://api.mapbox.com/search/searchbox/v1/forward?q=${encodeURIComponent(q)}&country=mx&language=es&limit=1&proximity=${cerca.lng},${cerca.lat}&access_token=${TOKEN}`;
  try {
    const d = await fetch(sb).then(r => r.json());
    const c = d?.features?.[0]?.geometry?.coordinates;
    if (Array.isArray(c)) return { lng: c[0], lat: c[1] };
  } catch {}
  const url = `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(q)}.json?country=mx&language=es&limit=1&types=poi,address,neighborhood,locality,place&proximity=${cerca.lng},${cerca.lat}&access_token=${TOKEN}`;
  try {
    const r = await fetch(url); const d = await r.json();
    const c = d?.features?.[0]?.center;
    return Array.isArray(c) ? { lng: c[0], lat: c[1] } : null;
  } catch { return null; }
}

export type Ruta = { linea: [number, number][]; km: number; min: number };
export async function trazarRuta(a: LngLat, b: LngLat): Promise<Ruta | null> {
  if (!TOKEN) return null;
  const url = `https://api.mapbox.com/directions/v5/mapbox/driving/${a.lng},${a.lat};${b.lng},${b.lat}?geometries=geojson&overview=full&language=es&access_token=${TOKEN}`;
  try {
    const r = await fetch(url); const d = await r.json();
    const ruta = d?.routes?.[0];
    if (!ruta) return null;
    return { linea: ruta.geometry.coordinates, km: ruta.distance / 1000, min: ruta.duration / 60 };
  } catch { return null; }
}

export type Sugerencia = { id: string; nombre: string; direccion: string; lat: number; lng: number };
/** Sugerencias mientras escribe (Search Box API, dentro de la zona de operación). */
export async function sugerir(texto: string, cerca: LngLat): Promise<Sugerencia[]> {
  const q = texto.trim();
  if (q.length < 3 || !TOKEN) return [];
  const url = `https://api.mapbox.com/search/searchbox/v1/forward?q=${encodeURIComponent(q)}&country=mx&language=es&limit=6&proximity=${cerca.lng},${cerca.lat}&access_token=${TOKEN}`;
  try {
    const d = await fetch(url).then(r => r.json());
    return (d?.features || []).map((f: any, i: number) => ({
      id: f.properties?.mapbox_id || String(i),
      nombre: f.properties?.name || f.properties?.full_address || q,
      direccion: f.properties?.full_address || f.properties?.place_formatted || '',
      lng: f.geometry.coordinates[0], lat: f.geometry.coordinates[1],
    }));
  } catch { return []; }
}
