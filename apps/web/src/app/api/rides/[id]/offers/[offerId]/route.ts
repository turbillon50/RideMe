import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { getDb } from '@/lib/db';
import { avisar, userDeConductor } from '@/lib/push';
import { getOrCreateDbUser } from '@/lib/db-user';
import { cargarServicio } from '@/lib/cuotas';

export const dynamic = 'force-dynamic';

// El pasajero acepta o rechaza una contraoferta.
export async function POST(req: NextRequest, { params }: { params: { id: string; offerId: string } }) {
  const { userId } = auth();
  if (!userId) return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
  const dbUser = await getOrCreateDbUser();
  if (!dbUser) return NextResponse.json({ error: 'Usuario no encontrado' }, { status: 404 });
  const { action } = await req.json().catch(() => ({}));
  const sql = getDb();
  const [oferta] = await sql.query(
    `SELECT o.* FROM ride_offers o JOIN rides r ON r.id=o.ride_id
     WHERE o.id=$1 AND o.ride_id=$2 AND r.passenger_id=$3`, [params.offerId, params.id, dbUser.id]) as any[];
  if (!oferta) return NextResponse.json({ error: 'Oferta no encontrada' }, { status: 404 });
  if (oferta.status !== 'pendiente') return NextResponse.json({ error: 'Esta oferta ya no está vigente' }, { status: 409 });

  if (action === 'reject') {
    await sql.query(`UPDATE ride_offers SET status='rechazada', updated_at=NOW() WHERE id=$1`, [oferta.id]);
    return NextResponse.json({ ok: true });
  }
  if (action !== 'accept') return NextResponse.json({ error: 'Acción inválida' }, { status: 400 });

  const [ride] = await sql.query(
    `UPDATE rides SET driver_id=$1, final_price=$2, status='accepted', commission_amount=10, updated_at=NOW()
     WHERE id=$3 AND status='searching' AND driver_id IS NULL RETURNING *`,
    [oferta.driver_id, oferta.price, params.id]) as any[];
  if (!ride) return NextResponse.json({ error: 'El viaje ya fue tomado' }, { status: 409 });
  await sql.query(`UPDATE ride_offers SET status = CASE WHEN id=$1 THEN 'aceptada' ELSE 'descartada' END, updated_at=NOW()
                   WHERE ride_id=$2 AND status='pendiente'`, [oferta.id, params.id]);
  await cargarServicio(sql, oferta.driver_id, ride.id);
  try { await avisar([await userDeConductor(ride.driver_id)], { titulo: 'Aceptaron tu oferta', cuerpo: `Ve por tu pasajero: ${ride.origin_address}`, url: '/driver/trip', tag: `viaje-${ride.id}`, vibrar: [80, 60, 80, 60, 160] }); } catch {}
  return NextResponse.json({ ok: true, data: ride });
}
