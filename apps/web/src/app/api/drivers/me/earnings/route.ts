import { NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { getDb } from '@/lib/db';
import { getOrCreateDbUser } from '@/lib/db-user';

export const dynamic = 'force-dynamic';

// Ganancias del conductor por día, semana y mes (viajes completados).
export async function GET() {
  const { userId } = auth();
  if (!userId) return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
  const dbUser = await getOrCreateDbUser();
  const vacio = { today_gross: 0, today_trips: 0, week_gross: 0, week_trips: 0, month_gross: 0, month_trips: 0, total_trips: 0 };
  if (!dbUser) return NextResponse.json({ ok: true, data: vacio });
  const sql = getDb();
  const [row] = await sql.query(
    `SELECT
       COALESCE(SUM(COALESCE(r.final_price,r.proposed_price)) FILTER (WHERE r.completed_at >= date_trunc('day', NOW() AT TIME ZONE 'America/Merida') AT TIME ZONE 'America/Merida'),0)::float AS today_gross,
       COUNT(*) FILTER (WHERE r.completed_at >= date_trunc('day', NOW() AT TIME ZONE 'America/Merida') AT TIME ZONE 'America/Merida')::int AS today_trips,
       COALESCE(SUM(COALESCE(r.final_price,r.proposed_price)) FILTER (WHERE r.completed_at > NOW()-INTERVAL '7 days'),0)::float AS week_gross,
       COUNT(*) FILTER (WHERE r.completed_at > NOW()-INTERVAL '7 days')::int AS week_trips,
       COALESCE(SUM(COALESCE(r.final_price,r.proposed_price)) FILTER (WHERE r.completed_at > NOW()-INTERVAL '30 days'),0)::float AS month_gross,
       COUNT(*) FILTER (WHERE r.completed_at > NOW()-INTERVAL '30 days')::int AS month_trips,
       COUNT(*)::int AS total_trips
     FROM rides r JOIN drivers d ON d.id=r.driver_id
     WHERE d.user_id=$1 AND r.status='completed'`, [dbUser.id]) as any[];
  return NextResponse.json({ ok: true, data: row ?? vacio });
}
