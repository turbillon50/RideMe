import { NextResponse } from 'next/server';
import { auth, clerkClient } from '@clerk/nextjs/server';
import { getDb } from '@/lib/db';
import { getOrCreateDbUser } from '@/lib/db-user';

export const dynamic = 'force-dynamic';

// Baja de cuenta desde la app (requisito de Google Play y App Store).
// Borra los datos personales; conserva viajes y cargos sin datos que identifiquen a la persona (obligaciones fiscales).
export async function DELETE() {
  const { userId } = auth();
  if (!userId) return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
  const u = await getOrCreateDbUser();
  if (!u) return NextResponse.json({ error: 'Usuario no encontrado' }, { status: 404 });
  const sql = getDb();
  await sql.query(`UPDATE rides SET status='cancelled', cancelled_at=NOW(), cancel_reason='Cuenta eliminada', cancelled_by='passenger', updated_at=NOW()
                   WHERE passenger_id=$1 AND status IN ('searching','negotiating','accepted','driver_en_route','arrived')`, [u.id]);
  await sql.query(`UPDATE drivers SET is_online=false, current_latitude=NULL, current_longitude=NULL, avatar_url=NULL, license_number=NULL, updated_at=NOW() WHERE user_id=$1`, [u.id]);
  await sql.query(`DELETE FROM push_subscriptions WHERE user_id=$1`, [u.id]);
  await sql.query(`UPDATE rides SET share_token=NULL WHERE passenger_id=$1`, [u.id]);
  await sql.query(
    `UPDATE users SET email=$2, name='Cuenta eliminada', first_name=NULL, last_name=NULL, phone=NULL, avatar_url=NULL,
            home_address=NULL, home_lat=NULL, home_lng=NULL, work_address=NULL, work_lat=NULL, work_lng=NULL,
            contacto_confianza_nombre=NULL, contacto_confianza_telefono=NULL, clerk_id=NULL,
            is_active=false, notifications_enabled=false, deleted_at=NOW(), updated_at=NOW()
      WHERE id=$1`, [u.id, `eliminado-${u.id}@baja.invalid`]);
  try { await clerkClient.users.deleteUser(userId); } catch (e) { console.error('[baja clerk]', e); }
  return NextResponse.json({ ok: true });
}
