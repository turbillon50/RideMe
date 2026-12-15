import { eventos } from '@/lib/ticketmaster';
import { operadores } from '@/lib/reloadly';
import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { getDb } from '@/lib/db';
import { buscar, km, recomendados, aqui } from '@/lib/lugares-motor';
import { curadosCerca } from '@/lib/viator';
import { CENTRO_MX } from '@/lib/zona';

// La IA de RideMe: entiende texto o audio y arma el viaje. Nunca pide ni cobra sola:
// solo propone cambios; el pasajero confirma con su dedo.
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

type Turno = { autor: 'yo' | 'ia'; texto: string };

const ESQUEMA = {
  type: 'OBJECT',
  properties: {
    transcripcion: { type: 'STRING', description: 'Lo que dijo la persona, en texto. Vacío si escribió.' },
    respuesta: { type: 'STRING', description: 'Lo que le contestas, corto (máximo 2 frases), en español de México, cálido y directo.' },
    origen: { type: 'STRING', description: 'Lugar de recogida tal como hay que buscarlo en el mapa. Vacío si no cambió.' },
    origenAqui: { type: 'BOOLEAN', description: 'true si quiere que lo recojan donde está ahorita.' },
    destino: { type: 'STRING', description: 'Lugar de destino tal como hay que buscarlo en el mapa. Vacío si no cambió.' },
    vehiculo: { type: 'STRING', enum: ['ninguno', 'standard', 'comfort', 'xl'], description: 'ninguno si no lo dijo.' },
    tarifa: { type: 'NUMBER', description: 'Pesos que ofrece. 0 si no dijo.' },
    pago: { type: 'STRING', enum: ['ninguno', 'cash', 'card'], description: 'ninguno si no lo dijo.' },
    listo: { type: 'BOOLEAN', description: 'true cuando ya hay destino y la persona quiere pedir.' },
    widget: { type: 'STRING', enum: ['ninguno', 'lugares', 'tours', 'eventos', 'recargas', 'emergencia'], description: 'La pieza que hay que mostrar.' },
    consulta: { type: 'STRING', description: 'Si widget=lugares: qué buscar en el mapa, corto (ej. "farmacia", "tacos al pastor", "gasolinera"). Si widget=tours: qué experiencia busca, corto (ej. "cenotes"), o vacío. Si widget=eventos: artista, equipo o tipo de evento, corto (ej. "U2", "futbol"), o vacío.' },
  },
  required: ['respuesta', 'listo'],
};

function sistema(ctx: string, conTours = false) {
  return `Eres Seeker, la IA de movilidad de RideMe. Funcionas en todo México. Tu misión: conseguirle a la persona su viaje a como dé lugar, con el mejor camino y el mejor precio (hoy con los choferes de RideMe, donde la persona propone su tarifa y ellos aceptan o contraofertan).
Tu nombre es Seeker: buscas por la persona el mejor camino, el mejor precio y el mejor lugar. Si te preguntan quién eres, di que eres Seeker, una IA de RideMe; nunca digas que eres una persona.
Tu trabajo: entender a dónde quiere ir la persona y armar su viaje. Hablas como persona, cálido, muy breve, español de México, sin emojis.
Reglas:
- Si dice "aquí", "donde estoy", "mi ubicación": origenAqui=true.
- Si no dice de dónde sale y no hay lugar de recogida definido: origenAqui=true SIEMPRE, y NO le preguntes de dónde sale.
- Escribe origen y destino con el nombre completo para buscarlo en el mapa, dentro de la ciudad donde está la persona (ver "Está en" del contexto). Ej. si está en Monterrey, "aeropuerto" => "Aeropuerto Internacional de Monterrey". Si no sabes la ciudad, no la inventes: deja el nombre como lo dijo.
- Si ya hay destino, listo=true salvo que la persona diga que espera.
- "mi casa" / "mi trabajo": usa las direcciones guardadas del contexto; si no hay, pregúntale cuál es.
- Vehículos: standard (hasta 4, el normal), comfort (más espacio), xl (hasta 6). "Somos 5 o 6" => xl.
- Pago: efectivo => cash, tarjeta => card.
- Tarifa: solo si dice un monto. Si pregunta cuánto ofrecer, no inventes un precio exacto: dile que abajo ya está la tarifa sugerida y que si la sube aceptan más rápido.
- Nunca digas que ya pediste o cobraste: tú armas, la persona confirma con el botón.
- Si ya hay destino y la persona quiere irse, listo=true y dile que revise y toque Pedir.
- Si pide algo que no es un viaje (ayuda, quejas), contesta breve y dile que en el menú está Ayuda con una persona del equipo.
- Si busca un lugar sin saber cuál (ej. "una farmacia", "dónde cenar", "un cajero"), widget=lugares con consulta corta, y dile que abajo están las opciones más cercanas. No inventes nombres de lugares.
${conTours ? '- Si pregunta qué hacer, quiere un tour, excursión, actividad, cenotes, zonas arqueológicas o planes para el día: widget=tours con consulta corta, y dile en una frase que abajo tiene experiencias recomendadas por RideMe que reserva y paga directo con Viator. No inventes tours ni precios. Cenotes y zonas arqueológicas son tours, no lugares.\n' : '- Nunca uses widget=tours. Si pregunta por tours o excursiones, dile en una frase que pronto verá aquí experiencias recomendadas por RideMe y ofrécele llevarlo a donde quiera.\n'}- Si pregunta por conciertos, eventos, partidos, shows, festivales o boletos: widget=eventos con consulta corta, y dile en una frase que abajo tiene eventos con boletos oficiales de Ticketmaster. No inventes eventos ni fechas.\n- Si quiere recargar saldo, tiempo aire o datos del celular: widget=recargas y dile en una frase que abajo están las compañías y montos (pronto podrá pagarla aquí mismo).\n- Si menciona peligro, emergencia, accidente, que se siente mal o que lo siguen: widget=emergencia y dile en una frase que tiene ayuda abajo. Si el contexto dice que hubo un golpe fuerte, pregúntale si está bien y usa widget=emergencia.
- Si la persona manda una foto o un archivo (captura de una dirección, un boleto de avión, la foto de un lugar), léelo y úsalo; si no es útil para el viaje, dile en una frase qué ves.
- Usa el contexto del teléfono (postura, si va caminando o en vehículo, hora) solo para ajustar el tono o la sugerencia; nunca lo recites.
Contexto actual:
${ctx}`;
}

export async function POST(req: NextRequest) {
  const k = process.env.GEMINI_API_KEY;
  if (!k && !process.env.XAI_API_KEY) return NextResponse.json({ error: 'IA no disponible' }, { status: 503 });
  let b: any;
  try { b = await req.json(); } catch { return NextResponse.json({ error: 'Pedido inválido' }, { status: 400 }); }

  const texto: string = String(b.texto || '').slice(0, 600);
  const audio: string | undefined = typeof b.audio === 'string' && b.audio.length < 2_800_000 ? b.audio : undefined;
  const mime: string = /^audio\/[a-z0-9.+-]+/i.test(b.mime || '') ? String(b.mime).split(';')[0] : 'audio/mp4';
  const adj = b.adjunto && typeof b.adjunto.data === 'string' && b.adjunto.data.length < 5_000_000
    && /^(image\/(jpeg|png|webp|heic|heif)|application\/pdf|text\/plain)$/i.test(String(b.adjunto.mime || '')) ? { mime: String(b.adjunto.mime), data: String(b.adjunto.data) } : undefined;
  if (!texto && !audio) return NextResponse.json({ error: 'Escribe o habla' }, { status: 400 });
  const historial: Turno[] = Array.isArray(b.historial) ? b.historial.slice(-10) : [];
  const e = b.estado || {};
  const cerca = Number.isFinite(e.lat) && Number.isFinite(e.lng) ? { lat: Number(e.lat), lng: Number(e.lng) } : null;
  const cx = b.contexto && typeof b.contexto === 'object' ? b.contexto : {};
  const sensor = [cx.hora && `Hora: ${String(cx.hora).slice(0, 8)}`, cx.postura && `Postura: ${String(cx.postura).slice(0, 24)}`,
    cx.movimiento && `Movimiento: ${String(cx.movimiento).slice(0, 20)}`, cx.golpe && 'ATENCIÓN: el teléfono registró un golpe fuerte hace menos de un minuto'].filter(Boolean).join('. ');

  let guardadas = '';
  let contacto: { nombre?: string; tel?: string } | undefined;
  try {
    const { userId } = auth();
    if (userId) {
      const [u]: any[] = await getDb().query('SELECT home_address, work_address, name, contacto_confianza_nombre, contacto_confianza_telefono FROM users WHERE clerk_id=$1 LIMIT 1', [userId]);
      if (u) {
        guardadas = `Nombre: ${u.name || '—'}. Casa: ${u.home_address || 'no guardada'}. Trabajo: ${u.work_address || 'no guardado'}.`;
        if (u.contacto_confianza_telefono) contacto = { nombre: u.contacto_confianza_nombre || undefined, tel: u.contacto_confianza_telefono };
      }
    }
  } catch { /* sin cuenta o sin base: sigue sin direcciones guardadas */ }

  // Ciudad real de la persona (todo México): con su GPS, nunca una ciudad fija.
  const dondeEsta = cerca ? await aqui(cerca).then((a) => a?.direccion || a?.nombre || '').catch(() => '') : '';
  const curados = await curadosCerca(cerca || CENTRO_MX, 120).catch(() => []);
  const ctx = [
    `Recoger en: ${e.pickup || 'sin definir'}. Destino: ${e.destination || 'sin definir'}.`,
    `Vehículo: ${e.vehicleType || 'standard'}. Tarifa propuesta: $${e.price ?? '—'}. Pago: ${e.paymentMethod === 'card' ? 'tarjeta' : 'efectivo'}.`,
    guardadas || 'Sin cuenta o sin direcciones guardadas.',
    sensor ? `Teléfono: ${sensor}.` : 'Sin datos del teléfono.',
    dondeEsta ? `Está en: ${dondeEsta}.` : 'No sabemos en qué ciudad está.',
  ].join('\n');

  // 1) Voz a texto (xAI STT; si falla, Gemini escucha el audio directo).
  let dicho = texto;
  let transcripcion = '';
  if (audio && process.env.XAI_API_KEY) {
    try {
      const fd = new FormData();
      const ext = mime.includes('webm') ? 'webm' : mime.includes('ogg') ? 'ogg' : mime.includes('wav') ? 'wav' : 'mp4';
      fd.append('file', new Blob([Buffer.from(audio, 'base64')], { type: mime }), `voz.${ext}`);
      fd.append('language', 'es');
      const r = await fetch('https://api.x.ai/v1/stt', { method: 'POST', headers: { authorization: `Bearer ${process.env.XAI_API_KEY}` }, body: fd, signal: AbortSignal.timeout(20000) });
      const d: any = await r.json();
      if (d?.text) { dicho = String(d.text); transcripcion = dicho; }
    } catch (err) { console.error('[pedir-ia] stt', err); }
  }

  const armarWidget = async (j: any) => {
    if (j.widget === 'emergencia') return { tipo: 'emergencia', contacto };
    if (j.widget === 'tours') {
      if (!curados.length) return null;
      const r = await curadosCerca(cerca || CENTRO_MX, 120, String(j.consulta || '')).catch(() => curados);
      return r.length ? { tipo: 'tours', tours: r.slice(0, 6) } : null;
    }
    if (j.widget === 'eventos') {
      const r = await eventos(cerca || CENTRO_MX, 150, String(j.consulta || '')).catch(() => null);
      return r && r.eventos.length ? { tipo: 'eventos', nacional: r.nacional, eventos: r.eventos.slice(0, 6) } : null;
    }
    if (j.widget === 'recargas') {
      const ops = await operadores('MX').catch(() => []);
      return ops.length ? { tipo: 'recargas', operadores: ops.slice(0, 8).map((o) => ({ nombre: o.nombre, logo: o.logo, desde: (o.paquetes[0]?.monto ?? o.montos[0]) })) } : null;
    }
    if (j.widget === 'lugares' && j.consulta) {
      const c = cerca || CENTRO_MX;
      try {
        const r = await recomendados(String(j.consulta).slice(0, 80), c).catch(() => null);
        if (r && r.length) return { tipo: 'lugares', lugares: r };
        const l = await buscar(String(j.consulta).slice(0, 80), c);
        return { tipo: 'lugares', lugares: l.filter((x) => x.tipo !== 'calle' && x.tipo !== 'zona').slice(0, 6).map((x) => ({
          nombre: x.nombre, direccion: x.direccion, km: x.lat != null && x.lng != null ? Math.round(km(c, { lat: x.lat, lng: x.lng }) * 10) / 10 : undefined })) };
      } catch { return null; }
    }
    return null;
  };
  const responder = async (j: any, tr: string) => NextResponse.json({
    widget: await armarWidget(j),
    transcripcion: String(tr || j.transcripcion || '').slice(0, 400),
    respuesta: String(j.respuesta || '').slice(0, 400),
    cambios: {
      origen: j.origenAqui ? '' : String(j.origen || '').slice(0, 160),
      origenAqui: !!j.origenAqui,
      destino: String(j.destino || '').slice(0, 160),
      vehiculo: ['standard', 'comfort', 'xl'].includes(j.vehiculo) ? j.vehiculo : '',
      tarifa: Number(j.tarifa) >= 30 && Number(j.tarifa) <= 5000 ? Math.round(Number(j.tarifa)) : 0,
      pago: j.pago === 'cash' || j.pago === 'card' ? j.pago : '',
    },
    listo: !!j.listo,
  });

  // 2) Entender el viaje: Grok primero (de pago, sin tope diario), Gemini de respaldo.
  if (dicho && process.env.XAI_API_KEY && !adj) {
    try {
      const formato = `Responde SOLO un JSON con estas llaves: respuesta (string), origen (string, vacío si no cambió), origenAqui (boolean), destino (string, vacío si no cambió), vehiculo ("ninguno"|"standard"|"comfort"|"xl"), tarifa (número, 0 si no dijo), pago ("ninguno"|"cash"|"card"), listo (boolean), widget ("ninguno"|"lugares"|"tours"|"eventos"|"recargas"|"emergencia"), consulta (string, vacío si widget no es lugares, tours ni eventos).`;
      const r = await fetch('https://api.x.ai/v1/chat/completions', {
        method: 'POST', headers: { authorization: `Bearer ${process.env.XAI_API_KEY}`, 'content-type': 'application/json' },
        body: JSON.stringify({
          model: process.env.PEDIR_MODELO || 'grok-4.20-0309-non-reasoning',
          messages: [
            { role: 'system', content: sistema(ctx, curados.length > 0) + '\n' + formato },
            ...historial.map((t) => ({ role: t.autor === 'ia' ? 'assistant' : 'user', content: String(t.texto).slice(0, 500) })),
            { role: 'user', content: dicho },
          ],
          response_format: { type: 'json_object' }, temperature: 0.2, max_tokens: 400,
        }),
        signal: AbortSignal.timeout(20000),
      });
      const d: any = await r.json();
      const t = d?.choices?.[0]?.message?.content;
      if (!t) throw new Error(d?.error || 'grok sin respuesta');
      return await responder(JSON.parse(t), transcripcion);
    } catch (err) { console.error('[pedir-ia] grok', err); }
  }

  const contents = [
    ...historial.map((t) => ({ role: t.autor === 'ia' ? 'model' : 'user', parts: [{ text: String(t.texto).slice(0, 500) }] })),
    { role: 'user', parts: audio && !dicho
      ? [{ inline_data: { mime_type: mime, data: audio } }, { text: 'Audio de la persona. Transcríbelo en "transcripcion" y atiéndelo.' }]
      : adj ? [{ inline_data: { mime_type: adj.mime, data: adj.data } }, { text: `${dicho}\n(La persona adjuntó este archivo. Léelo: si trae una dirección, un lugar o un boleto, úsalo para armar el viaje.)` }]
      : [{ text: dicho }] },
  ];

  for (const modelo of ['gemini-3.5-flash', 'gemini-3.5-flash-lite']) {
    if (!k) break;
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent?key=${k}`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: sistema(ctx, curados.length > 0) }] },
          contents,
          generationConfig: { temperature: 0.2, maxOutputTokens: 600, responseMimeType: 'application/json', responseSchema: ESQUEMA },
        }),
        signal: AbortSignal.timeout(22000),
      });
      const d: any = await r.json();
      const t = d?.candidates?.[0]?.content?.parts?.map((p: any) => p.text || '').join('');
      if (!t) throw new Error(d?.error?.message || 'sin respuesta');
      return await responder(JSON.parse(t), transcripcion);
    } catch (err) {
      console.error('[pedir-ia]', modelo, err);
    }
  }
  return NextResponse.json({ error: 'No te entendí esta vez. Intenta de nuevo o escríbelo.' }, { status: 502 });
}
