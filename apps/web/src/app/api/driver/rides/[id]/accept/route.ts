import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { getDb } from '@/lib/db';
import { avisar } from '@/lib/push';
import { getOrCreateDbUser } from '@/lib/db-user';
import { cargarServicio } from '@/lib/cuotas';

export const dynamic = 'force-dynamic';

// El conductor acepta el viaje al precio que propuso el pasajero.
export async function POST(_: NextRequest, { params }: { params: { id: string } }) {
  const { userId } = auth();
  if (!userId) return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
  const dbUser = await getOrCreateDbUser();
  if (!dbUser) return NextResponse.json({ error: 'Usuario no encontrado' }, { status: 404 });
  const sql = getDb();
  const [driver] = await sql.query(`SELECT id, is_approved FROM drivers WHERE user_id=$1 LIMIT 1`, [dbUser.id]) as any[];
  if (!driver) return NextResponse.json({ error: 'No eres conductor' }, { status: 403 });
  if (!driver.is_approved) return NextResponse.json({ error: 'Tu cuenta de conductor aún no está aprobada' }, { status: 403 });

  const [ride] = await sql.query(
    `UPDATE rides SET driver_id=$1, status='accepted', final_price=proposed_price, commission_amount=10, updated_at=NOW()
     WHERE id=$2 AND status='searching' AND driver_id IS NULL RETURNING *`,
    [driver.id, params.id]
  ) as any[];
  if (!ride) return NextResponse.json({ error: 'Otro conductor ya tomó este viaje' }, { status: 409 });
  await sql.query(`UPDATE ride_offers SET status='descartada', updated_at=NOW() WHERE ride_id=$1 AND status='pendiente'`, [ride.id]);
  await cargarServicio(sql, driver.id, ride.id);
  try { await avisar([ride.passenger_id], { titulo: 'Tu conductor va en camino', cuerpo: `Aceptó tu precio de $${Number(ride.final_price ?? ride.proposed_price).toFixed(0)}.`, url: '/app/trip', tag: `viaje-${ride.id}`, vibrar: [40, 60, 40] }); } catch {}
  return NextResponse.json({ ok: true, data: ride });
}
