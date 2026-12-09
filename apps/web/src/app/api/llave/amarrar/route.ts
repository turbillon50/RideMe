import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { getDb } from '@/lib/db';
import { galleta, COOKIE_PENDIENTE } from '@/lib/llave';

export const dynamic = 'force-dynamic';

// Ya entraste con Google o con tus datos: la llave que quedó en espera se vuelve tuya.
export async function POST(req: NextRequest) {
  const { userId } = auth();
  if (!userId) return NextResponse.json({ error: 'Entra a tu cuenta' }, { status: 401 });
  const id = req.cookies.get(COOKIE_PENDIENTE)?.value;
  if (!id) return NextResponse.json({ ok: true, amarrada: false });
  const sql = getDb() as any;
  const [ll] = await sql.query(
    `UPDATE llaves SET clerk_id = $2, pendiente_hasta = NULL WHERE credencial = $1 AND clerk_id IS NULL AND pendiente_hasta > now() RETURNING credencial`,
    [id, userId]);
  sql.query(`DELETE FROM llaves WHERE clerk_id IS NULL AND pendiente_hasta < now()`).catch(() => {});
  const r = NextResponse.json({ ok: true, amarrada: !!ll });
  r.cookies.set(COOKIE_PENDIENTE, '', galleta(0));
  return r;
}
