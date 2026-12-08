import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { auth } from '@clerk/nextjs/server';
import { getDb } from '@/lib/db';
import { getOrCreateDbUser } from '@/lib/db-user';

export const dynamic = 'force-dynamic';

// El pasajero genera una liga para que alguien de confianza siga su viaje en vivo.
export async function POST(_: NextRequest, { params }: { params: { id: string } }) {
  const { userId } = auth();
  if (!userId) return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
  const u = await getOrCreateDbUser();
  if (!u) return NextResponse.json({ error: 'Usuario no encontrado' }, { status: 404 });
  const sql = getDb();
  const [r] = await sql.query(`SELECT id, passenger_id, share_token, status FROM rides WHERE id=$1`, [params.id]) as any[];
  if (!r) return NextResponse.json({ error: 'Viaje no encontrado' }, { status: 404 });
  if (r.passenger_id !== u.id) return NextResponse.json({ error: 'Solo quien viaja puede compartirlo' }, { status: 403 });
  if (['completed', 'cancelled'].includes(r.status)) return NextResponse.json({ error: 'El viaje ya terminó' }, { status: 409 });
  let token = r.share_token;
  if (!token) {
    token = crypto.randomBytes(12).toString('base64url');
    await sql.query(`UPDATE rides SET share_token=$2 WHERE id=$1`, [r.id, token]);
  }
  return NextResponse.json({ ok: true, token, path: `/viaje/${token}` });
}
