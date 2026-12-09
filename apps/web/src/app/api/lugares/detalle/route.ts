import { NextResponse } from 'next/server';
import { detalleGoogle } from '@/lib/lugares-motor';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const u = new URL(req.url);
  const id = u.searchParams.get('id') || '';
  if (!/^[A-Za-z0-9_-]{10,300}$/.test(id)) return NextResponse.json({ error: 'id' }, { status: 400 });
  const d = await detalleGoogle(id, u.searchParams.get('s') || undefined).catch(() => null);
  return d ? NextResponse.json(d) : NextResponse.json({ error: 'sin lugar' }, { status: 404 });
}
