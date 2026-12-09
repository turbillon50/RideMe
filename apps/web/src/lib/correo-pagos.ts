// Correos de pagos de RideMe por Resend (dominio rideme.ink verificado).
// Recibo al conductor cuando paga (Mercado Pago o registrado por el dueño) y aviso de la cuota de cada semana.
// Copia a PAGOS_COPIA (separados por coma) para que el dueño vea cada pago.
import { Resend } from 'resend';
import { MARCA } from './marca';

type Sql = { query: (q: string, v?: any[]) => Promise<any> };

const resend = process.env.RESEND_API_KEY ? new Resend(process.env.RESEND_API_KEY) : null;
const FROM = process.env.RESEND_PAGOS_FROM || 'RideMe Pagos <pagos@rideme.ink>';
const COPIA = (process.env.PAGOS_COPIA || '').split(',').map((s) => s.trim()).filter(Boolean);
const APP = (process.env.NEXT_PUBLIC_APP_URL || 'https://rideme.ink').replace(/\/+$/, '');

const mxn = (n: number) => new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(n);
const esc = (s: string) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

function marco(titulo: string, cuerpo: string, boton?: { texto: string; url: string }) {
  return `<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;background:#000000;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
<table width="100%" cellpadding="0" cellspacing="0" style="padding:32px 16px;background:#000000;"><tr><td align="center">
<table width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#141414;border-radius:18px;border:1px solid rgba(198,244,50,.14);">
<tr><td style="padding:26px 32px;border-bottom:1px solid rgba(255,255,255,.06);">
  <span style="display:inline-block;width:34px;height:34px;line-height:34px;text-align:center;background:#C6F432;color:#000000;border-radius:10px;font-weight:900;">R</span>
  <span style="color:#FFFFFF;font-weight:800;font-size:17px;margin-left:10px;vertical-align:middle;">RideMe</span>
</td></tr>
<tr><td style="padding:30px 32px;color:#FFFFFF;">
  <h1 style="margin:0 0 14px;font-size:21px;">${titulo}</h1>
  ${cuerpo}
  ${boton ? `<a href="${boton.url}" style="display:inline-block;margin-top:22px;padding:13px 26px;background:#C6F432;color:#000000;border-radius:12px;text-decoration:none;font-weight:800;font-size:15px;">${boton.texto}</a>` : ''}
</td></tr>
<tr><td style="padding:18px 32px;border-top:1px solid rgba(255,255,255,.06);color:rgba(242,245,234,.4);font-size:11px;text-align:center;">
  ${esc(MARCA.operador)} · <a href="${APP}" style="color:#C6F432;text-decoration:none;">${MARCA.dominio}</a> · Dudas: ${MARCA.correoSoporte}
</td></tr></table></td></tr></table></body></html>`;
}

function renglon(a: string, b: string, fuerte = false) {
  return `<tr><td style="padding:7px 0;color:rgba(242,245,234,.6);font-size:14px;">${esc(a)}</td>
<td style="padding:7px 0;text-align:right;font-size:14px;color:#FFFFFF;${fuerte ? 'font-weight:800;' : ''}">${esc(b)}</td></tr>`;
}

async function conductor(sql: Sql, driverId: string) {
  const [c] = await sql.query(
    `SELECT u.email, COALESCE(NULLIF(u.name,''), u.first_name, 'conductor') AS nombre,
            COALESCE((SELECT SUM(monto) FROM driver_cargos WHERE driver_id=$1 AND estado='pendiente'),0)::float AS saldo
       FROM drivers d JOIN users u ON u.id=d.user_id WHERE d.id=$1`, [driverId]);
  return c as { email: string | null; nombre: string; saldo: number } | undefined;
}

async function manda(para: string | null, asunto: string, html: string, clave: string) {
  if (!resend) { console.warn('[correo-pagos] sin RESEND_API_KEY'); return false; }
  const destinos = [para, ...COPIA].filter(Boolean) as string[];
  if (!destinos.length) return false;
  const { error } = await resend.emails.send(
    { from: FROM, to: para ? [para] : COPIA, bcc: para && COPIA.length ? COPIA : undefined, subject: asunto, html },
    { idempotencyKey: clave.slice(0, 256) } as any);
  if (error) { console.error('[correo-pagos]', error); return false; }
  return true;
}

/** Recibo de pago: lo que se liquidó, cómo y lo que queda por pagar. Nunca tumba el flujo que lo llama. */
export async function avisarPago(sql: Sql, driverId: string, d: { monto: number; cargos: number; medio: string; referencia?: string | null; clave: string }) {
  try {
    if (!d.monto || d.monto <= 0) return;
    const c = await conductor(sql, driverId);
    if (!c) return;
    const fecha = new Date().toLocaleString('es-MX', { timeZone: 'America/Merida', dateStyle: 'long', timeStyle: 'short' });
    const tabla = `<table width="100%" cellpadding="0" cellspacing="0" style="margin-top:6px;border-top:1px solid rgba(255,255,255,.06);">
${renglon('Pagaste', mxn(d.monto), true)}${renglon('Cargos liquidados', String(d.cargos))}${renglon('Cómo', d.medio)}
${d.referencia ? renglon('Referencia', d.referencia) : ''}${renglon('Fecha', fecha)}${renglon('Te queda por pagar', mxn(c.saldo), true)}</table>`;
    await manda(c.email, `Recibimos tu pago de ${mxn(d.monto)}`, marco(`Gracias, ${esc(c.nombre.split(' ')[0])}`,
      `<p style="margin:0 0 14px;color:rgba(242,245,234,.7);font-size:14px;line-height:1.6;">Tu pago quedó registrado en tu cuenta de RideMe.</p>${tabla}`,
      { texto: 'Ver mi cuenta', url: `${APP}/driver/subscription` }), `pago-${d.clave}`);
  } catch (e) { console.error('[correo-pagos] recibo', e); }
}

/** Aviso de la cuota de la semana (una vez por semana por conductor). */
export async function avisarCuotaSemanal(sql: Sql, driverId: string, semana: string, monto: number) {
  try {
    const c = await conductor(sql, driverId);
    if (!c?.email) return;
    const tabla = `<table width="100%" cellpadding="0" cellspacing="0" style="margin-top:6px;border-top:1px solid rgba(255,255,255,.06);">
${renglon('Cuota de esta semana', mxn(monto))}${renglon('Por cada servicio', mxn(MARCA.cuotaServicio))}${renglon('Total por pagar hoy', mxn(c.saldo), true)}</table>`;
    await manda(c.email, `Tu cuota de la semana: ${mxn(monto)}`, marco('Tu cuota de esta semana',
      `<p style="margin:0 0 14px;color:rgba(242,245,234,.7);font-size:14px;line-height:1.6;">Ya está tu cuota semanal en tu cuenta. Puedes pagarla en línea o como lo acuerdes con RideMe.</p>${tabla}`,
      { texto: 'Pagar mi cuenta', url: `${APP}/driver/subscription` }), `cuota-${driverId}-${semana}`);
  } catch (e) { console.error('[correo-pagos] cuota', e); }
}
