import { NextRequest, NextResponse } from 'next/server';
import { curadosCerca } from '@/lib/viator';

export const dynamic = 'force-dynamic';

// Público: solo experiencias curadas y activas cerca de la persona.
export async function GET(req: NextRequest) {
  const u = req.nextUrl.searchParams;
  const lat = Number(u.get('lat')), lng = Number(u.get('lng'));
  const c = Number.isFinite(lat) && Number.isFinite(lng) && lat !== 0 ? { lat, lng } : { lat: 20.9674, lng: -89.5926 };
  try { return NextResponse.json({ tours: await curadosCerca(c, 120) }); }
  catch { return NextResponse.json({ tours: [] }); }
}
