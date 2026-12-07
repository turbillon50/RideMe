import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { getDb } from '@/lib/db';
import { getOrCreateDbUser } from '@/lib/db-user';

export const dynamic = 'force-dynamic';

// Contraofertas de los conductores para el viaje del pasajero.
export async function GET(_: NextRequest, { params }: { params: { id: string } }) {
  const { userId } = auth();
  if (!userId) return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
  const dbUser = await getOrCreateDbUser();
  if (!dbUser) return NextResponse.json({ error: 'Usuario no encontrado' }, { status: 404 });
  const sql = getDb();
  const rows = await sql.query(
    `SELECT o.id, o.price, o.status, o.created_at, u.name AS driver_name, d.rating_average, d.total_trips,
            v.make, v.model, v.color, v.plate_number
     FROM ride_offers o
     JOIN rides r ON r.id = o.ride_id AND r.passenger_id = $2
     JOIN drivers d ON d.id = o.driver_id
     JOIN users u ON u.id = d.user_id
     LEFT JOIN vehicles v ON v.driver_id = d.id AND v.is_active = true
     WHERE o.ride_id = $1 AND o.status = 'pendiente'
     ORDER BY o.price ASC, o.created_at ASC`, [params.id, dbUser.id]) as any[];
  return NextResponse.json({ ok: true, data: rows });
}
