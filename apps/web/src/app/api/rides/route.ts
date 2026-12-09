import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { getDb } from '@/lib/db';
import { avisar } from '@/lib/push';
import { LEGAL_VERSION } from '@/lib/marca';
import { getOrCreateDbUser } from '@/lib/db-user';

export const dynamic = 'force-dynamic';

// POST /api/rides — pasajero solicita un viaje
export async function POST(req: NextRequest) {
  const { userId } = auth();
  if (!userId) return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
  const dbUser = await getOrCreateDbUser();
  if (!dbUser) return NextResponse.json({ error: 'Usuario no encontrado' }, { status: 404 });
  const body = await req.json().catch(() => ({}));
  // La app manda standard/comfort/xl; la base guarda el tipo de vehículo (sedan/suv/van).
  const VEHICULO: Record<string, string> = { standard: 'sedan', comfort: 'suv', xl: 'van', sedan: 'sedan', suv: 'suv', van: 'van', motorcycle: 'motorcycle' };
  const PAGO: Record<string, string> = { cash: 'cash', card: 'card', mercado_pago: 'mercado_pago' };
  const precio = Math.round(Number(body.proposedPrice) * 100) / 100;
  const num = (v: any) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
  if (!body.originAddress || !body.destinationAddress) return NextResponse.json({ error: 'Escribe origen y destino' }, { status: 400 });
  if (!Number.isFinite(precio) || precio < 20 || precio > 20000) return NextResponse.json({ error: 'Propón un precio válido' }, { status: 400 });
  const sql = getDb();
  // Una búsqueda que nadie tomó en 30 minutos ya no está viva: se cierra sola para no estorbar el siguiente viaje.
  await sql.query(
    `UPDATE rides SET status='cancelled', cancelled_at=NOW(), cancel_reason='Sin chofer: la búsqueda expiró', cancelled_by='passenger', updated_at=NOW()
     WHERE passenger_id=$1 AND driver_id IS NULL AND status IN ('searching','negotiating') AND created_at < NOW() - INTERVAL '30 minutes'`, [dbUser.id]);
  const [abierto] = await sql.query(
    `SELECT id, status FROM rides WHERE passenger_id=$1 AND status IN ('searching','negotiating','accepted','driver_en_route','arrived','in_progress') ORDER BY created_at DESC LIMIT 1`, [dbUser.id]) as any[];
  if (abierto) return NextResponse.json({ error: 'Ya tienes un viaje en curso', data: { ride_id: abierto.id, status: abierto.status } }, { status: 409 });
  const [ride] = await sql.query(
    `INSERT INTO rides
      (passenger_id, origin_address, origin_latitude, origin_longitude,
       destination_address, destination_latitude, destination_longitude,
       proposed_price, payment_method, vehicle_type, is_scheduled, scheduled_for,
       ride_type, shared_ride, invoice_requested, estimated_km, estimated_minutes)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::payment_method_type,$10::vehicle_type,$11,$12,$13,$14,$15,$16,$17)
     RETURNING *`,
    [
      dbUser.id,
      String(body.originAddress).slice(0, 300), num(body.originLatitude), num(body.originLongitude),
      String(body.destinationAddress).slice(0, 300), num(body.destinationLatitude), num(body.destinationLongitude),
      precio, PAGO[body.paymentMethod] ?? 'cash',
      VEHICULO[body.vehicleType] ?? 'sedan',
      !!body.isScheduled, body.scheduledFor ?? null,
      ['standard', 'airport', 'shared'].includes(body.rideType) ? body.rideType : 'standard',
      body.rideType === 'shared', !!body.invoiceRequested,
      num(body.estimatedKm), num(body.estimatedMinutes) === null ? null : Math.round(Number(body.estimatedMinutes)),
    ]
  ) as any[];
  // Pedir un viaje implica aceptar términos y aviso de privacidad (la línea está junto al botón). Queda registrado.
  try {
    for (const d of ['terminos', 'privacidad'])
      await sql.query(`INSERT INTO legal_aceptaciones(user_id, documento, version, ip, user_agent) VALUES ($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING`,
        [dbUser.id, d, LEGAL_VERSION, (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || null, (req.headers.get('user-agent') || '').slice(0, 300)]);
  } catch {}
  // Aviso a conductores aprobados, en línea y a menos de 15 km del origen
  try {
    if (ride?.origin_latitude) {
      const cerca = await sql.query(
        `SELECT d.user_id FROM drivers d WHERE d.is_approved AND d.is_online
           AND d.current_latitude IS NOT NULL AND d.current_location_updated_at > NOW() - INTERVAL '30 minutes'
           AND 6371*acos(LEAST(1, cos(radians($1))*cos(radians(d.current_latitude))*cos(radians(d.current_longitude)-radians($2))
               + sin(radians($1))*sin(radians(d.current_latitude)))) <= 15
         LIMIT 60`, [Number(ride.origin_latitude), Number(ride.origin_longitude)]) as any[];
      await avisar(cerca.map((c: any) => c.user_id), { titulo: `Viaje nuevo · $${Number(ride.proposed_price).toFixed(0)}`,
        cuerpo: `${ride.origin_address} → ${ride.destination_address}`, url: '/driver', tag: `viaje-${ride.id}`, vibrar: [80, 60, 80, 60, 160] });
    }
  } catch (e) { console.error('[push viaje nuevo]', e); }
  return NextResponse.json({ ok: true, data: { ride } });
}

// GET /api/rides — viajes del pasajero actual
export async function GET() {
  const { userId } = auth();
  if (!userId) return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
  const dbUser = await getOrCreateDbUser();
  if (!dbUser) return NextResponse.json({ ok: true, data: [] });
  const sql = getDb();
  const rows = await sql.query(
    `SELECT r.*, u.name AS driver_name, v.make, v.model, v.color, v.plate_number
     FROM rides r
     LEFT JOIN drivers d ON d.id = r.driver_id
     LEFT JOIN users u ON u.id = d.user_id
     LEFT JOIN vehicles v ON v.driver_id = d.id AND v.is_active=true
     WHERE r.passenger_id = $1 ORDER BY r.created_at DESC LIMIT 20`, [dbUser.id]
  ) as any[];
  return NextResponse.json({ ok: true, data: rows });
}
