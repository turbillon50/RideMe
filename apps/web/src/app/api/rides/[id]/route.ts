import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { getDb } from '@/lib/db';
import { avisar, userDeConductor } from '@/lib/push';
import { getOrCreateDbUser } from '@/lib/db-user';

export const dynamic = 'force-dynamic';

// GET /api/rides/:id — estado actual del viaje (polling)
export async function GET(_: NextRequest, { params }: { params: { id: string } }) {
  const { userId } = auth();
  if (!userId) return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
  const sql = getDb();
  const [ride] = await sql.query(
    `SELECT r.*, u.name AS driver_name, u.phone AS driver_phone,
            v.make, v.model, v.color, v.plate_number,
            d.current_latitude AS driver_lat, d.current_longitude AS driver_lng, d.rating_average
     FROM rides r
     LEFT JOIN drivers d ON d.id = r.driver_id
     LEFT JOIN users u ON u.id = d.user_id
     LEFT JOIN vehicles v ON v.driver_id = d.id AND v.is_active=true
     WHERE r.id = $1`, [params.id]
  ) as any[];
  if (!ride) return NextResponse.json({ error: 'No encontrado' }, { status: 404 });
  // Solo lo ven el pasajero y el conductor asignado (o el admin).
  const dbUser = await getOrCreateDbUser();
  const [yo] = dbUser ? await sql.query(`SELECT d.id FROM drivers d WHERE d.user_id=$1 LIMIT 1`, [dbUser.id]) as any[] : [];
  const esDueno = dbUser && (ride.passenger_id === dbUser.id || (yo && ride.driver_id === yo.id) || ['admin', 'owner'].includes(String(dbUser.role)));
  if (!esDueno) return NextResponse.json({ error: 'Este viaje no es tuyo' }, { status: 403 });
  return NextResponse.json({ ok: true, data: ride });
}

// PATCH /api/rides/:id — cambia el estado del viaje. Solo el pasajero o el conductor asignado.
export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const { userId } = auth();
  if (!userId) return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
  const dbUser = await getOrCreateDbUser();
  if (!dbUser) return NextResponse.json({ error: 'Usuario no encontrado' }, { status: 404 });
  const body = await req.json().catch(() => ({}));
  const { action, cancelReason } = body;
  const sql = getDb();
  const [r] = await sql.query(
    `SELECT r.id, r.status, r.passenger_id, d.user_id AS driver_user_id, r.driver_id
     FROM rides r LEFT JOIN drivers d ON d.id = r.driver_id WHERE r.id=$1`, [params.id]) as any[];
  if (!r) return NextResponse.json({ error: 'No encontrado' }, { status: 404 });
  const esPasajero = r.passenger_id === dbUser.id;
  const esConductor = !!r.driver_user_id && r.driver_user_id === dbUser.id;
  if (!esPasajero && !esConductor) return NextResponse.json({ error: 'Este viaje no es tuyo' }, { status: 403 });

  let q = '';
  const vals: any[] = [params.id];
  if (action === 'cancel') {
    if (['completed', 'cancelled'].includes(r.status)) return NextResponse.json({ error: 'El viaje ya terminó' }, { status: 409 });
    q = `UPDATE rides SET status='cancelled', cancelled_at=NOW(), cancel_reason=$2, cancelled_by=$3, updated_at=NOW() WHERE id=$1 RETURNING *`;
    vals.push(cancelReason ?? 'Cancelado', esPasajero ? 'passenger' : 'driver');
    await sql.query(`UPDATE ride_offers SET status='descartada', updated_at=NOW() WHERE ride_id=$1 AND status='pendiente'`, [params.id]);
  } else if (action === 'arrived') {
    if (!esConductor) return NextResponse.json({ error: 'Solo el conductor' }, { status: 403 });
    q = `UPDATE rides SET status='arrived', driver_arrived_at=NOW(), updated_at=NOW() WHERE id=$1 RETURNING *`;
  } else if (action === 'start') {
    q = `UPDATE rides SET status='in_progress', boarding_confirmed_at=NOW(), started_at=COALESCE(started_at,NOW()), updated_at=NOW() WHERE id=$1 RETURNING *`;
  } else if (action === 'confirm_belongings') {
    q = `UPDATE rides SET belongings_confirmed_at=NOW(), updated_at=NOW() WHERE id=$1 RETURNING *`;
  } else if (action === 'rate') {
    const estrellas = Math.min(5, Math.max(1, Math.round(Number(body.rating) || 5)));
    if (esPasajero) {
      q = `UPDATE rides SET rating_by_passenger=$2, updated_at=NOW() WHERE id=$1 RETURNING *`;
      vals.push(estrellas);
      if (r.driver_id) await sql.query(
        `UPDATE drivers SET rating_average = ROUND(((rating_average*rating_count)+$2)::numeric/(rating_count+1),2), rating_count=rating_count+1 WHERE id=$1`,
        [r.driver_id, estrellas]);
    } else {
      q = `UPDATE rides SET rating_by_driver=$2, updated_at=NOW() WHERE id=$1 RETURNING *`;
      vals.push(estrellas);
    }
  } else if (action === 'complete') {
    if (r.status === 'completed') return NextResponse.json({ ok: true, data: r });
    q = `UPDATE rides SET status='completed', completed_at=NOW(), updated_at=NOW() WHERE id=$1 RETURNING *`;
  } else {
    return NextResponse.json({ error: 'Acción inválida' }, { status: 400 });
  }
  const [ride] = await sql.query(q, vals) as any[];
  if (action === 'complete' && ride?.driver_id) {
    await sql.query(`UPDATE drivers SET total_trips=total_trips+1, total_earnings=total_earnings+COALESCE($2,0) WHERE id=$1`,
      [ride.driver_id, ride.final_price ?? ride.proposed_price]);
  }
  try {
    const conductorUser = await userDeConductor(r.driver_id);
    if (action === 'arrived') await avisar([r.passenger_id], { titulo: 'Tu conductor llegó', cuerpo: 'Te está esperando en el punto de recogida.', url: '/app/trip', tag: `viaje-${r.id}`, vibrar: [60, 80, 60, 80, 120] });
    if (action === 'cancel') await avisar([esPasajero ? conductorUser : r.passenger_id], { titulo: 'Viaje cancelado', cuerpo: esPasajero ? 'El pasajero canceló el viaje.' : 'El conductor canceló. Pide otro en un toque.', url: esPasajero ? '/driver' : '/app', tag: `viaje-${r.id}` });
    if (action === 'complete') await avisar([r.passenger_id], { titulo: 'Llegaste a tu destino', cuerpo: 'Califica tu viaje y revisa que no olvides nada.', url: '/app/trip', tag: `viaje-${r.id}` });
  } catch {}
  return NextResponse.json({ ok: true, data: ride });
}
