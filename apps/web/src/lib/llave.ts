// Entrada con Face ID / huella propia de RideMe (Luis 9-dic-2026).
// Primero se toma la cara (passkey "en espera"), luego la persona entra con Google o con sus datos y la llave
// se amarra a su cuenta. Las siguientes veces: cara -> lo validamos aquí -> Clerk nos da un pase de un solo uso.
import { randomUUID } from 'crypto';
import { NextRequest } from 'next/server';
import { getDb } from '@/lib/db';

export const RP_NOMBRE = 'RideMe';
export const COOKIE_RETO = 'rm_reto';
export const COOKIE_PENDIENTE = 'rm_llave';
export const MIN_ESPERA = 15;

export function rp(req: NextRequest) {
  const host = (req.headers.get('x-forwarded-host') || req.headers.get('host') || 'rideme.ink').split(':')[0];
  const proto = req.headers.get('x-forwarded-proto') || (host === 'localhost' ? 'http' : 'https');
  const port = (req.headers.get('host') || '').split(':')[1];
  return { rpID: host, origin: `${proto}://${host}${port && host === 'localhost' ? ':' + port : ''}` };
}

export async function guardarReto(reto: string) {
  const id = randomUUID();
  const sql = getDb() as any;
  await sql.query(`INSERT INTO llaves_retos (id, reto, expira) VALUES ($1, $2, now() + interval '5 minutes')`, [id, reto]);
  sql.query(`DELETE FROM llaves_retos WHERE expira < now()`).catch(() => {});
  return id;
}
export async function tomarReto(id: string | undefined): Promise<string | null> {
  if (!id) return null;
  const sql = getDb() as any;
  const [r] = await sql.query(`DELETE FROM llaves_retos WHERE id = $1 AND expira > now() RETURNING reto`, [id]);
  return r?.reto ?? null;
}
export const galleta = (minutos: number) => ({ httpOnly: true, secure: true, sameSite: 'lax' as const, path: '/', maxAge: minutos * 60 });
