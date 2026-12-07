// Mercado Pago (SDK oficial) para cobrar las cuotas del conductor. Vulcano, 7-dic-2026.
// Variables: MP_ACCESS_TOKEN (obligatoria), MP_WEBHOOK_SECRET (firma de avisos, recomendada), NEXT_PUBLIC_APP_URL.
import crypto from 'crypto';
import { MercadoPagoConfig, Payment, Preference } from 'mercadopago';

export const mpActivo = () => !!process.env.MP_ACCESS_TOKEN;
const cliente = () => new MercadoPagoConfig({ accessToken: process.env.MP_ACCESS_TOKEN as string, options: { timeout: 10000 } });
export const urlApp = () => (process.env.NEXT_PUBLIC_APP_URL || 'https://rideme.ink').replace(/\/$/, '');

export async function crearPreferencia(p: { pagoId: string; monto: number; titulo: string; correo?: string }) {
  const pref = await new Preference(cliente()).create({
    body: {
      items: [{ id: p.pagoId, title: p.titulo, quantity: 1, unit_price: Number(p.monto.toFixed(2)), currency_id: 'MXN' }],
      external_reference: p.pagoId,
      payer: p.correo ? { email: p.correo } : undefined,
      back_urls: {
        success: `${urlApp()}/driver/subscription?pago=ok`,
        pending: `${urlApp()}/driver/subscription?pago=pendiente`,
        failure: `${urlApp()}/driver/subscription?pago=error`,
      },
      auto_return: 'approved',
      notification_url: `${urlApp()}/api/mp/webhook`,
      statement_descriptor: 'CUOTAS APP',
    },
  });
  return { id: pref.id as string, url: (pref.init_point || pref.sandbox_init_point) as string };
}

export async function leerPago(id: string) {
  return new Payment(cliente()).get({ id });
}

/** Valida la firma x-signature de Mercado Pago. Si no hay secreto configurado, no bloquea (el pago se confirma leyendo a MP). */
export function firmaValida(headers: Headers, dataId: string): boolean {
  const secreto = process.env.MP_WEBHOOK_SECRET;
  if (!secreto) return true;
  const firma = headers.get('x-signature') || '';
  const reqId = headers.get('x-request-id') || '';
  const partes = Object.fromEntries(firma.split(',').map((x) => x.trim().split('=') as [string, string]));
  if (!partes.ts || !partes.v1) return false;
  const manifiesto = `id:${dataId.toLowerCase()};request-id:${reqId};ts:${partes.ts};`;
  const esperado = crypto.createHmac('sha256', secreto).update(manifiesto).digest('hex');
  try { return crypto.timingSafeEqual(Buffer.from(esperado), Buffer.from(partes.v1)); } catch { return false; }
}
