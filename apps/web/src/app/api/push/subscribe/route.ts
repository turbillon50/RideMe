import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { getDb } from '@/lib/db';
import { getOrCreateDbUser } from '@/lib/db-user';

export const dynamic = 'force-dynamic';

// Guarda el dispositivo del usuario para mandarle avisos push.
export async function POST(req: NextRequest) {
  const { userId } = auth();
  if (!userId) return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
  const u = await getOrCreateDbUser();
  if (!u) return NextResponse.json({ error: 'Usuario no encontrado' }, { status: 404 });
  const sub = await req.json().catch(() => null);
  if (!sub?.endpoint || !sub?.keys?.p256dh || !sub?.keys?.auth || !/^https:\/\//.test(sub.endpoint))
    return NextResponse.json({ error: 'Suscripción inválida' }, { status: 400 });
  const sql = getDb();
  await sql.query(
    `INSERT INTO push_subscriptions(user_id, endpoint, p256dh, auth) VALUES ($1,$2,$3,$4)
     ON CONFLICT (endpoint) DO UPDATE SET user_id=EXCLUDED.user_id, p256dh=EXCLUDED.p256dh, auth=EXCLUDED.auth`,
    [u.id, sub.endpoint, sub.keys.p256dh, sub.keys.auth]);
  await sql.query(`UPDATE users SET notifications_enabled=true, updated_at=NOW() WHERE id=$1`, [u.id]);
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  const { userId } = auth();
  if (!userId) return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
  const u = await getOrCreateDbUser();
  const { endpoint } = await req.json().catch(() => ({} as any));
  if (u && endpoint) await getDb().query(`DELETE FROM push_subscriptions WHERE user_id=$1 AND endpoint=$2`, [u.id, endpoint]);
  return NextResponse.json({ ok: true });
}
