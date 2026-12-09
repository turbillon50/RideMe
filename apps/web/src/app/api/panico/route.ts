import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'crypto';
import { Resend } from 'resend';
import { getDb } from '@/lib/db';
import { getOrCreateDbUser } from '@/lib/db-user';

export const dynamic = 'force-dynamic';

// Botón de pánico (Luis 8-dic-2026). activar: registra la alerta, abre una conversación urgente en
// Soporte en vivo (le llega a una persona en el panel, no a la IA) y manda correo. ubicacion: actualiza
// la posición mientras la alerta sigue abierta. cancelar: la persona dice que ya está bien.
const mapa = (lat?: number, lng?: number) => (lat != null && lng != null ? `https://maps.google.com/?q=${lat},${lng}` : '');

export async function POST(req: NextRequest) {
  const u = await getOrCreateDbUser();
  if (!u) return NextResponse.json({ error: 'Entra a tu cuenta' }, { status: 401 });
  const b = await req.json().catch(() => ({}));
  const accion = b.accion === 'ubicacion' || b.accion === 'cancelar' ? b.accion : 'activar';
  const lat = Number.isFinite(b.lat) ? Number(b.lat) : null;
  const lng = Number.isFinite(b.lng) ? Number(b.lng) : null;
  const rideId = typeof b.rideId === 'string' && /^[0-9a-f-]{36}$/i.test(b.rideId) ? b.rideId : null;
  const rol = b.rol === 'conductor' ? 'conductor' : 'pasajero';
  const sql = getDb() as any;

  if (accion !== 'activar') {
    const [a] = await sql.query(`SELECT * FROM alertas_panico WHERE user_id = $1 AND estado = 'activa' ORDER BY creada DESC LIMIT 1`, [u.id]);
    if (!a) return NextResponse.json({ ok: true });
    if (accion === 'ubicacion') {
      await sql.query(`UPDATE alertas_panico SET lat = coalesce($2, lat), lng = coalesce($3, lng), actualizada = now() WHERE id = $1`, [a.id, lat, lng]);
      return NextResponse.json({ ok: true, id: a.id });
    }
    await sql.query(`UPDATE alertas_panico SET estado = 'falsa', actualizada = now() WHERE id = $1`, [a.id]);
    if (a.hilo) await sql.query(
      `INSERT INTO mensajes (hilo, cliente_nombre, texto, por_persona, leido, autor, user_id) VALUES ($1, $2, $3, false, false, 'cliente', $4)`,
      [a.hilo, u.name || u.email, 'Ya estoy bien. Cancelé la alerta de pánico.', u.id]);
    return NextResponse.json({ ok: true });
  }

  // Datos del viaje para que quien atiende sepa con quién va
  let viaje = '';
  if (rideId) {
    const [r] = await sql.query(
      `SELECT r.origin_address, r.destination_address, du.name AS chofer, v.plate_number AS placas
         FROM rides r LEFT JOIN drivers d ON d.id = r.driver_id LEFT JOIN users du ON du.id = d.user_id
         LEFT JOIN vehicles v ON v.driver_id = d.id AND v.is_active = true
        WHERE r.id = $1`, [rideId]).catch(() => [null]);
    if (r) viaje = `Viaje: ${r.origin_address || '?'} → ${r.destination_address || '?'}${r.chofer ? ` · Chofer: ${r.chofer}` : ''}${r.placas ? ` · Placas: ${r.placas}` : ''}`;
  }

  // Conversación urgente en Soporte en vivo, directo a persona
  let [h] = await sql.query(`SELECT hilo FROM soporte_hilos WHERE user_id = $1 AND modo <> 'cerrado' ORDER BY actualizado DESC LIMIT 1`, [u.id]);
  if (!h) [h] = await sql.query(`INSERT INTO soporte_hilos (hilo, user_id, rol, modo, motivo) VALUES ($1, $2, $3, 'persona', 'pánico') RETURNING hilo`, [`rm-${randomUUID()}`, u.id, rol]);
  else await sql.query(`UPDATE soporte_hilos SET modo = 'persona', motivo = 'pánico', actualizado = now() WHERE hilo = $1`, [h.hilo]);
  const texto = `ALERTA DE PÁNICO (${rol}). ${viaje}${mapa(lat ?? undefined, lng ?? undefined) ? `\nUbicación: ${mapa(lat ?? undefined, lng ?? undefined)}` : '\nSin ubicación (GPS apagado).'}`;
  await sql.query(`INSERT INTO mensajes (hilo, cliente_nombre, texto, por_persona, leido, autor, user_id) VALUES ($1, $2, $3, false, false, 'cliente', $4)`,
    [h.hilo, u.name || u.email, texto, u.id]);

  const [a] = await sql.query(
    `INSERT INTO alertas_panico (user_id, rol, ride_id, lat, lng, hilo) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
    [u.id, rol, rideId, lat, lng, h.hilo]);

  try {
    const k = process.env.RESEND_API_KEY;
    const para = (process.env.SOPORTE_AVISO || process.env.PAGOS_COPIA || '').split(',').map((s) => s.trim()).filter(Boolean);
    if (k && para.length) {
      const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
      await new Resend(k).emails.send({
        from: 'RideMe Alertas <soporte@rideme.ink>', to: para,
        subject: `URGENTE · Botón de pánico: ${u.name || u.email}`,
        headers: { 'X-Priority': '1' },
        html: `<div style="font-family:Arial,sans-serif;background:#000;color:#fff;padding:24px;border-radius:14px">
          <h2 style="color:#FF4D4D;margin:0 0 10px">Alerta de pánico</h2>
          <p><strong>${esc(u.name || u.email)}</strong> (${rol}) activó el botón de pánico.</p>
          ${viaje ? `<p>${esc(viaje)}</p>` : ''}
          ${lat != null ? `<p><a style="color:#D6FF3A" href="${mapa(lat, lng ?? undefined)}">Ver ubicación en el mapa</a></p>` : '<p>Sin ubicación (GPS apagado).</p>'}
          <p style="color:#C4CEBC">Atiéndela desde el panel, en Soporte en vivo. Si no contesta, llama al 911.</p></div>`,
      });
    }
  } catch { /* el correo no frena la alerta */ }

  return NextResponse.json({ ok: true, id: a.id });
}
