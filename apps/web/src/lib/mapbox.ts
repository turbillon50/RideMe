// Geocodificación y rutas con Mapbox (token público). Vulcano, 7-dic-2026.
export type LngLat = { lat: number; lng: number };
const TOKEN = process.env.NEXT_PUBLIC_MAPBOX_TOKEN ?? '';
// Zona de operación: Mérida y alrededores (Progreso, Umán, Kanasí, aeropuerto). Cambiar aquí para otra ciudad.
const ZONA = '-90.05,20.70,-89.35,21.35';

export async function geocodificar(texto: string, cerca: LngLat): Promise<LngLat | null> {
  const q = texto.trim();
  if (q.length < 3 || !TOKEN) return null;
  const url = `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(q)}.json?country=mx&language=es&limit=1&bbox=${ZONA}&types=poi,address,neighborhood,locality,place&proximity=${cerca.lng},${cerca.lat}&access_token=${TOKEN}`;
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
