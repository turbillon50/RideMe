// Recibo por correo (Resend, dominio rideme.ink) cuando el dueño marca pagada una cuota desde el panel.
// Mismo formato que el recibo de la app. Nunca tumba la petición que lo llama.
const { uno } = require('./db');

const FROM = process.env.RESEND_PAGOS_FROM || 'RideMe Pagos <pagos@rideme.ink>';
const APP = (process.env.RIDEME_APP_URL || 'https://rideme.ink').replace(/\/+$/, '');
const mxn = (n) => new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(Number(n || 0));
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ren = (a, b, f) => `<tr><td style="padding:7px 0;color:rgba(242,245,234,.6);font-size:14px;">${esc(a)}</td><td style="padding:7px 0;text-align:right;font-size:14px;color:#F2F5EA;${f ? 'font-weight:800;' : ''}">${esc(b)}</td></tr>`;

async function reciboDeCuota(cargoId) {
  const llave = process.env.RESEND_API_KEY;
  if (!llave) return false;
  try {
    const c = await uno(
      `select c.id, c.monto, c.concepto, c.referencia, c.driver_id, u.email,
              coalesce(nullif(u.name,''), u.first_name, 'conductor') as nombre,
              (select coalesce(sum(monto),0) from driver_cargos x where x.driver_id = c.driver_id and x.estado = 'pendiente') as saldo
         from driver_cargos c join drivers d on d.id = c.driver_id join users u on u.id = d.user_id
        where c.id = $1`, [cargoId]);
    if (!c) return false;
    const copia = String(process.env.PAGOS_COPIA || '').split(',').map((s) => s.trim()).filter(Boolean);
    if (!c.email && !copia.length) return false;
    const fecha = new Date().toLocaleString('es-MX', { timeZone: 'America/Merida', dateStyle: 'long', timeStyle: 'short' });
    const html = `<!DOCTYPE html><html lang="es"><body style="margin:0;background:#0B0E0A;font-family:-apple-system,Segoe UI,Roboto,sans-serif;">
<table width="100%" cellpadding="0" cellspacing="0" style="padding:32px 16px;"><tr><td align="center">
<table width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#13170F;border-radius:18px;border:1px solid rgba(198,244,50,.14);">
<tr><td style="padding:26px 32px;border-bottom:1px solid rgba(255,255,255,.06);"><span style="display:inline-block;width:34px;height:34px;line-height:34px;text-align:center;background:#C6F432;color:#0B0E0A;border-radius:10px;font-weight:900;">R</span><span style="color:#F2F5EA;font-weight:800;font-size:17px;margin-left:10px;">RideMe</span></td></tr>
<tr><td style="padding:30px 32px;color:#F2F5EA;"><h1 style="margin:0 0 14px;font-size:21px;">Gracias, ${esc(String(c.nombre).split(' ')[0])}</h1>
<p style="margin:0 0 14px;color:rgba(242,245,234,.7);font-size:14px;">Tu pago quedó registrado en tu cuenta de RideMe.</p>
<table width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid rgba(255,255,255,.06);">${ren('Pagaste', mxn(c.monto), true)}${ren('Concepto', c.concepto)}${ren('Cómo', 'Registrado por RideMe')}${c.referencia ? ren('Referencia', c.referencia) : ''}${ren('Fecha', fecha)}${ren('Te queda por pagar', mxn(c.saldo), true)}</table>
<a href="${APP}/driver/subscription" style="display:inline-block;margin-top:22px;padding:13px 26px;background:#C6F432;color:#0B0E0A;border-radius:12px;text-decoration:none;font-weight:800;">Ver mi cuenta</a></td></tr>
<tr><td style="padding:18px 32px;border-top:1px solid rgba(255,255,255,.06);color:rgba(242,245,234,.4);font-size:11px;text-align:center;">rideme.ink</td></tr></table></td></tr></table></body></html>`;
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${llave}`, 'content-type': 'application/json', 'idempotency-key': `panel-pago-${c.id}` },
      body: JSON.stringify({
        from: FROM, to: c.email ? [c.email] : copia, bcc: c.email && copia.length ? copia : undefined,
        subject: `Recibimos tu pago de ${mxn(c.monto)}`, html,
      }),
    });
    return r.ok;
  } catch (e) {
    console.error('[correo-pagos]', e);
    return false;
  }
}

module.exports = { reciboDeCuota };
