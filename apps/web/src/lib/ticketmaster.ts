// Aliado: Ticketmaster (Discovery API). Eventos reales con su liga oficial de compra.
import { kmEntre } from './viator';

export type Evento = { id: string; nombre: string; fecha?: string; hora?: string; lugar?: string; ciudad?: string; foto?: string; url: string; desde?: number; moneda?: string; km?: number; tipo?: string };
const API = 'https://app.ticketmaster.com/discovery/v2/events.json';

function mapa(e: any, c?: { lat: number; lng: number }): Evento {
  const v = e?._embedded?.venues?.[0];
  const img = (e.images || []).filter((i: any) => i.ratio === '16_9' && i.width >= 500).sort((a: any, b: any) => a.width - b.width)[0] || e.images?.[0];
  const loc = v?.location ? { lat: Number(v.location.latitude), lng: Number(v.location.longitude) } : null;
  return {
    id: e.id, nombre: e.name, fecha: e.dates?.start?.localDate, hora: e.dates?.start?.localTime?.slice(0, 5),
    lugar: v?.name, ciudad: v?.city?.name, foto: img?.url, url: e.url,
    desde: e.priceRanges?.[0]?.min, moneda: e.priceRanges?.[0]?.currency,
    km: c && loc && !isNaN(loc.lat) ? Math.round(kmEntre(c, loc)) : undefined,
    tipo: e.classifications?.[0]?.segment?.name,
  };
}

/** Eventos cerca de un punto; si no hay en el radio, devuelve los de todo México (marcado con nacional=true). */
export async function eventos(c: { lat: number; lng: number }, radioKm: number, q = '', fechas?: { desde?: string; hasta?: string }, pagina = 0) {
  const k = process.env.TICKETMASTER_API_KEY;
  if (!k) return { total: 0, nacional: false, eventos: [] as Evento[] };
  const base = new URLSearchParams({ apikey: k, size: '24', page: String(pagina), sort: 'date,asc', locale: '*' });
  if (q.trim()) base.set('keyword', q.trim());
  const ok = (x?: string) => (x && /^\d{4}-\d{2}-\d{2}$/.test(x) ? x : '');
  if (ok(fechas?.desde)) base.set('startDateTime', `${ok(fechas?.desde)}T00:00:00Z`);
  if (ok(fechas?.hasta)) base.set('endDateTime', `${ok(fechas?.hasta)}T23:59:59Z`);
  const pedir = async (extra: Record<string, string>) => {
    const u = new URLSearchParams(base); for (const [a, b] of Object.entries(extra)) u.set(a, b);
    const r = await fetch(`${API}?${u}`, { signal: AbortSignal.timeout(10000), next: { revalidate: 900 } }).catch(() => null);
    return r?.ok ? r.json().catch(() => null) : null;
  };
  let j: any = await pedir({ latlong: `${c.lat},${c.lng}`, radius: String(Math.max(5, Math.round(radioKm))), unit: 'km' });
  let nacional = false;
  if (!j?.page?.totalElements) { j = await pedir({ countryCode: 'MX', size: '120', sort: 'relevance,desc' }); nacional = true; }
  const buenos = new Set(['Music', 'Sports', 'Arts & Theatre', 'Family']);
  const vistos = new Set<string>();
  const lista = ((j?._embedded?.events || []) as any[])
    .filter((e) => buenos.has(e.classifications?.[0]?.segment?.name))
    .filter((e) => { const k = e._embedded?.attractions?.[0]?.id || String(e.name).toLowerCase().replace(/^abono[^]*?(?=tecate|$)/, '').replace(/\s*[-–|:].*$/, '').trim(); if (vistos.has(k)) return false; vistos.add(k); return true; })
    .slice(0, 24).map((e) => mapa(e, c));
  return { total: Number(j?.page?.totalElements) || 0, nacional, eventos: lista as Evento[] };
}
