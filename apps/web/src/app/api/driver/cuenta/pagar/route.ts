import { NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { getDb } from '@/lib/db';
import { getOrCreateDbUser } from '@/lib/db-user';
import { crearPreferencia, mpActivo } from '@/lib/mercadopago';

export const dynamic = 'force-dynamic';

// El conductor paga con Mercado Pago todo lo que tiene pendiente (cuota semanal + $10 por servicio).
export async function POST() {
  const { userId } = auth();
  if (!userId) return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
  if (!mpActivo()) return NextResponse.json({ error: 'El pago en línea aún no está activo. Paga a tu operador.' }, { status: 503 });
  const dbUser = await getOrCreateDbUser();
  if (!dbUser) return NextResponse.json({ error: 'Usuario no encontrado' }, { status: 404 });
  const sql = getDb();
  const [d] = await sql.query(`SELECT id FROM drivers WHERE user_id=$1 LIMIT 1`, [dbUser.id]) as any[];
  if (!d) return NextResponse.json({ error: 'No eres conductor' }, { status: 403 });
  const cargos = await sql.query(`SELECT id, monto FROM driver_cargos WHERE driver_id=$1 AND estado='pendiente'`, [d.id]) as any[];
  const monto = Math.round(cargos.reduce((a: number, c: any) => a + Number(c.monto), 0) * 100) / 100;
  if (monto <= 0) return NextResponse.json({ error: 'No tienes saldo pendiente' }, { status: 400 });
  const [pago] = await sql.query(
    `INSERT INTO driver_pagos(driver_id, monto, cargo_ids) VALUES ($1,$2,$3::uuid[]) RETURNING id`,
    [d.id, monto, cargos.map((c: any) => c.id)]) as any[];
  try {
    const pref = await crearPreferencia({ pagoId: pago.id, monto, titulo: `Cuotas de conductor (${cargos.length} cargo${cargos.length === 1 ? '' : 's'})`, correo: dbUser.email });
    await sql.query(`UPDATE driver_pagos SET preference_id=$2, updated_at=NOW() WHERE id=$1`, [pago.id, pref.id]);
    return NextResponse.json({ ok: true, url: pref.url, monto });
  } catch (e: any) {
    await sql.query(`UPDATE driver_pagos SET estado='rechazado', updated_at=NOW() WHERE id=$1`, [pago.id]);
    console.error('[MP preferencia]', e?.message);
    return NextResponse.json({ error: 'Mercado Pago no respondió. Intenta de nuevo.' }, { status: 502 });
  }
}
