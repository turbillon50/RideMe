import { NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { getDb } from '@/lib/db';
import { getOrCreateDbUser } from '@/lib/db-user';
import { CENTRO_MX } from '@/lib/zona';

export const dynamic = 'force-dynamic';

export async function GET() {
  const { userId } = auth();
  if (!userId) return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
  const dbUser = await getOrCreateDbUser();
  if (!dbUser) return NextResponse.json({ data: [] });
  const sql = getDb();

  // Buscar rides en searching cerca del driver
  const [driver] = await sql.query(
    `SELECT d.id, d.is_online, d.current_latitude, d.current_longitude, d.is_approved
     FROM drivers d WHERE d.user_id=$1 LIMIT 1`, [dbUser.id]
  ) as any[];

  if (!driver?.is_online || !driver?.is_approved) return NextResponse.json({ data: [] });

  const lat = Number(driver.current_latitude ?? CENTRO_MX.lat);
  const lng = Number(driver.current_longitude ?? CENTRO_MX.lng);

  // Viajes buscando conductor a 15 km o menos; sin los que este conductor ya pasó. Incluye su contraoferta si la hizo.
  const rides = await sql.query(
    `SELECT * FROM (
       SELECT r.*, u.name AS passenger_name,
         (6371000 * acos(LEAST(1, cos(radians($1))*cos(radians(r.origin_latitude))*cos(radians(r.origin_longitude)-radians($2))+sin(radians($1))*sin(radians(r.origin_latitude))))) AS distance_m,
         o.price AS mi_oferta, o.status AS mi_oferta_estado
       FROM rides r
       JOIN users u ON u.id = r.passenger_id
       LEFT JOIN ride_offers o ON o.ride_id = r.id AND o.driver_id = $3
       WHERE r.status = 'searching' AND r.driver_id IS NULL
         AND r.created_at > NOW() - INTERVAL '30 minutes'
         AND r.origin_latitude IS NOT NULL
         AND NOT EXISTS (SELECT 1 FROM ride_skips s WHERE s.ride_id = r.id AND s.driver_id = $3)
     ) x WHERE distance_m <= 15000
     ORDER BY distance_m LIMIT 3`,
    [lat, lng, driver.id]
  ) as any[];

  return NextResponse.json({ ok: true, data: rides });
}
