import { NextResponse } from 'next/server';
import { fotoGoogle } from '@/lib/lugares-motor';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const n = new URL(req.url).searchParams.get('n') || '';
  const url = await fotoGoogle(n).catch(() => null);
  if (!url) return new NextResponse(null, { status: 404 });
  return NextResponse.redirect(url, { status: 302, headers: { 'Cache-Control': 'public, max-age=3600' } });
}
