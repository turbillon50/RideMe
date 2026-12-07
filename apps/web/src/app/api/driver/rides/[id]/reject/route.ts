import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { getDb } from '@/lib/db';
import { getOrCreateDbUser } from '@/lib/db-user';

export const dynamic = 'force-dynamic';

// El conductor pasa de este viaje: no se le vuelve a mostrar.
export async function POST(_: NextRequest, { params }: { params: { id: string } }) {
  const { userId } = auth();
  if (!userId) return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
  const dbUser = await getOrCreateDbUser();
  if (!dbUser) return NextResponse.json({ error: 'Usuario no encontrado' }, { status: 404 });
  const sql = getDb();
  const [driver] = await sql.query(`SELECT id FROM drivers WHERE user_id=$1 LIMIT 1`, [dbUser.id]) as any[];
  if (!driver) return NextResponse.json({ error: 'No eres conductor' }, { status: 403 });
  await sql.query(`INSERT INTO ride_skips(ride_id, driver_id) VALUES ($1,$2) ON CONFLICT DO NOTHING`, [params.id, driver.id]);
  await sql.query(`UPDATE ride_offers SET status='descartada', updated_at=NOW() WHERE ride_id=$1 AND driver_id=$2 AND status='pendiente'`, [params.id, driver.id]);
  return NextResponse.json({ ok: true });
}
