import { NextRequest, NextResponse } from 'next/server';
import { isAdmin } from '@/lib/admin-auth';
import { getDb } from '@/lib/db';
import { asegurarCuotaSemanal } from '@/lib/cuotas';
import { avisarPago } from '@/lib/correo-pagos';

export const dynamic = 'force-dynamic';

// Panel: lo que debe cada conductor (cuota semanal + $10 por servicio) y registrar pagos.
export async function GET() {
  if (!(await isAdmin())) return NextResponse.json({ error: 'Requiere rol admin' }, { status: 403 });
  const sql = getDb();
  const aprobados = await sql.query(`SELECT id FROM drivers WHERE is_approved=true`) as any[];
  for (const d of aprobados) await asegurarCuotaSemanal(sql, d.id);
  const rows = await sql.query(
    `SELECT d.id, u.name, u.email, u.phone, d.is_online,
            COALESCE(SUM(c.monto) FILTER (WHERE c.estado='pendiente'),0)::float AS saldo,
            COALESCE(SUM(c.monto) FILTER (WHERE c.estado='pagado'),0)::float AS pagado,
            COUNT(c.*) FILTER (WHERE c.tipo='servicio')::int AS servicios,
            MAX(c.pagado_at) AS ultimo_pago
     FROM drivers d JOIN users u ON u.id=d.user_id
     LEFT JOIN driver_cargos c ON c.driver_id=d.id
     WHERE d.is_approved=true
     GROUP BY d.id, u.name, u.email, u.phone, d.is_online
     ORDER BY saldo DESC, u.name`) as any[];
  const total = rows.reduce((a: number, r: any) => a + Number(r.saldo), 0);
  return NextResponse.json({ ok: true, data: { conductores: rows, por_cobrar: total } });
}

// Registrar pago: liquida todos los cargos pendientes del conductor (o los indicados).
export async function POST(req: NextRequest) {
  if (!(await isAdmin())) return NextResponse.json({ error: 'Requiere rol admin' }, { status: 403 });
  const { driverId, referencia, accion } = await req.json().catch(() => ({}));
  if (!driverId) return NextResponse.json({ error: 'Falta el conductor' }, { status: 400 });
  const sql = getDb();
  const estado = accion === 'condonar' ? 'condonado' : 'pagado';
  const rows = await sql.query(
    `UPDATE driver_cargos SET estado=$2, pagado_at=NOW(), referencia=$3
     WHERE driver_id=$1 AND estado='pendiente' RETURNING monto`,
    [driverId, estado, String(referencia ?? '').slice(0, 120) || null]) as any[];
  const monto = rows.reduce((a: number, r: any) => a + Number(r.monto), 0);
  if (estado === 'pagado' && rows.length) {
    await avisarPago(sql, driverId, { monto, cargos: rows.length, medio: 'Registrado por RideMe',
      referencia: String(referencia ?? '').slice(0, 120) || null, clave: `admin-${driverId}-${Date.now()}` });
  }
  return NextResponse.json({ ok: true, liquidado: monto, cargos: rows.length });
}
