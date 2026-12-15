import { NextRequest, NextResponse } from 'next/server';
import { curadosCerca } from '@/lib/viator';
import { CENTRO_MX } from '@/lib/zona';

export const dynamic = 'force-dynamic';

// Público: solo experiencias curadas y activas cerca de la persona.
export async function GET(req: NextRequest) {
  const u = req.nextUrl.searchParams;
  const lat = Number(u.get('lat')), lng = Number(u.get('lng'));
  const c = Number.isFinite(lat) && Number.isFinite(lng) && lat !== 0 ? { lat, lng } : CENTRO_MX;
  try { return NextResponse.json({ tours: await curadosCerca(c, 120) }); }
  catch { return NextResponse.json({ tours: [] }); }
}
