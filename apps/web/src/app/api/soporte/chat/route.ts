import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'crypto';
import { Resend } from 'resend';
import { getDb } from '@/lib/db';
import { getOrCreateDbUser } from '@/lib/db-user';
import { contextoDe, responder, type Turno } from '@/lib/soporte-ia';

export const dynamic = 'force-dynamic';
export const maxDuration = 45;

// Soporte en vivo: la conversación activa de quien escribe (una por persona; se reabre si estaba cerrada).
async function hiloDe(sql: any, userId: string, rol: string, crear: boolean) {
  const [h] = await sql.query(
    `SELECT * FROM soporte_hilos WHERE user_id = $1 AND modo <> 'cerrado' ORDER BY actualizado DESC LIMIT 1`, [userId]);
  if (h || !crear) return h || null;
  const [n] = await sql.query(
    `INSERT INTO soporte_hilos (hilo, user_id, rol) VALUES ($1, $2, $3) RETURNING *`, [`rm-${randomUUID()}`, userId, rol]);
  return n;
}

async function mensajesDe(sql: any, hilo: string) {
  return sql.query(
    `SELECT id, autor, texto, cuando FROM mensajes WHERE hilo = $1 AND borrado = false ORDER BY cuando ASC LIMIT 200`, [hilo]);
}

export async function GET() {
  const u = await getOrCreateDbUser();
  if (!u) return NextResponse.json({ error: 'Entra a tu cuenta para hablar con soporte.' }, { status: 401 });
  const sql = getDb();
  const h = await hiloDe(sql, u.id, 'pasajero', false);
  return NextResponse.json({ ok: true, modo: h?.modo || 'ia', mensajes: h ? await mensajesDe(sql, h.hilo) : [] });
}

export async function POST(req: NextRequest) {
  const u = await getOrCreateDbUser();
  if (!u) return NextResponse.json({ error: 'Entra a tu cuenta para hablar con soporte.' }, { status: 401 });
  const { texto } = await req.json().catch(() => ({}));
  const limpio = String(texto || '').trim().slice(0, 1500);
  if (!limpio) return NextResponse.json({ error: 'Escribe tu mensaje.' }, { status: 400 });

  const sql = getDb();
  const ctx = await contextoDe(sql, u.id);
  const h = await hiloDe(sql, u.id, ctx.rol, true);
  const [yo] = await sql.query(`SELECT COALESCE(NULLIF(name,''), first_name, email) AS n FROM users WHERE id=$1`, [u.id]) as any[];
  const nombre = `${yo?.n || 'Usuario'} (${ctx.rol})`;

  // Freno sencillo: no más de 20 mensajes por minuto por persona.
  const [r] = await sql.query(
    `SELECT COUNT(*)::int AS c FROM mensajes WHERE hilo = $1 AND autor = 'cliente' AND cuando > now() - interval '1 minute'`, [h.hilo]) as any[];
  if (r.c >= 20) return NextResponse.json({ error: 'Vas muy rápido. Espera un momento.' }, { status: 429 });

  await sql.query(
    `INSERT INTO mensajes (hilo, cliente_nombre, texto, por_persona, leido, autor, user_id)
     VALUES ($1, $2, $3, false, false, 'cliente', $4)`, [h.hilo, nombre, limpio, u.id]);
  await sql.query(`UPDATE soporte_hilos SET actualizado = now() WHERE hilo = $1`, [h.hilo]);

  // Si una persona ya tomó la conversación, la IA no contesta: le toca a ella.
  if (h.modo === 'persona') {
    return NextResponse.json({ ok: true, modo: 'persona', mensajes: await mensajesDe(sql, h.hilo) });
  }

  const historial = (await mensajesDe(sql, h.hilo)).map((m: any) => ({ autor: m.autor, texto: m.texto })) as Turno[];
  const resp = await responder(ctx.texto, historial);
  await sql.query(
    `INSERT INTO mensajes (hilo, cliente_nombre, texto, por_persona, leido, autor)
     VALUES ($1, 'Asistente RideMe (IA)', $2, true, true, 'ia')`, [h.hilo, resp.texto]);

  if (resp.persona) {
    await sql.query(`UPDATE soporte_hilos SET modo = 'persona', motivo = $2, actualizado = now() WHERE hilo = $1`, [h.hilo, resp.motivo]);
    await avisarEquipo(nombre, limpio).catch((e) => console.error('[soporte] aviso', e));
  } else {
    // Lo resolvió la IA: no queda pendiente para el equipo.
    await sql.query(`UPDATE mensajes SET leido = true WHERE hilo = $1 AND autor = 'cliente' AND leido = false`, [h.hilo]);
  }
  return NextResponse.json({ ok: true, modo: resp.persona ? 'persona' : 'ia', mensajes: await mensajesDe(sql, h.hilo) });
}

async function avisarEquipo(nombre: string, texto: string) {
  const k = process.env.RESEND_API_KEY;
  const para = (process.env.SOPORTE_AVISO || process.env.PAGOS_COPIA || '').split(',').map((s) => s.trim()).filter(Boolean);
  if (!k || !para.length) return;
  const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
  await new Resend(k).emails.send({
    from: 'RideMe Soporte <soporte@rideme.ink>', to: para,
    subject: `Soporte: ${nombre} necesita a una persona`,
    html: `<div style="font-family:Arial,sans-serif;background:#0B0E0A;color:#F2F5EA;padding:24px;border-radius:14px">
      <h2 style="color:#C6F432;margin:0 0 10px">Alguien necesita a una persona</h2>
      <p><strong>${esc(nombre)}</strong> escribió:</p>
      <p style="white-space:pre-wrap;background:#13170F;padding:12px;border-radius:10px">${esc(texto)}</p>
      <p style="color:#8E9886">Contéstale desde el panel, en Soporte en vivo. Tu respuesta le aparece al momento en la app.</p></div>`,
  });
}
