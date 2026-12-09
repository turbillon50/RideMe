import { NextResponse } from 'next/server';
import { aqui, pegarACalle } from '@/lib/lugares-motor';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const u = new URL(req.url);
  const lat = Number(u.searchParams.get('lat')), lng = Number(u.searchParams.get('lng'));
  if (!isFinite(lat) || !isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return NextResponse.json({ error: 'coords' }, { status: 400 });
  // ?pegar=1: primero lleva el punto a la calle y nombra ese punto.
  const p = u.searchParams.get('pegar') === '1' ? await pegarACalle({ lat, lng }) : null;
  const d = await aqui(p ?? { lat, lng });
  return NextResponse.json({ ...(d ?? { nombre: 'Mi ubicación', direccion: '' }), ...(p ? { lat: p.lat, lng: p.lng, pegado: true } : {}) });
}
