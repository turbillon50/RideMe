// Motor de lugares de RideMe (Luis 8-dic-2026): mezcla varias fuentes para que buscar se sienta como Uber.
// Mapbox Search Box + OpenStreetMap (Photon) siempre; Google Places (New) cuando exista GOOGLE_PLACES_KEY.
// Junta, quita repetidos (mismo nombre a menos de 150 m) y ordena por qué tan bien coincide y qué tan cerca está.
export type Tipo = 'aeropuerto' | 'plaza' | 'hospital' | 'escuela' | 'hotel' | 'comida' | 'transporte' | 'calle' | 'zona' | 'lugar';
export type Lugar = {
  id: string; nombre: string; direccion: string; lat?: number; lng?: number;
  tipo: Tipo; fuente: 'google' | 'mapbox' | 'osm'; km?: number; placeId?: string;
};

const MAPBOX = process.env.NEXT_PUBLIC_MAPBOX_TOKEN ?? process.env.MAPBOX_TOKEN ?? '';
const GOOGLE = process.env.GOOGLE_PLACES_KEY ?? '';

const quita = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
export function km(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371, dLat = ((b.lat - a.lat) * Math.PI) / 180, dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

function tipoDe(txt: string): Tipo {
  const t = quita(txt);
  if (/aeropuerto|airport|aerodrome/.test(t)) return 'aeropuerto';
  if (/hospital|clinic|clinica|doctors|pharmacy|farmacia|cruz roja|imss|issste/.test(t)) return 'hospital';
  if (/school|escuela|university|universidad|college|kindergarten|colegio|instituto/.test(t)) return 'escuela';
  if (/hotel|hostel|motel|guest house|lodging/.test(t)) return 'hotel';
  if (/restaurant|restaurante|cafe|fast food|bar|food|comida|taqueria|pub/.test(t)) return 'comida';
  if (/mall|plaza|shop|supermarket|department store|marketplace|mercado|tienda|walmart|liverpool|commercial/.test(t)) return 'plaza';
  if (/bus|station|estacion|terminal|ado|railway|tren|ferry/.test(t)) return 'transporte';
  if (/street|road|highway|calle|avenida|residential|primary|secondary|tertiary|address|direccion/.test(t)) return 'calle';
  if (/neighborhood|neighbourhood|locality|district|suburb|colonia|fraccionamiento|city|town|village|place|region/.test(t)) return 'zona';
  return 'lugar';
}

async function conTiempo<T>(p: Promise<T>, ms = 2200): Promise<T | null> {
  return Promise.race([p, new Promise<null>((r) => setTimeout(() => r(null), ms))]).catch(() => null);
}

async function deMapbox(q: string, c: { lat: number; lng: number }): Promise<Lugar[]> {
  if (!MAPBOX) return [];
  const u = `https://api.mapbox.com/search/searchbox/v1/forward?q=${encodeURIComponent(q)}&country=mx&language=es&limit=8&proximity=${c.lng},${c.lat}&access_token=${MAPBOX}`;
  const d: any = await fetch(u, { cache: 'no-store' }).then((r) => r.json());
  return (d?.features || []).map((f: any) => {
    const p = f.properties || {};
    return {
      id: 'm:' + (p.mapbox_id || f.id), nombre: p.name || p.full_address || q,
      direccion: p.full_address || p.place_formatted || '',
      lng: f.geometry.coordinates[0], lat: f.geometry.coordinates[1],
      tipo: tipoDe([p.feature_type, ...(p.poi_category || []), p.maki, p.name].filter(Boolean).join(' ')),
      fuente: 'mapbox' as const,
    };
  });
}

async function deOsm(q: string, c: { lat: number; lng: number }): Promise<Lugar[]> {
  const u = `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&lat=${c.lat}&lon=${c.lng}&limit=10&location_bias_scale=0.4`;
  const d: any = await fetch(u, { cache: 'no-store', headers: { 'User-Agent': 'RideMe/1.0 (rideme.ink)' } }).then((r) => r.json());
  return (d?.features || [])
    .filter((f: any) => f.properties?.countrycode === 'MX' && f.properties?.name)
    .map((f: any) => {
      const p = f.properties;
      const calle = [p.street, p.housenumber].filter(Boolean).join(' ');
      const dir = [calle, p.district || p.locality, p.city, p.state].filter(Boolean).join(', ');
      return {
        id: `o:${p.osm_type}${p.osm_id}`, nombre: p.name, direccion: dir,
        lng: f.geometry.coordinates[0], lat: f.geometry.coordinates[1],
        tipo: tipoDe(`${p.osm_key} ${p.osm_value} ${p.type} ${p.name}`), fuente: 'osm' as const,
      };
    });
}

async function deGoogle(q: string, c: { lat: number; lng: number }, sesion?: string): Promise<Lugar[]> {
  if (!GOOGLE) return [];
  const d: any = await fetch('https://places.googleapis.com/v1/places:autocomplete', {
    method: 'POST', cache: 'no-store',
    headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': GOOGLE },
    body: JSON.stringify({
      input: q, languageCode: 'es', regionCode: 'mx', includedRegionCodes: ['mx'],
      locationBias: { circle: { center: { latitude: c.lat, longitude: c.lng }, radius: 30000 } },
      origin: { latitude: c.lat, longitude: c.lng }, ...(sesion ? { sessionToken: sesion } : {}),
    }),
  }).then((r) => r.json());
  return (d?.suggestions || []).filter((s: any) => s.placePrediction).map((s: any) => {
    const p = s.placePrediction;
    return {
      id: 'g:' + p.placeId, placeId: p.placeId,
      nombre: p.structuredFormat?.mainText?.text || p.text?.text || q,
      direccion: p.structuredFormat?.secondaryText?.text || '',
      km: typeof p.distanceMeters === 'number' ? p.distanceMeters / 1000 : undefined,
      tipo: tipoDe((p.types || []).join(' ') + ' ' + (p.text?.text || '')), fuente: 'google' as const,
    };
  });
}

export async function detalleGoogle(placeId: string, sesion?: string) {
  if (!GOOGLE) return null;
  const d: any = await fetch(`https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}${sesion ? `?sessionToken=${encodeURIComponent(sesion)}` : ''}`, {
    cache: 'no-store', headers: { 'X-Goog-Api-Key': GOOGLE, 'X-Goog-FieldMask': 'location,formattedAddress,displayName' },
  }).then((r) => r.json());
  if (!d?.location) return null;
  return { lat: d.location.latitude, lng: d.location.longitude, direccion: d.formattedAddress || '', nombre: d.displayName?.text || '' };
}

function puntaje(l: Lugar, q: string) {
  const n = quita(l.nombre), t = quita(q);
  let s = 0;
  if (n === t) s += 60; else if (n.startsWith(t)) s += 45; else if (n.includes(t)) s += 30;
  else { const ws = t.split(' ').filter(Boolean); s += 25 * (ws.filter((w) => n.includes(w) || quita(l.direccion).includes(w)).length / Math.max(1, ws.length)); }
  const d = l.km ?? 50;
  s += d < 2 ? 22 : d < 6 ? 16 : d < 15 ? 10 : d < 40 ? 4 : -8;
  s += l.fuente === 'google' ? 8 : l.fuente === 'mapbox' ? 4 : 2;
  if (l.tipo !== 'calle' && l.tipo !== 'zona' && l.tipo !== 'lugar') s += 4;
  if (/\b(ruta|paradero|parada)\b/.test(n) && !/\b(ruta|paradero|parada)\b/.test(t)) s -= 18; // paradas de camión: ruido
  return s;
}

const cache = new Map<string, { t: number; v: Lugar[] }>();
export async function buscar(q: string, c: { lat: number; lng: number }, sesion?: string): Promise<Lugar[]> {
  const clave = `${quita(q)}|${c.lat.toFixed(2)},${c.lng.toFixed(2)}`;
  const hit = cache.get(clave);
  if (hit && Date.now() - hit.t < 5 * 60_000) return hit.v;
  const [g, m, o] = await Promise.all([conTiempo(deGoogle(q, c, sesion)), conTiempo(deMapbox(q, c)), conTiempo(deOsm(q, c))]);
  const todos = [...(g || []), ...(m || []), ...(o || [])].map((l) => (l.lat != null && l.lng != null ? { ...l, km: km(c, { lat: l.lat, lng: l.lng }) } : l));
  // Si hay opciones en la zona (60 km), lo de otras ciudades estorba: fuera.
  const cerca = todos.some((l) => (l.km ?? 999) < 60);
  const utiles = cerca ? todos.filter((l) => l.km == null || l.km < 150) : todos;
  const out: Lugar[] = [];
  for (const l of utiles.sort((a, b) => puntaje(b, q) - puntaje(a, q))) {
    // Mismo nombre a menos de 2 km es el mismo lugar (aeropuerto con dos entradas, tramos de una calle)
    const igual = out.find((x) => quita(x.nombre) === quita(l.nombre) && (x.lat == null || l.lat == null || km({ lat: x.lat, lng: x.lng! }, { lat: l.lat, lng: l.lng! }) < 2));
    if (igual) { if (!igual.direccion && l.direccion) igual.direccion = l.direccion; continue; }
    out.push(l);
    if (out.length >= 8) break;
  }
  if (cache.size > 500) cache.clear();
  cache.set(clave, { t: Date.now(), v: out });
  return out;
}

// Pega un punto a la calle más cercana (para que la recogida quede en la banqueta y no a media manzana).
// Usa el ajuste de Mapbox Directions: el primer waypoint sale ya sobre la vía. Solo si está a menos de 45 m.
export async function pegarACalle(c: { lat: number; lng: number }): Promise<{ lat: number; lng: number; calle?: string } | null> {
  if (!MAPBOX) return null;
  const d: any = await conTiempo(fetch(`https://api.mapbox.com/directions/v5/mapbox/driving/${c.lng},${c.lat};${c.lng},${c.lat}?overview=false&access_token=${MAPBOX}`, { cache: 'no-store' }).then((r) => r.json()), 2500).catch(() => null);
  const w = d?.waypoints?.[0];
  if (!w?.location || !(typeof w.distance === 'number') || w.distance > 45) return null;
  return { lng: w.location[0], lat: w.location[1], calle: w.name || undefined };
}

export async function aqui(c: { lat: number; lng: number }) {
  if (!MAPBOX) return null;
  const d: any = await fetch(`https://api.mapbox.com/search/geocode/v6/reverse?longitude=${c.lng}&latitude=${c.lat}&language=es&limit=1&access_token=${MAPBOX}`, { cache: 'no-store' }).then((r) => r.json()).catch(() => null);
  const p = d?.features?.[0]?.properties;
  return p ? { nombre: p.name || 'Mi ubicación', direccion: p.full_address || p.place_formatted || '' } : null;
}

// Recomendaciones con reseñas (Google Places New · searchText). Solo cuando hay GOOGLE_PLACES_KEY.
export type Cercano = { nombre: string; direccion: string; lat?: number; lng?: number; km?: number;
  calificacion?: number; resenas?: number; abierto?: boolean; nivel?: number; resena?: string };
const NIVEL: Record<string, number> = { PRICE_LEVEL_INEXPENSIVE: 1, PRICE_LEVEL_MODERATE: 2, PRICE_LEVEL_EXPENSIVE: 3, PRICE_LEVEL_VERY_EXPENSIVE: 4 };
const cacheR = new Map<string, { t: number; v: Cercano[] }>();
export async function recomendados(q: string, c: { lat: number; lng: number }): Promise<Cercano[] | null> {
  if (!GOOGLE) return null;
  const clave = `${quita(q)}|${c.lat.toFixed(2)},${c.lng.toFixed(2)}`;
  const hit = cacheR.get(clave);
  if (hit && Date.now() - hit.t < 10 * 60_000) return hit.v;
  const d: any = await conTiempo(fetch('https://places.googleapis.com/v1/places:searchText', {
    method: 'POST', cache: 'no-store',
    headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': GOOGLE,
      'X-Goog-FieldMask': 'places.displayName,places.formattedAddress,places.shortFormattedAddress,places.location,places.rating,places.userRatingCount,places.currentOpeningHours.openNow,places.priceLevel,places.reviews' },
    body: JSON.stringify({ textQuery: q, languageCode: 'es', regionCode: 'MX', maxResultCount: 8,
      locationBias: { circle: { center: { latitude: c.lat, longitude: c.lng }, radius: 8000 } } }),
  }).then((r) => r.json()), 3500);
  if (!d?.places) return null;
  const v: Cercano[] = d.places.map((p: any) => {
    const lat = p.location?.latitude, lng = p.location?.longitude;
    const r = (p.reviews || []).find((x: any) => (x.rating ?? 0) >= 4 && (x.text?.text || '').length > 20) || (p.reviews || [])[0];
    const t = String(r?.text?.text || '').replace(/\s+/g, ' ').trim();
    return { nombre: p.displayName?.text || '', direccion: p.shortFormattedAddress || p.formattedAddress || '', lat, lng,
      km: lat != null ? Math.round(km(c, { lat, lng }) * 10) / 10 : undefined,
      calificacion: p.rating, resenas: p.userRatingCount, abierto: p.currentOpeningHours?.openNow, nivel: NIVEL[p.priceLevel],
      resena: t ? (t.length > 110 ? t.slice(0, 108).replace(/\s\S*$/, '') + '…' : t) : undefined };
  }).filter((x: Cercano) => x.nombre && (x.km == null || x.km < 40))
    .sort((a: Cercano, b: Cercano) => {
      const s = (x: Cercano) => (x.calificacion ?? 3.5) * Math.log10((x.resenas ?? 1) + 9) - (x.km ?? 5) * 0.25 + (x.abierto === false ? -3 : 0);
      return s(b) - s(a);
    }).slice(0, 6);
  if (cacheR.size > 300) cacheR.clear();
  cacheR.set(clave, { t: Date.now(), v });
  return v;
}

/** Ficha completa de un lugar tocado en el mapa: reseñas, fotos, horario, teléfono. */
const fichas = new Map<string, { t: number; v: any }>();
export async function fichaGoogle(placeId: string) {
  if (!GOOGLE) return null;
  const hit = fichas.get(placeId);
  if (hit && Date.now() - hit.t < 30 * 60_000) return hit.v;
  const d: any = await fetch(`https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}?languageCode=es&regionCode=MX`, {
    cache: 'no-store',
    headers: {
      'X-Goog-Api-Key': GOOGLE,
      'X-Goog-FieldMask': 'displayName,formattedAddress,location,rating,userRatingCount,currentOpeningHours.openNow,primaryTypeDisplayName,nationalPhoneNumber,websiteUri,photos,reviews,editorialSummary,googleMapsLinks',
    },
  }).then((r) => r.json());
  if (!d?.location) return null;
  const v = {
    nombre: d.displayName?.text || '',
    direccion: d.formattedAddress || '',
    lat: d.location.latitude, lng: d.location.longitude,
    calificacion: d.rating ?? undefined,
    resenas: d.userRatingCount ?? undefined,
    abierto: d.currentOpeningHours?.openNow ?? undefined,
    tipo: d.primaryTypeDisplayName?.text ?? undefined,
    telefono: d.nationalPhoneNumber ?? undefined,
    web: d.websiteUri ?? undefined,
    resumen: d.editorialSummary?.text ?? undefined,
    enMaps: d.googleMapsLinks?.reviewsUri || d.googleMapsLinks?.placeUri || undefined,
    fotosMaps: d.googleMapsLinks?.photosUri || undefined,
    fotos: (d.photos || []).slice(0, 5).map((f: any) => `/api/lugares/foto?n=${encodeURIComponent(f.name)}`),
    opiniones: (d.reviews || []).slice(0, 4).map((r: any) => ({
      autor: r.authorAttribution?.displayName || 'Usuario de Google',
      estrellas: r.rating || 0,
      texto: (r.text?.text || r.originalText?.text || '').slice(0, 400),
      cuando: r.relativePublishTimeDescription || '',
    })).filter((o: any) => o.texto),
  };
  if (fichas.size > 300) fichas.clear();
  fichas.set(placeId, { t: Date.now(), v });
  return v;
}

/** Foto de un lugar: Google entrega la URL temporal; nosotros solo redirigimos (la llave no sale al navegador). */
export async function fotoGoogle(nombre: string, ancho = 640) {
  if (!GOOGLE || !/^places\/[^/]+\/photos\/[A-Za-z0-9_-]+$/.test(nombre)) return null;
  const d: any = await fetch(`https://places.googleapis.com/v1/${nombre}/media?maxWidthPx=${ancho}&skipHttpRedirect=true&key=${GOOGLE}`, { cache: 'no-store' }).then((r) => r.json()).catch(() => null);
  return d?.photoUri || null;
}
