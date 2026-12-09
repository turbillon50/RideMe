// Tours y actividades de Viator (programa de afiliados). La URL que regresa la API ya trae pid/mcid,
// así que cada reserva que salga de aquí paga comisión a RideMe. Viator cobra y reembolsa; nosotros solo enlazamos.
export type Tour = { titulo: string; precio?: number; calificacion?: number; resenas?: number; duracion?: string; foto?: string; url: string };

const API = 'https://api.viator.com/partner';
const DESTINOS = [
  { id: '5195', nombre: 'Mérida', lat: 20.9674, lng: -89.5926 },
  { id: '631', nombre: 'Cancún', lat: 21.1619, lng: -86.8515 },
  { id: '5501', nombre: 'Playa del Carmen', lat: 20.6296, lng: -87.0739 },
  { id: '23012', nombre: 'Tulum', lat: 20.2114, lng: -87.4654 },
  { id: '628', nombre: 'Ciudad de México', lat: 19.4326, lng: -99.1332 },
];
const cache = new Map<string, { t: number; v: Tour[] }>();

function destinoCercano(c: { lat: number; lng: number }) {
  let mejor = DESTINOS[0], d = Infinity;
  for (const x of DESTINOS) {
    const dd = (x.lat - c.lat) ** 2 + (x.lng - c.lng) ** 2;
    if (dd < d) { d = dd; mejor = x; }
  }
  return mejor;
}

function cabeceras(k: string) {
  return { 'exp-api-key': k, Accept: 'application/json;version=2.0', 'Accept-Language': 'es-ES', 'Content-Type': 'application/json' };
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

function mapear(p: any): Tour | null {
  const url = p?.productUrl;
  if (!url || !p?.title) return null;
  return {
    titulo: String(p.title).slice(0, 110),
    precio: p?.pricing?.summary?.fromPrice ? Math.round(p.pricing.summary.fromPrice) : undefined,
    calificacion: p?.reviews?.combinedAverageRating || undefined,
    resenas: p?.reviews?.totalReviews || undefined,
    duracion: duracion(p),
    foto: foto(p),
    url,
  };
}

export async function tours(q: string, c: { lat: number; lng: number }): Promise<{ destino: string; tours: Tour[] } | null> {
  const k = process.env.VIATOR_API_KEY;
  if (!k) return null;
  const dest = destinoCercano(c);
  const clave = `${dest.id}|${q.toLowerCase().trim()}`;
  const hit = cache.get(clave);
  if (hit && Date.now() - hit.t < 30 * 60_000) return { destino: dest.nombre, tours: hit.v };
  let lista: any[] = [];
  const termino = q.trim();
  if (termino && !/^(tours?|actividades?|qu[eé] hacer|paseos?)$/i.test(termino)) {
    const r = await fetch(`${API}/search/freetext`, {
      method: 'POST', headers: cabeceras(k), signal: AbortSignal.timeout(9000),
      body: JSON.stringify({ searchTerm: `${termino} ${dest.nombre}`, currency: 'MXN', productFiltering: { destination: dest.id },
        searchTypes: [{ searchType: 'PRODUCTS', pagination: { start: 1, count: 8 } }] }),
    }).catch(() => null);
    const d: any = r && r.ok ? await r.json().catch(() => null) : null;
    lista = d?.products?.results || [];
  }
  if (!lista.length) {
    const r = await fetch(`${API}/products/search`, {
      method: 'POST', headers: cabeceras(k), signal: AbortSignal.timeout(9000),
      body: JSON.stringify({ filtering: { destination: dest.id, rating: { from: 4 } }, sorting: { sort: 'TRAVELER_RATING', order: 'DESCENDING' },
        pagination: { start: 1, count: 8 }, currency: 'MXN' }),
    }).catch(() => null);
    const d: any = r && r.ok ? await r.json().catch(() => null) : null;
    lista = d?.products || [];
  }
  const nota = (t: Tour) => (t.calificacion ? t.calificacion * Math.log10(10 + (t.resenas || 0)) : 0);
  const v = (lista.map(mapear).filter(Boolean) as Tour[]).sort((a, b) => nota(b) - nota(a)).slice(0, 6);
  cache.set(clave, { t: Date.now(), v });
  return { destino: dest.nombre, tours: v };
}
