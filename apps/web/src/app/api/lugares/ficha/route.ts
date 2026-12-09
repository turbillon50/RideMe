import { NextResponse } from 'next/server';
import { fichaGoogle } from '@/lib/lugares-motor';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get('id') || '';
  if (!/^[A-Za-z0-9_-]{10,300}$/.test(id)) return NextResponse.json({ error: 'id' }, { status: 400 });
  const d = await fichaGoogle(id).catch(() => null);
  return d ? NextResponse.json(d, { headers: { 'Cache-Control': 'public, max-age=900' } }) : NextResponse.json({ error: 'sin lugar' }, { status: 404 });
}
