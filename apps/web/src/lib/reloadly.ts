// Aliado: Reloadly (recargas de tiempo aire y datos). Catálogo real de compañías y montos por país.
let tok: { t: number; v: string } | null = null;
const cache = new Map<string, { t: number; v: Operador[] }>();
export type Operador = { id: number; nombre: string; logo?: string; montos: number[]; min?: number; max?: number; moneda?: string; datos: boolean; paquetes: { monto: number; texto: string }[] };

async function token() {
  if (tok && Date.now() - tok.t < 50 * 60_000) return tok.v;
  const r = await fetch('https://auth.reloadly.com/oauth/token', { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(10000),
    body: JSON.stringify({ client_id: process.env.RELOADLY_CLIENT_ID, client_secret: process.env.RELOADLY_CLIENT_SECRET, grant_type: 'client_credentials', audience: 'https://topups.reloadly.com' }) });
  const d: any = await r.json();
  if (!d?.access_token) throw new Error('Reloadly sin acceso');
  tok = { t: Date.now(), v: d.access_token };
  return tok.v;
}

export async function operadores(pais = 'MX'): Promise<Operador[]> {
  if (!process.env.RELOADLY_CLIENT_ID) return [];
  const hit = cache.get(pais);
  if (hit && Date.now() - hit.t < 6 * 3600_000) return hit.v;
  const r = await fetch(`https://topups.reloadly.com/operators/countries/${pais}?includeBundles=true&includeData=true&includePin=false`, {
    headers: { Authorization: `Bearer ${await token()}`, Accept: 'application/com.reloadly.topups-v1+json' }, signal: AbortSignal.timeout(12000) });
  const d: any = await r.json();
  const v: Operador[] = (Array.isArray(d) ? d : []).map((o: any) => {
    // Montos en la moneda del país (MXN). Si Reloadly solo da el monto de envío (USD), se convierte con su tipo de cambio.
    const fx = Number(o.fx?.rate) || 1, local = (o.localFixedAmounts || []).length > 0;
    const aLocal = (m: number) => Math.round(local ? m : m * fx);
    const desc = Object.entries(local ? o.localFixedAmountsDescriptions || {} : o.fixedAmountsDescriptions || {});
    return {
      id: o.id ?? o.operatorId, nombre: o.name, logo: o.logoUrls?.[0],
      montos: (local ? o.localFixedAmounts : o.fixedAmounts || []).map(aLocal).filter((m: number, i: number, a: number[]) => a.indexOf(m) === i).slice(0, 12),
      min: o.localMinAmount ?? (o.minAmount != null ? o.minAmount * fx : undefined), max: o.localMaxAmount ?? (o.maxAmount != null ? o.maxAmount * fx : undefined),
      moneda: o.destinationCurrencyCode || 'MXN', datos: !!(o.data || o.bundle),
      paquetes: desc.slice(0, 12).map(([m, t]) => ({ monto: aLocal(Number(m)), texto: String(t) })),
    };
  }).filter((o) => o.nombre);
  // Primero las compañías que usa la mayoría (Telcel, AT&T, Movistar, Bait), luego el resto.
  const peso = (n: string) => { const x = n.toLowerCase(); return x.includes('telcel') ? 0 : x.includes('at&t') || x.includes('att') ? 1 : x.includes('movistar') ? 2 : x.includes('bait') ? 3 : x.includes('unefon') ? 4 : 9; };
  v.sort((a, b) => peso(a.nombre) - peso(b.nombre));
  cache.set(pais, { t: Date.now(), v });
  return v;
}
