import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { getDb } from '@/lib/db';
import { avisar } from '@/lib/push';
import { getOrCreateDbUser } from '@/lib/db-user';

export const dynamic = 'force-dynamic';

// El conductor propone otro precio; el pasajero decide.
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const { userId } = auth();
  if (!userId) return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
  const dbUser = await getOrCreateDbUser();
  if (!dbUser) return NextResponse.json({ error: 'Usuario no encontrado' }, { status: 404 });
  const { price } = await req.json().catch(() => ({}));
  const precio = Math.round(Number(price) * 100) / 100;
  if (!Number.isFinite(precio) || precio < 20 || precio > 20000) return NextResponse.json({ error: 'Escribe un precio válido' }, { status: 400 });
  const sql = getDb();
  const [driver] = await sql.query(`SELECT id, is_approved FROM drivers WHERE user_id=$1 LIMIT 1`, [dbUser.id]) as any[];
  if (!driver) return NextResponse.json({ error: 'No eres conductor' }, { status: 403 });
  if (!driver.is_approved) return NextResponse.json({ error: 'Tu cuenta de conductor aún no está aprobada' }, { status: 403 });
  const [ride] = await sql.query(`SELECT id, status FROM rides WHERE id=$1`, [params.id]) as any[];
  if (!ride || ride.status !== 'searching') return NextResponse.json({ error: 'Este viaje ya no está disponible' }, { status: 409 });
  const [oferta] = await sql.query(
    `INSERT INTO ride_offers(ride_id, driver_id, price) VALUES ($1,$2,$3)
     ON CONFLICT (ride_id, driver_id) DO UPDATE SET price=EXCLUDED.price, status='pendiente', updated_at=NOW()
     RETURNING *`, [params.id, driver.id, precio]) as any[];
  try { await avisar([ride.passenger_id], { titulo: 'Te hicieron una contraoferta', cuerpo: `Un conductor te lleva por $${precio.toFixed(0)}. Acepta o espera otra.`, url: '/app/offers', tag: `ofertas-${ride.id}` }); } catch {}
  return NextResponse.json({ ok: true, data: oferta });
}
