import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { getDb } from '@/lib/db';
import { getOrCreateDbUser } from '@/lib/db-user';

export const dynamic = 'force-dynamic';

async function conductor() {
  const { userId } = auth();
  if (!userId) return null;
  const dbUser = await getOrCreateDbUser();
  if (!dbUser) return null;
  const sql = getDb();
  const [d] = await sql.query(`SELECT id FROM drivers WHERE user_id=$1 LIMIT 1`, [dbUser.id]) as any[];
  return d ? { sql, dbUser, driverId: d.id as string } : null;
}

// Perfil del conductor con su vehículo.
export async function GET() {
  const c = await conductor();
  if (!c) return NextResponse.json({ error: 'No eres conductor' }, { status: 403 });
  const [p] = await c.sql.query(
    `SELECT u.name, u.email, u.phone, d.license_number, d.is_approved AS is_verified, d.approval_status,
            d.rating_average AS rating, d.total_trips,
            v.make AS vehicle_make, v.model AS vehicle_model, v.year AS vehicle_year, v.color AS vehicle_color, v.plate_number
     FROM drivers d JOIN users u ON u.id=d.user_id
     LEFT JOIN vehicles v ON v.driver_id=d.id AND v.is_active=true
     WHERE d.id=$1`, [c.driverId]) as any[];
  return NextResponse.json({ ok: true, data: p });
}

// El conductor actualiza color y placa de su vehículo.
export async function PUT(req: NextRequest) {
  const c = await conductor();
  if (!c) return NextResponse.json({ error: 'No eres conductor' }, { status: 403 });
  const b = await req.json().catch(() => ({}));
  const color = String(b.vehicle_color ?? '').trim().slice(0, 40);
  const placa = String(b.plate_number ?? '').trim().toUpperCase().slice(0, 15);
  const [v] = await c.sql.query(`SELECT id FROM vehicles WHERE driver_id=$1 AND is_active=true LIMIT 1`, [c.driverId]) as any[];
  if (v) await c.sql.query(`UPDATE vehicles SET color=$2, plate_number=$3 WHERE id=$1`, [v.id, color || null, placa || null]);
  else await c.sql.query(`INSERT INTO vehicles(driver_id, color, plate_number, is_active) VALUES ($1,$2,$3,true)`, [c.driverId, color || null, placa || null]);
  return NextResponse.json({ ok: true });
}
