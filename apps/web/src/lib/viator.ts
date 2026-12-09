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
export async function buscarCatalogo(c: { lat: number; lng: number }, radioKm: number, q: string, fechas?: { desde?: string; hasta?: string }) {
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
  const okF = (x?: string) => (x && /^\d{4}-\d{2}-\d{2}$/.test(x) ? x : undefined);
  const desde = okF(fechas?.desde), hasta = okF(fechas?.hasta) || desde;
  const vistos = new Set<string>();
  for (const d of cerca) {
    const termino = q.trim();
    const r = termino
      ? await fetch(`${API}/search/freetext`, { method: 'POST', headers: cabeceras(k), signal: AbortSignal.timeout(12000),
          body: JSON.stringify({ searchTerm: termino, currency: 'MXN', productFiltering: { destination: d.id, ...(desde ? { dateRange: { from: desde, to: hasta } } : {}) }, searchTypes: [{ searchType: 'PRODUCTS', pagination: { start: 1, count: 30 } }] }) })
      : await fetch(`${API}/products/search`, { method: 'POST', headers: cabeceras(k), signal: AbortSignal.timeout(12000),
          body: JSON.stringify({ filtering: { destination: d.id, ...(desde ? { startDate: desde, endDate: hasta } : {}) }, sorting: { sort: 'TRAVELER_RATING', order: 'DESCENDING' }, pagination: { start: 1, count: 30 }, currency: 'MXN' }) });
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

/** Curaduría asistida: Nemotron (NVIDIA, gratis) lee el catálogo y propone las mejores para un pasajero de RideMe. */
export async function recomendarIA(tours: Tour[], contexto: string): Promise<{ codigo: string; motivo: string }[]> {
  const k = process.env.NVIDIA_API_KEY;
  if (!k || !tours.length) return [];
  const lista = tours.slice(0, 60).map((t) => ({ c: t.codigo, t: t.titulo, cal: t.calificacion ? +t.calificacion.toFixed(1) : null, n: t.resenas || 0, p: t.precio || null, d: t.duracion || null }));
  const r = await fetch('https://integrate.api.nvidia.com/v1/chat/completions', {
    method: 'POST', signal: AbortSignal.timeout(35000),
    headers: { authorization: `Bearer ${k}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      model: process.env.NVIDIA_MODELO || 'nvidia/nemotron-3.5-super-vl-120b-a12b', temperature: 0.2, max_tokens: 3000, chat_template_kwargs: { enable_thinking: false },
      messages: [
        { role: 'system', content: 'detailed thinking off\nEres curador de experiencias para RideMe, app de viajes en México. Escoge las mejores experiencias para recomendar a pasajeros: muy bien calificadas con muchas reseñas, variedad (no repitas el mismo tipo), buen precio para lo que ofrecen, que valga la pena llegar en auto. Descarta lo repetido o dudoso. Responde SOLO JSON: {"elegidas":[{"c":"<código>","m":"<motivo corto en español, máx 12 palabras>"}]} con 6 a 10 elegidas.' },
        { role: 'user', content: `${contexto}\n\nCatálogo:\n${JSON.stringify(lista)}` },
      ],
    }),
  });
  const d: any = await r.json().catch(() => null);
  const txt: string = d?.choices?.[0]?.message?.content || '';
  const m = txt.match(/\{[\s\S]*\}/);
  const validos = new Set(tours.map((t) => t.codigo));
  let elegidas: { c: string; m: string }[] = [];
  try { elegidas = JSON.parse(m ? m[0] : txt).elegidas || []; }
  catch { // respuesta cortada: rescata los pares completos
    for (const x of txt.matchAll(/"c"\s*:\s*"([^"]+)"\s*,\s*"m"\s*:\s*"([^"]*)"/g)) elegidas.push({ c: x[1], m: x[2] });
  }
  return elegidas.filter((e) => validos.has(e.c)).map((e) => ({ codigo: e.c, motivo: String(e.m || '').slice(0, 120) }));
}

/** Volumen real de Viator cerca de un punto: cuántas experiencias hay en los destinos dentro del radio. */
export async function volumenViator(c: { lat: number; lng: number }, radioKm: number) {
  const k = process.env.VIATOR_API_KEY;
  if (!k) return { total: 0, destinos: [] as { nombre: string; km: number; total: number }[] };
  const todos = await destinos(k);
  const cerca = todos.filter((d) => d.tipo !== 'COUNTRY' && d.tipo !== 'REGION')
    .map((d) => ({ ...d, km: kmEntre(c, d) })).filter((d) => d.km <= radioKm).sort((a, b) => a.km - b.km).slice(0, 6);
  const res = await Promise.all(cerca.map(async (d) => {
    const r = await fetch(`${API}/products/search`, { method: 'POST', headers: cabeceras(k), signal: AbortSignal.timeout(10000),
      body: JSON.stringify({ filtering: { destination: d.id }, pagination: { start: 1, count: 1 }, currency: 'MXN' }) }).catch(() => null);
    const j: any = r?.ok ? await r.json().catch(() => null) : null;
    return { nombre: d.nombre, km: Math.round(d.km), total: Number(j?.totalCount) || 0 };
  }));
  return { total: res.reduce((s, x) => s + x.total, 0), destinos: res };
}
