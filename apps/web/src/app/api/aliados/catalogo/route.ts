import { NextRequest, NextResponse } from 'next/server';
import { buscarCatalogo, volumenViator } from '@/lib/viator';
import { eventos } from '@/lib/ticketmaster';
import { operadores } from '@/lib/reloadly';

export const dynamic = 'force-dynamic';
export const maxDuration = 45;

// Catálogo público de los aliados conectados (Viator, Ticketmaster, Reloadly). Sin sesión: se ve con el puro link.
export async function GET(req: NextRequest) {
  const s = req.nextUrl.searchParams;
  const lat = Number(s.get('lat')), lng = Number(s.get('lng'));
  const c = isFinite(lat) && isFinite(lng) && lat !== 0 ? { lat, lng } : { lat: 21.1619, lng: -86.8515 };
  const radio = Math.min(300, Math.max(5, Number(s.get('radio')) || 60));
  const q = (s.get('q') || '').slice(0, 80);
  const fechas = { desde: s.get('desde') || undefined, hasta: s.get('hasta') || undefined };
  const p = s.get('p') || 'resumen';
  try {
    if (p === 'viator') {
      const [vol, cat] = await Promise.all([volumenViator(c, radio), buscarCatalogo(c, radio, q, fechas)]);
      return NextResponse.json({ total: vol.total, destinos: vol.destinos, tours: cat.tours });
    }
    if (p === 'ticketmaster') return NextResponse.json(await eventos(c, radio, q, fechas, Number(s.get('pagina')) || 0));
    if (p === 'reloadly') { const ops = await operadores('MX'); return NextResponse.json({ total: ops.length, operadores: ops }); }
    const [v, t, r] = await Promise.all([
      volumenViator(c, radio).catch(() => ({ total: 0 })),
      eventos(c, radio).catch(() => ({ total: 0, nacional: false })),
      operadores('MX').catch(() => []),
    ]);
    return NextResponse.json({ viator: v.total, ticketmaster: t.total, ticketmasterNacional: (t as any).nacional, reloadly: r.length });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || 'No se pudo cargar' }, { status: 502 });
  }
}
