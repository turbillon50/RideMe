import { NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { getDb } from '@/lib/db';
import { getOrCreateDbUser } from '@/lib/db-user';
import { asegurarCuotaSemanal, estadoDeCuenta } from '@/lib/cuotas';
import { mpActivo } from '@/lib/mercadopago';

export const dynamic = 'force-dynamic';

// Estado de cuenta del conductor: cuota semanal y $10 por servicio.
export async function GET() {
  const { userId } = auth();
  if (!userId) return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
  const dbUser = await getOrCreateDbUser();
  if (!dbUser) return NextResponse.json({ error: 'Usuario no encontrado' }, { status: 404 });
  const sql = getDb();
  const [d] = await sql.query(`SELECT id, is_approved, approval_status FROM drivers WHERE user_id=$1 LIMIT 1`, [dbUser.id]) as any[];
  if (!d) return NextResponse.json({ error: 'No eres conductor' }, { status: 403 });
  await asegurarCuotaSemanal(sql, d.id);
  return NextResponse.json({ ok: true, data: { aprobado: d.is_approved, estado_alta: d.approval_status, pago_en_linea: mpActivo(), ...(await estadoDeCuenta(sql, d.id)) } });
}
