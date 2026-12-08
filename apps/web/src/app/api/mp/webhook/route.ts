import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { firmaValida, leerPago, mpActivo } from '@/lib/mercadopago';
import { avisarPago } from '@/lib/correo-pagos';

export const dynamic = 'force-dynamic';

// Aviso de Mercado Pago: se confirma el pago leyendo a Mercado Pago (no se confía en el cuerpo) y se liquidan los cargos.
export async function POST(req: NextRequest) {
  if (!mpActivo()) return NextResponse.json({ ok: true, ignorado: 'mp inactivo' });
  const url = new URL(req.url);
  const body = await req.json().catch(() => ({} as any));
  const tipo = body?.type || url.searchParams.get('type') || url.searchParams.get('topic');
  const id = String(body?.data?.id || url.searchParams.get('data.id') || url.searchParams.get('id') || '');
  if (tipo !== 'payment' || !id) return NextResponse.json({ ok: true });
  if (!firmaValida(req.headers, id)) return NextResponse.json({ error: 'firma inválida' }, { status: 401 });

  const pago: any = await leerPago(id).catch(() => null);
  if (!pago?.external_reference) return NextResponse.json({ ok: true });
  const sql = getDb();
  const [p] = await sql.query(`SELECT * FROM driver_pagos WHERE id=$1`, [pago.external_reference]) as any[];
  if (!p) return NextResponse.json({ ok: true });
  if (pago.status === 'approved') {
    if (Math.abs(Number(pago.transaction_amount) - Number(p.monto)) > 0.5) {
      console.error('[MP] monto distinto', pago.id, pago.transaction_amount, p.monto);
      return NextResponse.json({ ok: true, aviso: 'monto distinto' });
    }
    await sql.query(`UPDATE driver_pagos SET estado='aprobado', mp_payment_id=$2, updated_at=NOW() WHERE id=$1`, [p.id, String(pago.id)]);
    const liquidados = await sql.query(
      `UPDATE driver_cargos SET estado='pagado', pagado_at=NOW(), referencia=$2 WHERE id = ANY($1::uuid[]) AND estado='pendiente' RETURNING monto`,
      [p.cargo_ids, `Mercado Pago ${pago.id}`]) as any[];
    if (liquidados.length) {
      await avisarPago(sql, p.driver_id, { monto: Number(pago.transaction_amount), cargos: liquidados.length,
        medio: 'Mercado Pago', referencia: String(pago.id), clave: `mp-${pago.id}` });
    }
  } else if (['rejected', 'cancelled'].includes(pago.status)) {
    await sql.query(`UPDATE driver_pagos SET estado='rechazado', mp_payment_id=$2, updated_at=NOW() WHERE id=$1`, [p.id, String(pago.id)]);
  }
  return NextResponse.json({ ok: true });
}
