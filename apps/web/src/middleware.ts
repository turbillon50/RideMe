import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

const pk = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY || '';
const clerkEnabled = /^pk_(test|live)_/.test(pk) && !/placeholder|REPLACE|xxx|^pk_test_demo\$/i.test(pk);

const isPublicRoute = createRouteMatcher([
  '/', '/app', '/conoce', '/demo', '/login(.*)', '/sign-in(.*)', '/sign-up(.*)', '/sso-callback(.*)', '/invite(.*)',
  '/driver/onboarding', '/user-onboarding', '/viaje(.*)', '/terminos', '/privacidad', '/aviso-ia', '/eliminar-cuenta', '/ayuda', '/manifest.json', '/.well-known/(.*)',
  '/api/viaje/(.*)', '/api/lugares(.*)', '/api/pedir-ia', '/api/aliados(.*)', '/aliados', '/api/llave/crear', '/api/llave/entrar',
  '/api/webhooks(.*)', '/api/health', '/api/branding(.*)', '/api/support(.*)',
  '/api/invitations/validate',
  '/api/drivers/(.*)', '/api/driver/(.*)',
  '/api/rides/(.*)', '/api/pricing(.*)',
  '/api/push/(.*)', '/api/upload',
  '/api/stripe/(.*)', '/api/mp/(.*)',
  '/api/user/(.*)',
]);

// Modo demostración (Luis 7-dic-2026): con la cookie rideme_demo=1 se recorre la app sin cuenta.
// Las APIs de administración siguen protegidas.
const isDemoPage = createRouteMatcher(['/app(.*)', '/driver(.*)', '/admin(.*)', '/schedule(.*)', '/history(.*)']);
const clerkHandler = clerkMiddleware((auth, req) => {
  if (isPublicRoute(req)) return;
  if (req.cookies.get('rideme_demo')?.value === '1' && isDemoPage(req)) return;
  // Sin sesión: las pantallas mandan a crear cuenta / entrar y regresan a donde ibas (no 404). Las APIs responden 401.
  if (!auth().userId) {
    const { pathname, search } = req.nextUrl;
    if (pathname.startsWith('/api')) return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    const destino = new URL('/sign-in', req.url);
    destino.searchParams.set('redirect_url', pathname + search);
    return NextResponse.redirect(destino);
  }
});

export default function middleware(req: NextRequest, ev: any) {
  if (!clerkEnabled) return NextResponse.next();
  return (clerkHandler as any)(req, ev);
}

export const config = {
  matcher: [
    '/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)',
    '/(api|trpc)(.*)',
  ],
};
