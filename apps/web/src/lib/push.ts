// Notificaciones push (Web Push con VAPID). Vulcano, 8-dic-2026.
import webpush from 'web-push';
import { getDb } from './db';

let listo = false;
function configurar() {
  if (listo) return true;
  const pub = process.env.VAPID_PUBLIC_KEY || process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) return false;
  webpush.setVapidDetails(`mailto:${process.env.NEXT_PUBLIC_MARCA_CORREO_SOPORTE || 'soporte@rideme.ink'}`, pub, priv);
  listo = true;
  return true;
}

export type Aviso = { titulo: string; cuerpo: string; url?: string; tag?: string; vibrar?: number[] };

/** Manda el aviso a todos los dispositivos de esos usuarios (ids de la tabla users). Nunca truena el flujo. */
export async function avisar(userIds: (string | null | undefined)[], aviso: Aviso) {
  const ids = Array.from(new Set(userIds.filter(Boolean))) as string[];
  if (!ids.length || !configurar()) return 0;
  const sql = getDb();
  const subs = await sql.query(
    `SELECT s.* FROM push_subscriptions s JOIN users u ON u.id=s.user_id
     WHERE s.user_id = ANY($1::uuid[]) AND u.deleted_at IS NULL AND COALESCE(u.notifications_enabled,true)`, [ids]) as any[];
  let enviados = 0;
  await Promise.all(subs.map(async (s) => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        JSON.stringify({ title: aviso.titulo, body: aviso.cuerpo, url: aviso.url || '/', tag: aviso.tag, vibrate: aviso.vibrar }),
        { TTL: 120, urgency: 'high' });
      enviados++;
    } catch (e: any) {
      if (e?.statusCode === 404 || e?.statusCode === 410) await sql.query(`DELETE FROM push_subscriptions WHERE id=$1`, [s.id]);
    }
  }));
  return enviados;
}

/** user_id del conductor a partir de drivers.id */
export async function userDeConductor(driverId?: string | null) {
  if (!driverId) return null;
  const [d] = await getDb().query(`SELECT user_id FROM drivers WHERE id=$1`, [driverId]) as any[];
  return d?.user_id ?? null;
}
