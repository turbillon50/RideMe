// Aliados: experiencias de Viator (programa de afiliados, liga con pid/mcid = comisión para RideMe).
// Regla de Luis (9-dic-2026): NO se muestra el catálogo completo. El admin busca por zona y radio,
// escoge a mano y solo lo curado (activo) llega al chat y al cajón de Aliados.
import { getDb } from './db';

export type Tour = { codigo?: string; titulo: string; precio?: number; calificacion?: number; resenas?: number; duracion?: string; foto?: string; url: string; destino?: string; lat?: number; lng?: number; km?: number };
type Destino = { id: string; nombre: string; lat: number; lng: number; tipo?: string };

const API = 'https://api.viator.com/partner';
let destinosCache: { t: number; v: Destino[] } | null = null;

function cabeceras(k: string) {
  return { 'exp-api-key': k, Accept: 'application/json;version=2.0', 'Accept-Language': 'es-ES', 'Content-Type': 'application/json' };
}
export function kmEntre(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371, r = Math.PI / 180;
  const dLat = (b.lat - a.lat) * r, dLng = (b.lng - a.lng) * r;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}
function duracion(p: any): string | undefined {
  const m = p?.duration?.fixedDurationInMinutes ?? p?.duration?.variableDurationFromMinutes;
  if (!m) return undefined;
  if (m < 60) return `${m} min`;
  const h = m / 60;
  return h >= 24 ? `${Math.round(h / 24)} día${h >= 48 ? 's' : ''}` : `${Number.isInteger(h) ? h : h.toFixed(1)} h`;
}
function foto(p: any): string | undefined {
  const img = (p?.images || []).find((i: any) => i.isCover) || p?.images?.[0];
  const v = (img?.variants || []).filter((x: any) => x.width >= 360).sort((a: any, b: any) => a.width - b.width)[0] || img?.variants?.slice(-1)[0];
  return v?.url;
}

async function destinos(k: string): Promise<Destino[]> {
  if (destinosCache && Date.now() - destinosCache.t < 24 * 3600_000) return destinosCache.v;
  const r = await fetch(`${API}/destinations`, { headers: cabeceras(k), signal: AbortSignal.timeout(15000) });
  const d: any = await r.json();
  const v: Destino[] = (d?.destinations || [])
    .filter((x: any) => x?.center?.latitude != null)
    .map((x: any) => ({ id: String(x.destinationId), nombre: x.name, lat: x.center.latitude, lng: x.center.longitude, tipo: x.type }));
  destinosCache = { t: Date.now(), v };
  return v;
}

/** Para el admin: catálogo de Viator alrededor de un punto, dentro de un radio. No guarda nada. */
export async function buscarCatalogo(c: { lat: number; lng: number }, radioKm: number, q: string) {
  const k = process.env.VIATOR_API_KEY;
  if (!k) throw new Error('Falta VIATOR_API_KEY');
  const todos = await destinos(k);
  const cerca = todos
    .filter((d) => d.tipo !== 'COUNTRY' && d.tipo !== 'REGION')
    .map((d) => ({ ...d, km: kmEntre(c, d) }))
    .filter((d) => d.km <= radioKm)
    .sort((a, b) => a.km - b.km)
    .slice(0, 4);
  const salida: Tour[] = [];
  const vistos = new Set<string>();
  for (const d of cerca) {
    const termino = q.trim();
    const r = termino
      ? await fetch(`${API}/search/freetext`, { method: 'POST', headers: cabeceras(k), signal: AbortSignal.timeout(12000),
          body: JSON.stringify({ searchTerm: termino, currency: 'MXN', productFiltering: { destination: d.id }, searchTypes: [{ searchType: 'PRODUCTS', pagination: { start: 1, count: 30 } }] }) })
      : await fetch(`${API}/products/search`, { method: 'POST', headers: cabeceras(k), signal: AbortSignal.timeout(12000),
          body: JSON.stringify({ filtering: { destination: d.id }, sorting: { sort: 'TRAVELER_RATING', order: 'DESCENDING' }, pagination: { start: 1, count: 30 }, currency: 'MXN' }) });
    const j: any = r.ok ? await r.json().catch(() => null) : null;
    const lista: any[] = termino ? j?.products?.results || [] : j?.products || [];
    for (const p of lista) {
      if (!p?.productCode || !p?.productUrl || vistos.has(p.productCode)) continue;
      vistos.add(p.productCode);
      salida.push({
        codigo: p.productCode, titulo: String(p.title).slice(0, 140),
        precio: p?.pricing?.summary?.fromPrice ? Math.round(p.pricing.summary.fromPrice) : undefined,
        calificacion: p?.reviews?.combinedAverageRating || undefined, resenas: p?.reviews?.totalReviews || undefined,
        duracion: duracion(p), foto: foto(p), url: p.productUrl, destino: d.nombre, lat: d.lat, lng: d.lng, km: Math.round(d.km),
      });
    }
  }
  return { destinos: cerca.map((d) => ({ nombre: d.nombre, km: Math.round(d.km) })), tours: salida };
}

export async function esquema() {
  const sql = getDb();
  await sql`CREATE TABLE IF NOT EXISTS aliados_experiencias (
    codigo TEXT PRIMARY KEY, proveedor TEXT NOT NULL DEFAULT 'viator', titulo TEXT NOT NULL, precio INTEGER,
    calificacion REAL, resenas INTEGER, duracion TEXT, foto TEXT, url TEXT NOT NULL, destino TEXT,
    lat DOUBLE PRECISION, lng DOUBLE PRECISION, activo BOOLEAN NOT NULL DEFAULT true, orden INTEGER NOT NULL DEFAULT 0,
    creado TIMESTAMPTZ NOT NULL DEFAULT now())`;
  return sql;
}

/** Lo curado a mano, cerca de la persona. Es lo único que ve el público. */
export async function curadosCerca(c: { lat: number; lng: number }, radioKm = 120, q = ''): Promise<Tour[]> {
  if (!process.env.DATABASE_URL) return [];
  const sql = await esquema();
  const filas = (await sql`SELECT codigo, titulo, precio, calificacion, resenas, duracion, foto, url, destino, lat, lng, orden
    FROM aliados_experiencias WHERE activo ORDER BY orden ASC, calificacion DESC NULLS LAST LIMIT 200`) as any[];
  const palabras = q.toLowerCase().split(/\s+/).filter((w) => w.length > 3);
  return filas
    .map((f) => ({ ...f, km: f.lat != null ? Math.round(kmEntre(c, { lat: f.lat, lng: f.lng })) : undefined }))
    .filter((f) => f.km == null || f.km <= radioKm)
    .map((f) => ({ ...f, peso: palabras.filter((w) => f.titulo.toLowerCase().includes(w)).length }))
    .sort((a, b) => b.peso - a.peso || a.orden - b.orden)
    .slice(0, 8)
    .map(({ peso, orden, ...t }) => t as Tour);
}
