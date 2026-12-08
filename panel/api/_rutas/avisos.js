// NIVEL 3 — Avisos push con llaves VAPID propias del proyecto.
// A todos / a un grupo / a una persona, ahora o programados (cron de Vercel),
// con imagen y liga. Conteo de entregados y abiertos. Plantillas.
const { q, uno } = require('../_lib/db');
const { ok, json, cuerpo } = require('../_lib/http');
const { anota } = require('../_lib/bitacora');
const { exige } = require('../_lib/roles');

function webpush() {
  const wp = require('web-push');
  const pub = process.env.VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) return null;
  wp.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:soporte@vforge.mx', pub, priv);
  return wp;
}

async function destinatarios(destino) {
  const d = destino || { tipo: 'todos' };
  if (d.tipo === 'persona' && d.valor) {
    return await q(`select * from push_suscripciones where activa = true and usuario_ref = $1`, [d.valor]);
  }
  if (d.tipo === 'grupo' && d.valor) {
    return await q(`select * from push_suscripciones where activa = true and grupo = $1`, [d.valor]);
  }
  return await q(`select * from push_suscripciones where activa = true`);
}

// Manda de verdad. Devuelve el conteo real, no un "ya quedó".
async function manda(aviso, yo) {
  const wp = webpush();
  if (!wp) {
    await q(`update avisos set estado = 'fallo' where id = $1`, [aviso.id]);
    throw Object.assign(new Error('Los avisos no están configurados todavía.'),
      { esNegado: true, codigo: 503 });
  }
  const subs = await destinatarios(aviso.destino);
  let entregados = 0, fallidos = 0;
  const carga = JSON.stringify({
    id: aviso.id,
    titulo: aviso.titulo,
    cuerpo: aviso.cuerpo || '',
    imagen: aviso.imagen || null,
    liga: aviso.liga || '/',
  });

  for (const s of subs) {
    try {
      await wp.sendNotification(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, carga);
      entregados++;
      await q(`insert into aviso_entregas (aviso_id, suscripcion_id, estado) values ($1,$2,'entregado')`,
        [aviso.id, s.id]);
    } catch (e) {
      fallidos++;
      const codigo = e.statusCode || 0;
      // 404/410: el navegador ya no existe, se apaga la suscripcion
      if (codigo === 404 || codigo === 410) {
        await q(`update push_suscripciones set activa = false where id = $1`, [s.id]);
      }
      await q(`insert into aviso_entregas (aviso_id, suscripcion_id, estado, detalle)
               values ($1,$2,'fallo',$3)`, [aviso.id, s.id, String(codigo || e.message).slice(0, 200)]);
    }
  }

  await q(
    `update avisos set estado = 'enviado', enviado_en = now(), entregados = $2, fallidos = $3
      where id = $1`, [aviso.id, entregados, fallidos]);
  if (yo) {
    await anota(yo, 'avisos', 'mando', 'aviso', aviso.id,
      { titulo: aviso.titulo, entregados, fallidos, destino: aviso.destino });
  }
  return { entregados, fallidos, intentados: subs.length };
}

async function manejar(ctx) {
  const { res, ruta, metodo, req, yo, url } = ctx;
  const partes = ruta.split('/');

  // ── La app de usuarios se suscribe (sin sesion del panel) ───────────────────
  if (ruta === 'push/suscribir' && metodo === 'POST') {
    const b = await cuerpo(req);
    if (!b.endpoint || !b.keys || !b.keys.p256dh) {
      return json(res, 400, { error: 'La suscripción llegó incompleta.' });
    }
    const f = await uno(
      `insert into push_suscripciones (endpoint, p256dh, auth, usuario_ref, grupo, navegador)
       values ($1,$2,$3,$4,coalesce($5,'todos'),$6)
       on conflict (endpoint) do update set activa = true, p256dh = $2, auth = $3,
         usuario_ref = coalesce($4, push_suscripciones.usuario_ref),
         grupo = coalesce($5, push_suscripciones.grupo)
       returning id`,
      [b.endpoint, b.keys.p256dh, b.keys.auth || null, b.usuario_ref || null, b.grupo || null,
       String(req.headers['user-agent'] || '').slice(0, 200)]);
    return ok(res, { listo: true, id: f.id });
  }

  // ── El service worker reporta que el aviso se abrio ─────────────────────────
  if (ruta === 'push/abierto' && metodo === 'GET') {
    const id = url.searchParams.get('id');
    if (id) {
      await q(`update avisos set abiertos = abiertos + 1 where id = $1`, [id]);
      await q(`insert into aviso_entregas (aviso_id, estado) values ($1,'abierto')`, [id]);
    }
    return ok(res, { listo: true });
  }

  // ── La llave publica VAPID para que el navegador se suscriba ────────────────
  if (ruta === 'push/llave' && metodo === 'GET') {
    return ok(res, { llave: process.env.VAPID_PUBLIC_KEY || null });
  }

  // ── Cron de Vercel: saca los avisos programados que ya tocan ────────────────
  if (ruta === 'cron/avisos' && metodo === 'GET') {
    const secreto = process.env.CRON_SECRET;
    const traido = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    const esVercel = !!req.headers['x-vercel-signature'] || req.headers['user-agent'] === 'vercel-cron/1.0';
    if (secreto && traido !== secreto && !esVercel) {
      return json(res, 401, { error: 'No.' });
    }
    const toca = await q(
      `select * from avisos where estado = 'programado' and borrado = false
        and programado_para <= now() order by programado_para limit 20`);
    const hechos = [];
    for (const a of toca) {
      try {
        const r = await manda(a, { nombre: 'Programado', id: null });
        hechos.push({ id: a.id, titulo: a.titulo, ...r });
      } catch (e) {
        hechos.push({ id: a.id, titulo: a.titulo, error: e.message });
      }
    }
    return ok(res, { revisados: toca.length, hechos });
  }

  // ── Suscritos y quien trae los avisos apagados ──────────────────────────────
  if (ruta === 'avisos/suscritos' && metodo === 'GET') {
    exige(yo, 'avisos', 'ver');
    const activos = await q(
      `select grupo, count(*)::int as c from push_suscripciones where activa = true group by grupo order by 2 desc`);
    const [apagados] = await q(`select count(*)::int as c from push_suscripciones where activa = false`);
    const [total] = await q(`select count(*)::int as c from push_suscripciones`);
    return ok(res, { por_grupo: activos, apagados: apagados.c, total: total.c });
  }

  // ── Plantillas guardadas ────────────────────────────────────────────────────
  if (partes[1] === 'plantillas') {
    if (metodo === 'GET') {
      exige(yo, 'avisos', 'ver');
      return ok(res, { plantillas: await q(`select * from aviso_plantillas where borrado = false order by nombre`) });
    }
    if (metodo === 'POST') {
      exige(yo, 'avisos', 'crear');
      const b = await cuerpo(req);
      if (!b.nombre || !b.titulo) return json(res, 400, { error: 'La plantilla necesita nombre y título.' });
      const f = await uno(
        `insert into aviso_plantillas (nombre, titulo, cuerpo, imagen, liga) values ($1,$2,$3,$4,$5) returning *`,
        [b.nombre, b.titulo, b.cuerpo || null, b.imagen || null, b.liga || null]);
      await anota(yo, 'avisos', 'guardo-plantilla', 'plantilla', f.id, { nombre: f.nombre });
      return ok(res, { plantilla: f });
    }
    if (metodo === 'DELETE' && partes[2]) {
      exige(yo, 'avisos', 'borrar');
      await q(`update aviso_plantillas set borrado = true where id = $1`, [partes[2]]);
      return ok(res, { listo: true });
    }
  }

  // ── Lista de avisos con su conteo ───────────────────────────────────────────
  if (ruta === 'avisos' && metodo === 'GET') {
    exige(yo, 'avisos', 'ver');
    const filas = await q(`select * from avisos where borrado = false order by coalesce(enviado_en, programado_para, creado) desc limit 100`);
    const p = exige(yo, 'avisos', 'ver');
    return ok(res, { filas, puedo: p.acciones });
  }

  // ── Crear (borrador o programado) ───────────────────────────────────────────
  if (ruta === 'avisos' && metodo === 'POST') {
    exige(yo, 'avisos', 'crear');
    const b = await cuerpo(req);
    if (!b.titulo) return json(res, 400, { error: 'No se guardó porque falta el título del aviso.' });
    const destino = b.destino || { tipo: 'todos' };
    const programado = b.programado_para ? new Date(b.programado_para) : null;
    if (programado && isNaN(programado.getTime())) {
      return json(res, 400, { error: 'La fecha de envío no se entiende.' });
    }
    const f = await uno(
      `insert into avisos (titulo, cuerpo, imagen, liga, destino, programado_para, estado, creado_por)
       values ($1,$2,$3,$4,$5,$6,$7,$8) returning *`,
      [b.titulo, b.cuerpo || null, b.imagen || null, b.liga || null,
       JSON.stringify(destino), programado, programado ? 'programado' : 'borrador', yo.nombre]);
    await anota(yo, 'avisos', programado ? 'programo' : 'guardo', 'aviso', f.id,
      { titulo: f.titulo, destino });
    return ok(res, { aviso: f });
  }

  // ── Mandar ahora (doble confirmacion cuando va a todos) ─────────────────────
  if (partes[1] && partes[2] === 'enviar' && metodo === 'POST') {
    exige(yo, 'avisos', 'publicar');
    const b = await cuerpo(req);
    const a = await uno(`select * from avisos where id = $1 and borrado = false`, [partes[1]]);
    if (!a) return json(res, 404, { error: 'Ese aviso ya no está.' });
    if (a.estado === 'enviado') return json(res, 400, { error: 'Ese aviso ya se mandó.' });
    const esTodos = !a.destino || a.destino.tipo === 'todos';
    if (esTodos && b.confirmo !== true) {
      const [c] = await q(`select count(*)::int as c from push_suscripciones where activa = true`);
      return json(res, 409, {
        confirmar: true,
        error: `Esto le va a llegar a ${c.c} ${c.c === 1 ? 'persona' : 'personas'}. Confirma para mandarlo.`,
        cuantos: c.c,
      });
    }
    const r = await manda(a, yo);
    const fresco = await uno(`select * from avisos where id = $1`, [a.id]);
    return ok(res, { aviso: fresco, ...r });
  }

  // ── Borrar ──────────────────────────────────────────────────────────────────
  if (partes[1] && metodo === 'DELETE') {
    exige(yo, 'avisos', 'borrar');
    const a = await uno(`select * from avisos where id = $1 and borrado = false`, [partes[1]]);
    if (!a) return json(res, 404, { error: 'Ese aviso ya no está.' });
    await q(`update avisos set borrado = true where id = $1`, [a.id]);
    await q(`insert into papelera (tabla, registro_id, etiqueta, datos, borrado_por)
             values ('avisos',$1,$2,$3,$4)`, [a.id, a.titulo, JSON.stringify(a), yo.nombre]);
    await anota(yo, 'avisos', 'borro', 'aviso', a.id, { titulo: a.titulo });
    return ok(res, { listo: true, a_papelera: true });
  }

  // ── Detalle de entregas de un aviso ─────────────────────────────────────────
  if (partes[1] && partes[2] === 'entregas' && metodo === 'GET') {
    exige(yo, 'avisos', 'ver');
    const filas = await q(
      `select estado, count(*)::int as c from aviso_entregas where aviso_id = $1 group by estado`,
      [partes[1]]);
    return ok(res, { entregas: filas });
  }

  return json(res, 404, { error: 'Esa dirección no existe en el panel.' });
}

module.exports = { manejar, manda };
