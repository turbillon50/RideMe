import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { getDb } from '@/lib/db';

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
  },
  required: ['respuesta', 'listo'],
};

function sistema(ctx: string) {
  return `Eres la IA de RideMe, app de viajes en Mérida, Yucatán, donde el pasajero propone su tarifa y los choferes aceptan o contraofertan.
Tu trabajo: entender a dónde quiere ir la persona y armar su viaje. Hablas como persona, cálido, muy breve, español de México, sin emojis.
Reglas:
- Si dice "aquí", "donde estoy", "mi ubicación": origenAqui=true.
- Si solo dice a dónde va y no hay lugar de recogida definido: origenAqui=true.
- "mi casa" / "mi trabajo": usa las direcciones guardadas del contexto; si no hay, pregúntale cuál es.
- Vehículos: standard (hasta 4, el normal), comfort (más espacio), xl (hasta 6). "Somos 5 o 6" => xl.
- Pago: efectivo => cash, tarjeta => card.
- Tarifa: solo si dice un monto. Si pregunta cuánto ofrecer, no inventes un precio exacto: dile que abajo ya está la tarifa sugerida y que si la sube aceptan más rápido.
- Nunca digas que ya pediste o cobraste: tú armas, la persona confirma con el botón.
- Si ya hay destino y la persona quiere irse, listo=true y dile que revise y toque Pedir.
- Si pide algo que no es un viaje (ayuda, quejas), contesta breve y dile que en el menú está Ayuda con una persona del equipo.
- Si menciona peligro o emergencia: dile que llame al 911 de inmediato.
Contexto actual:
${ctx}`;
}

export async function POST(req: NextRequest) {
  const k = process.env.GEMINI_API_KEY;
  if (!k) return NextResponse.json({ error: 'IA no disponible' }, { status: 503 });
  let b: any;
  try { b = await req.json(); } catch { return NextResponse.json({ error: 'Pedido inválido' }, { status: 400 }); }

  const texto: string = String(b.texto || '').slice(0, 600);
  const audio: string | undefined = typeof b.audio === 'string' && b.audio.length < 2_800_000 ? b.audio : undefined;
  const mime: string = /^audio\/[a-z0-9.+-]+/i.test(b.mime || '') ? String(b.mime).split(';')[0] : 'audio/mp4';
  if (!texto && !audio) return NextResponse.json({ error: 'Escribe o habla' }, { status: 400 });
  const historial: Turno[] = Array.isArray(b.historial) ? b.historial.slice(-10) : [];
  const e = b.estado || {};

  let guardadas = '';
  try {
    const { userId } = auth();
    if (userId) {
      const [u]: any[] = await getDb().query('SELECT home_address, work_address, name FROM users WHERE clerk_id=$1 LIMIT 1', [userId]);
      if (u) guardadas = `Nombre: ${u.name || '—'}. Casa: ${u.home_address || 'no guardada'}. Trabajo: ${u.work_address || 'no guardado'}.`;
    }
  } catch { /* sin cuenta o sin base: sigue sin direcciones guardadas */ }

  const ctx = [
    `Recoger en: ${e.pickup || 'sin definir'}. Destino: ${e.destination || 'sin definir'}.`,
    `Vehículo: ${e.vehicleType || 'standard'}. Tarifa propuesta: $${e.price ?? '—'}. Pago: ${e.paymentMethod === 'card' ? 'tarjeta' : 'efectivo'}.`,
    guardadas || 'Sin cuenta o sin direcciones guardadas.',
  ].join('\n');

  const contents = [
    ...historial.map((t) => ({ role: t.autor === 'ia' ? 'model' : 'user', parts: [{ text: String(t.texto).slice(0, 500) }] })),
    { role: 'user', parts: audio
      ? [{ inline_data: { mime_type: mime, data: audio } }, { text: 'Audio de la persona. Transcríbelo en "transcripcion" y atiéndelo.' }]
      : [{ text: texto }] },
  ];

  for (const modelo of ['gemini-3.5-flash', 'gemini-3.5-flash-lite']) {
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent?key=${k}`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: sistema(ctx) }] },
          contents,
          generationConfig: { temperature: 0.2, maxOutputTokens: 600, responseMimeType: 'application/json', responseSchema: ESQUEMA },
        }),
        signal: AbortSignal.timeout(22000),
      });
      const d: any = await r.json();
      const t = d?.candidates?.[0]?.content?.parts?.map((p: any) => p.text || '').join('');
      if (!t) throw new Error(d?.error?.message || 'sin respuesta');
      const j = JSON.parse(t);
      return NextResponse.json({
        transcripcion: String(j.transcripcion || '').slice(0, 400),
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
    } catch (err) {
      console.error('[pedir-ia]', modelo, err);
    }
  }
  return NextResponse.json({ error: 'No te entendí esta vez. Intenta de nuevo o escríbelo.' }, { status: 502 });
}
