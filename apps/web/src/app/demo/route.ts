import { NextRequest, NextResponse } from 'next/server';

// Entrada a la demostración sin cuenta (Luis 7-dic-2026): /demo?to=/app | /driver | /admin
export async function GET(req: NextRequest) {
  const to = req.nextUrl.searchParams.get('to') || '/app';
  const destino = /^\/(app|driver|admin)(\/[\w\-\/]*)?$/.test(to) ? to : '/app';
  const res = NextResponse.redirect(new URL(destino, req.url));
  res.cookies.set('rideme_demo', '1', { path: '/', maxAge: 60 * 60 * 24 * 7, sameSite: 'lax' });
  return res;
}
