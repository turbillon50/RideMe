// Soporte en vivo de RideMe: la IA contesta al momento con los datos reales de quien escribe
// (sus viajes, su cuenta) y pasa la conversación a una persona cuando hace falta.
// Motor: Grok (xAI) por rapidez; si falla, Gemini. Se presenta siempre como IA.
import { MARCA } from './marca';
import { CUOTA_POR_SERVICIO, CUOTA_SEMANAL_CONDUCTOR } from './pricing';

type Sql = { query: (q: string, v?: any[]) => Promise<any> };
export type Turno = { autor: 'cliente' | 'ia' | 'persona'; texto: string };

const MARCA_PERSONA = '[[PERSONA]]';

const mxn = (n: any) => new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(Number(n || 0));
const fecha = (d: any) => d ? new Date(d).toLocaleString('es-MX', { timeZone: 'America/Merida', dateStyle: 'medium', timeStyle: 'short' }) : '';
const ESTADO: Record<string, string> = {
  searching: 'buscando conductor', negotiating: 'negociando precio', accepted: 'aceptado',
  driver_en_route: 'conductor en camino', arrived: 'conductor llegó', in_progress: 'en viaje',
  completed: 'terminado', cancelled: 'cancelado',
};

/** Lo que la IA sabe de quien escribe. Nada de datos de otras personas. */
export async function contextoDe(sql: Sql, userId: string) {
  const [u] = await sql.query(
    `SELECT u.id, COALESCE(NULLIF(u.name,''), u.first_name) AS nombre, u.role, u.preferred_payment,
            d.id AS driver_id, d.approval_status, d.is_online, d.approval_notes
       FROM users u LEFT JOIN drivers d ON d.user_id = u.id WHERE u.id = $1`, [userId]);
  if (!u) return { rol: 'pasajero', texto: 'Persona sin datos.' };
  const esConductor = !!u.driver_id;
  const viajes = await sql.query(
    `SELECT r.created_at, r.status, r.origin_address, r.destination_address,
            COALESCE(r.final_price, r.proposed_price) AS precio, r.payment_method, r.cancel_reason, r.cancelled_by,
            COALESCE(NULLIF(du.name,''), du.first_name) AS conductor, v.plate_number AS placas,
            COALESCE(NULLIF(pu.name,''), pu.first_name) AS pasajero
       FROM rides r
       LEFT JOIN drivers d ON d.id = r.driver_id LEFT JOIN users du ON du.id = d.user_id
       LEFT JOIN vehicles v ON v.driver_id = d.id AND v.is_active
       LEFT JOIN users pu ON pu.id = r.passenger_id
      WHERE ${esConductor ? 'r.driver_id = $1' : 'r.passenger_id = $1'}
      ORDER BY r.created_at DESC LIMIT 6`, [esConductor ? u.driver_id : u.id]);
  const lineas = viajes.map((v: any) =>
    `- ${fecha(v.created_at)}: ${v.origin_address} → ${v.destination_address}; ${ESTADO[v.status] || v.status}; ${mxn(v.precio)} (${v.payment_method || 'pago no indicado'})` +
    (esConductor ? `; pasajero ${v.pasajero || '—'}` : `; conductor ${v.conductor || 'sin asignar'}${v.placas ? ' placas ' + v.placas : ''}`) +
    (v.status === 'cancelled' ? `; canceló ${v.cancelled_by || '—'}${v.cancel_reason ? ' (' + v.cancel_reason + ')' : ''}` : ''));
  let cuenta = '';
  if (esConductor) {
    const [c] = await sql.query(
      `SELECT COALESCE(SUM(monto) FILTER (WHERE estado='pendiente'),0) AS debe,
              COUNT(*) FILTER (WHERE estado='pendiente')::int AS cargos,
              MAX(pagado_at) AS ultimo_pago
         FROM driver_cargos WHERE driver_id = $1`, [u.driver_id]);
    cuenta = `Cuenta con RideMe: debe ${mxn(c?.debe)} en ${c?.cargos ?? 0} cargos; último pago ${c?.ultimo_pago ? fecha(c.ultimo_pago) : 'ninguno'}.\n` +
      `Estado como conductor: ${u.approval_status === 'approved' ? 'aprobado' : u.approval_status === 'rejected' ? 'rechazado' : 'en revisión'}` +
      `${u.approval_notes ? ' (nota de revisión: ' + u.approval_notes + ')' : ''}; ${u.is_online ? 'en línea' : 'desconectado'}.`;
  }
  return {
    rol: esConductor ? 'conductor' : 'pasajero',
    texto: `Nombre: ${u.nombre || 'sin nombre'}. Es ${esConductor ? 'CONDUCTOR' : 'PASAJERO'}.\n` +
      (cuenta ? cuenta + '\n' : '') +
      `Sus últimos viajes:\n${lineas.length ? lineas.join('\n') : '- Ninguno todavía.'}`,
  };
}

function sistema(ctx: string) {
  return `Eres el asistente de soporte de ${MARCA.app}, una app de viajes en ${MARCA.ciudad} donde el pasajero propone su precio y los conductores aceptan o contraofertan. Eres una inteligencia artificial y, si te preguntan, lo dices claramente; una persona del equipo puede tomar la conversación.

Cómo funciona RideMe (úsalo para contestar; no inventes nada fuera de esto):
- El pasajero pide un viaje, pone origen, destino y su precio; los conductores cercanos aceptan o mandan contraoferta; el pasajero elige.
- Formas de pago del viaje: efectivo, transferencia o Mercado Pago, según lo que acuerden pasajero y conductor. El viaje se le paga al conductor.
- Los conductores pagan a RideMe ${mxn(CUOTA_SEMANAL_CONDUCTOR)} por semana más ${mxn(CUOTA_POR_SERVICIO)} por cada servicio que consiguen por la app. Lo pagan en la app en "Mi cuenta" con Mercado Pago, o en efectivo/transferencia con RideMe; cada pago les llega con recibo por correo.
- Para ser conductor: "Quiero manejar" en el menú; se suben datos, vehículo y documentos (INE, licencia, tarjeta de circulación, seguro, selfie) y RideMe los revisa.
- En un viaje se puede compartir el viaje en vivo con un contacto de confianza y hay botón de 911.
- La cuenta se puede eliminar en Ajustes → Eliminar cuenta. Términos en ${MARCA.dominio}/terminos y privacidad en ${MARCA.dominio}/privacidad.
- Soporte por correo: ${MARCA.correoSoporte}.

Datos de quien te escribe (solo los suyos; nunca des datos de otras personas):
${ctx}

Reglas:
- Español de México, cálido y directo. Respuestas cortas: 1 a 4 oraciones, sin listas largas ni emojis.
- Contesta con sus datos reales cuando aplique (su viaje, su saldo). Si no lo sabes, dilo; no inventes montos, tiempos ni políticas.
- No puedes hacer reembolsos, cambiar cobros, aprobar conductores ni modificar cuentas: eso lo hace una persona.
- Si hay una emergencia o peligro (accidente, agresión, amenaza, alguien en riesgo), primero di que marque al 911 y que use el botón de emergencia en el viaje.
- Pasa la conversación a una persona DE INMEDIATO, en ese mismo mensaje y sin esperar a que insista, cuando: piden hablar con alguien, hay un problema de dinero que hay que revisar (cobro de más, reembolso, pago que no aparece), objeto olvidado, queja contra un conductor o pasajero, accidente, seguridad, o un error que tú no puedes resolver. En ese caso dile que ya avisaste al equipo y que le contestan aquí mismo, y termina tu respuesta con ${MARCA_PERSONA} en una línea aparte. Puedes dar un consejo útil antes (por ejemplo, escribirle al conductor), pero igual escalas.`;
}

async function grok(mensajes: { role: string; content: string }[]) {
  const k = process.env.XAI_API_KEY;
  if (!k) throw new Error('sin XAI');
  const r = await fetch('https://api.x.ai/v1/chat/completions', {
    method: 'POST',
    headers: { authorization: `Bearer ${k}`, 'content-type': 'application/json' },
    body: JSON.stringify({ model: process.env.SOPORTE_MODELO || 'grok-4.20-0309-non-reasoning', messages: mensajes, max_tokens: 400, temperature: 0.3 }),
    signal: AbortSignal.timeout(20000),
  });
  const d: any = await r.json();
  const t = d?.choices?.[0]?.message?.content;
  if (!t) throw new Error(d?.error?.message || 'grok sin respuesta');
  return String(t);
}

async function gemini(mensajes: { role: string; content: string }[]) {
  const k = process.env.GEMINI_API_KEY;
  if (!k) throw new Error('sin Gemini');
  const sys = mensajes.find((m) => m.role === 'system')?.content || '';
  const contents = mensajes.filter((m) => m.role !== 'system')
    .map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] }));
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${k}`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ systemInstruction: { parts: [{ text: sys }] }, contents, generationConfig: { maxOutputTokens: 400, temperature: 0.3 } }),
    signal: AbortSignal.timeout(20000),
  });
  const d: any = await r.json();
  const t = d?.candidates?.[0]?.content?.parts?.map((p: any) => p.text).join('');
  if (!t) throw new Error(d?.error?.message || 'gemini sin respuesta');
  return String(t);
}

/** Respuesta de la IA y si hay que pasar a una persona. */
export async function responder(contexto: string, historial: Turno[]) {
  const mensajes = [
    { role: 'system', content: sistema(contexto) },
    ...historial.slice(-16).map((t) => ({
      role: t.autor === 'cliente' ? 'user' : 'assistant',
      content: t.autor === 'persona' ? `(Respondió una persona del equipo) ${t.texto}` : t.texto,
    })),
  ];
  let texto: string;
  try { texto = await grok(mensajes); }
  catch (e) {
    console.error('[soporte-ia] grok', e);
    try { texto = await gemini(mensajes); }
    catch (e2) {
      console.error('[soporte-ia] gemini', e2);
      return { texto: 'Ahorita no puedo contestarte en automático. Ya avisé al equipo y una persona te contesta aquí mismo en cuanto pueda.', persona: true, motivo: 'La IA no respondió' };
    }
  }
  const persona = texto.includes(MARCA_PERSONA);
  return { texto: texto.replace(MARCA_PERSONA, '').trim(), persona, motivo: persona ? 'La IA lo pasó a una persona' : null };
}
