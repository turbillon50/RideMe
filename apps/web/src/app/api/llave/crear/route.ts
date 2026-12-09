import { NextRequest, NextResponse } from 'next/server';
import { generateRegistrationOptions, verifyRegistrationResponse } from '@simplewebauthn/server';
import { isoBase64URL } from '@simplewebauthn/server/helpers';
import { randomBytes } from 'crypto';
import { getDb } from '@/lib/db';
import { rp, RP_NOMBRE, guardarReto, tomarReto, galleta, COOKIE_RETO, COOKIE_PENDIENTE, MIN_ESPERA } from '@/lib/llave';

export const dynamic = 'force-dynamic';

// GET: opciones para que el teléfono cree la llave (Face ID / huella). POST: guarda la llave "en espera".
export async function GET(req: NextRequest) {
  const { rpID } = rp(req);
  const opciones = await generateRegistrationOptions({
    rpName: RP_NOMBRE, rpID,
    userID: randomBytes(16), userName: 'RideMe', userDisplayName: 'RideMe',
    attestationType: 'none',
    authenticatorSelection: { residentKey: 'required', userVerification: 'required', authenticatorAttachment: 'platform' },
  });
  const id = await guardarReto(opciones.challenge);
  const r = NextResponse.json(opciones);
  r.cookies.set(COOKIE_RETO, id, galleta(5));
  return r;
}

export async function POST(req: NextRequest) {
  const { rpID, origin } = rp(req);
  const reto = await tomarReto(req.cookies.get(COOKIE_RETO)?.value);
  if (!reto) return NextResponse.json({ error: 'Se venció. Toca otra vez.' }, { status: 400 });
  const respuesta = await req.json().catch(() => null);
  try {
    const v = await verifyRegistrationResponse({ response: respuesta, expectedChallenge: reto, expectedOrigin: origin, expectedRPID: rpID, requireUserVerification: true });
    if (!v.verified || !v.registrationInfo) throw new Error('no verificada');
    const c = v.registrationInfo.credential;
    await (getDb() as any).query(
      `INSERT INTO llaves (credencial, llave_publica, contador, transportes, pendiente_hasta)
       VALUES ($1, $2, $3, $4, now() + ($5 || ' minutes')::interval) ON CONFLICT (credencial) DO NOTHING`,
      [c.id, isoBase64URL.fromBuffer(c.publicKey), c.counter, (c.transports || []).join(','), String(MIN_ESPERA)]);
    const r = NextResponse.json({ ok: true });
    r.cookies.set(COOKIE_RETO, '', galleta(0));
    r.cookies.set(COOKIE_PENDIENTE, c.id, galleta(MIN_ESPERA));
    return r;
  } catch (e: any) {
    console.error('[llave/crear]', e?.message);
    return NextResponse.json({ error: 'No se pudo guardar tu Face ID. Intenta de nuevo.' }, { status: 400 });
  }
}
