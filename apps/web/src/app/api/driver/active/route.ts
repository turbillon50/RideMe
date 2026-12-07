import { NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { getDb } from '@/lib/db';
import { getOrCreateDbUser } from '@/lib/db-user';

export const dynamic = 'force-dynamic';

// Viaje en curso asignado a este conductor (por ejemplo, cuando el pasajero aceptó su contraoferta).
export async function GET() {
  const { userId } = auth();
  if (!userId) return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
  const dbUser = await getOrCreateDbUser();
  if (!dbUser) return NextResponse.json({ ok: true, data: null });
  const sql = getDb();
  const [ride] = await sql.query(
    `SELECT r.id, r.status FROM rides r JOIN drivers d ON d.id = r.driver_id
     WHERE d.user_id=$1 AND r.status IN ('accepted','driver_en_route','arrived','in_progress')
     ORDER BY r.updated_at DESC LIMIT 1`, [dbUser.id]) as any[];
  return NextResponse.json({ ok: true, data: ride ?? null });
}
