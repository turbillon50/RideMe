import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';

export const dynamic = 'force-dynamic';

// Vista pública del viaje compartido: solo lo necesario para seguirlo, nada de teléfonos ni correos.
export async function GET(_: NextRequest, { params }: { params: { token: string } }) {
  if (!/^[A-Za-z0-9_-]{12,40}$/.test(params.token)) return NextResponse.json({ error: 'Liga inválida' }, { status: 404 });
  const [r] = await getDb().query(
    `SELECT r.status, r.origin_address, r.destination_address, r.origin_latitude, r.origin_longitude,
            r.destination_latitude, r.destination_longitude, r.started_at, r.completed_at, r.updated_at,
            split_part(COALESCE(du.name, du.first_name, ''), ' ', 1) AS conductor,
            split_part(COALESCE(pu.name, pu.first_name, ''), ' ', 1) AS pasajero,
            v.make, v.model, v.color, v.plate_number,
            d.current_latitude AS driver_lat, d.current_longitude AS driver_lng, d.current_location_updated_at,
            d.rating_average
       FROM rides r
       LEFT JOIN users pu ON pu.id = r.passenger_id
       LEFT JOIN drivers d ON d.id = r.driver_id
       LEFT JOIN users du ON du.id = d.user_id
       LEFT JOIN vehicles v ON v.driver_id = d.id AND v.is_active = true
      WHERE r.share_token = $1`, [params.token]) as any[];
  if (!r) return NextResponse.json({ error: 'Este viaje ya no se comparte' }, { status: 404 });
  const activo = ['accepted', 'driver_en_route', 'arrived', 'in_progress'].includes(r.status);
  if (!activo) { r.driver_lat = null; r.driver_lng = null; }
  return NextResponse.json({ ok: true, data: { ...r, activo } }, { headers: { 'Cache-Control': 'no-store' } });
}
