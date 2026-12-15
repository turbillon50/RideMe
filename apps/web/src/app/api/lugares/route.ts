import { NextResponse } from 'next/server';
import { buscar } from '@/lib/lugares-motor';
import { CENTRO_MX } from '@/lib/zona';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const u = new URL(req.url);
  const q = (u.searchParams.get('q') || '').trim().slice(0, 120);
  const lat = Number(u.searchParams.get('lat')) || CENTRO_MX.lat;
  const lng = Number(u.searchParams.get('lng')) || CENTRO_MX.lng;
  if (q.length < 2) return NextResponse.json({ lugares: [] });
  const lugares = await buscar(q, { lat, lng }, u.searchParams.get('s') || undefined).catch(() => []);
  return NextResponse.json({ lugares }, { headers: { 'Cache-Control': 'private, max-age=60' } });
}
