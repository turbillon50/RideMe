import { NextRequest, NextResponse } from 'next/server';
import { generateAuthenticationOptions, verifyAuthenticationResponse } from '@simplewebauthn/server';
import { isoBase64URL } from '@simplewebauthn/server/helpers';
import { clerkClient } from '@clerk/nextjs/server';
import { getDb } from '@/lib/db';
import { rp, guardarReto, tomarReto, galleta, COOKIE_RETO } from '@/lib/llave';

export const dynamic = 'force-dynamic';

// GET: opciones para que el teléfono muestre sus llaves de RideMe. POST: valida la cara y regresa un pase de
// Clerk de un solo uso (ticket) para entrar sin escribir nada.
export async function GET(req: NextRequest) {
  const { rpID } = rp(req);
  const opciones = await generateAuthenticationOptions({ rpID, userVerification: 'required', allowCredentials: [] });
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
  const sql = getDb() as any;
  const [ll] = await sql.query(`SELECT * FROM llaves WHERE credencial = $1`, [String(respuesta?.id || '')]);
  if (!ll) return NextResponse.json({ error: 'Esta llave ya no existe. Entra con Google y la volvemos a guardar.', nueva: true }, { status: 404 });
  if (!ll.clerk_id) return NextResponse.json({ error: 'Tu Face ID todavía no está amarrado a una cuenta. Entra con Google o con tus datos.', pendiente: true }, { status: 409 });
  try {
    const v = await verifyAuthenticationResponse({
      response: respuesta, expectedChallenge: reto, expectedOrigin: origin, expectedRPID: rpID, requireUserVerification: true,
      credential: { id: ll.credencial, publicKey: isoBase64URL.toBuffer(ll.llave_publica), counter: Number(ll.contador), transports: ll.transportes ? ll.transportes.split(',') : undefined },
    });
    if (!v.verified) throw new Error('no verificada');
    await sql.query(`UPDATE llaves SET contador = $2, usada = now() WHERE credencial = $1`, [ll.credencial, v.authenticationInfo.newCounter]);
    const t = await clerkClient.signInTokens.createSignInToken({ userId: ll.clerk_id, expiresInSeconds: 120 });
    const r = NextResponse.json({ ticket: t.token });
    r.cookies.set(COOKIE_RETO, '', galleta(0));
    return r;
  } catch (e: any) {
    console.error('[llave/entrar]', e?.message);
    return NextResponse.json({ error: 'No pudimos validar tu Face ID. Intenta de nuevo.' }, { status: 400 });
  }
}
