// NIVEL 4 — Dispositivos: registro, estado por latido, prueba, y "dónde andan".
const { q, uno } = require('../_lib/db');
const { ok, json, cuerpo } = require('../_lib/http');
const { anota } = require('../_lib/bitacora');
const { exige } = require('../_lib/roles');
const auth = require('../_lib/auth');

const MINUTOS_SIN_SENAL = 15;

function estadoDe(ultimoLatido) {
  if (!ultimoLatido) return 'nunca se ha conectado';
  const min = (Date.now() - new Date(ultimoLatido).getTime()) / 60000;
  return min <= MINUTOS_SIN_SENAL ? 'conectado' : 'sin señal';
}

async function manejar(ctx) {
  const { res, ruta, metodo, req, yo, url } = ctx;
  const partes = ruta.split('/');

  // ── El dispositivo reporta su latido con su propio token (sin sesion) ───────
  if (ruta === 'dispositivos/latido' && metodo === 'POST') {
    const b = await cuerpo(req);
    const token = String(b.token || req.headers['x-dispositivo-token'] || '');
    if (!token) return json(res, 400, { error: 'Falta el token del dispositivo.' });
    const d = await uno(
      `update dispositivos set ultimo_latido = now(), estado = 'conectado'
        where token_hash = $1 and borrado = false returning id, nombre, tipo`,
      [auth.hashToken(token)]);
    if (!d) return json(res, 401, { error: 'Ese dispositivo no está registrado.' });
    // lo que registra un dispositivo entra a la bitacora
    if (b.evento) {
      await anota({ nombre: d.nombre + ' (dispositivo)', id: null }, 'dispositivos',
        String(b.evento).slice(0, 40), d.tipo, d.id, b.detalle || {});
    }
    return ok(res, { listo: true, dispositivo: d.nombre });
  }

  // ── La app movil reporta su posicion ("dónde andan") ────────────────────────
  if (ruta === 'movil/posicion' && metodo === 'POST') {
    const b = await cuerpo(req);
    if (!b.movil || b.lat == null || b.lng == null) {
      return json(res, 400, { error: 'Falta quién es y dónde está.' });
    }
    await q(`insert into posiciones (movil, lat, lng) values ($1,$2,$3)`,
      [String(b.movil).slice(0, 80), Number(b.lat), Number(b.lng)]);
    // geocercas: avisa al entrar o salir de una zona
    const zonas = await q(
      `select z.id, z.nombre, z.poligono, g.aviso_al from geocercas g
         join zonas z on z.id = g.zona_id
        where g.activa = true and g.borrado = false and z.borrado = false`);
    const dentro = [];
    for (const z of zonas) {
      if (puntoEnPoligono(Number(b.lat), Number(b.lng), z.poligono)) dentro.push(z.nombre);
    }
    return ok(res, { listo: true, dentro_de: dentro });
  }

  // ── "Dónde andan" en vivo ───────────────────────────────────────────────────
  if (ruta === 'movil/donde' && metodo === 'GET') {
    exige(yo, 'donde', 'ver');
    const filas = await q(
      `select distinct on (movil) movil, lat, lng, cuando
         from posiciones where cuando > now() - interval '12 hours'
        order by movil, cuando desc`);
    return ok(res, {
      moviles: filas.map((f) => ({
        ...f,
        hace_minutos: Math.round((Date.now() - new Date(f.cuando).getTime()) / 60000),
      })),
    });
  }

  // ── El rastro de uno ────────────────────────────────────────────────────────
  if (partes[0] === 'movil' && partes[1] === 'rastro' && metodo === 'GET') {
    exige(yo, 'donde', 'ver');
    const movil = url.searchParams.get('movil');
    if (!movil) return json(res, 400, { error: 'Falta decir de quién.' });
    const filas = await q(
      `select lat, lng, cuando from posiciones where movil = $1
        and cuando > now() - interval '24 hours' order by cuando`, [movil]);
    return ok(res, { rastro: filas });
  }

  // ── Lista de dispositivos con su estado real ────────────────────────────────
  if (ruta === 'dispositivos' && metodo === 'GET') {
    const p = exige(yo, 'dispositivos', 'ver');
    const filas = await q(
      `select id, nombre, tipo, ubicacion, responsable, prefijo, enlace_hls, ultimo_latido, creado
         from dispositivos where borrado = false order by tipo, nombre`);
    return ok(res, {
      filas: filas.map((f) => ({
        ...f,
        estado: estadoDe(f.ultimo_latido),
        hace_minutos: f.ultimo_latido
          ? Math.round((Date.now() - new Date(f.ultimo_latido).getTime()) / 60000) : null,
      })),
      puedo: p.acciones,
      minutos_sin_senal: MINUTOS_SIN_SENAL,
    });
  }

  // ── Registrar un dispositivo (entrega su token UNA vez) ─────────────────────
  if (ruta === 'dispositivos' && metodo === 'POST') {
    exige(yo, 'dispositivos', 'crear');
    const b = await cuerpo(req);
    if (!b.nombre) return json(res, 400, { error: 'No se guardó porque falta el nombre.' });
    if (!b.tipo) return json(res, 400, { error: 'No se guardó porque falta decir qué tipo de aparato es.' });
    const token = auth.nuevoToken('dis');
    const d = await uno(
      `insert into dispositivos (nombre, tipo, ubicacion, responsable, token_hash, prefijo, enlace_hls)
       values ($1,$2,$3,$4,$5,$6,$7) returning id, nombre, tipo, ubicacion, responsable, prefijo`,
      [b.nombre, b.tipo, b.ubicacion || null, b.responsable || null,
       auth.hashToken(token), token.slice(0, 12), b.enlace_hls || null]);
    await anota(yo, 'dispositivos', 'registro', b.tipo, d.id, { nombre: d.nombre });
    return ok(res, { dispositivo: d, token, aviso: 'Guárdalo ahora: no se vuelve a mostrar.' });
  }

  // ── Regenerar el token de un dispositivo ────────────────────────────────────
  if (partes[1] && partes[2] === 'token' && metodo === 'POST') {
    exige(yo, 'dispositivos', 'editar');
    const token = auth.nuevoToken('dis');
    const d = await uno(
      `update dispositivos set token_hash = $2, prefijo = $3 where id = $1 and borrado = false
        returning id, nombre`, [partes[1], auth.hashToken(token), token.slice(0, 12)]);
    if (!d) return json(res, 404, { error: 'Ese dispositivo ya no está.' });
    await anota(yo, 'dispositivos', 'regenero-token', 'dispositivo', d.id, { nombre: d.nombre });
    return ok(res, { token, aviso: 'Guárdalo ahora: no se vuelve a mostrar.' });
  }

  // ── Prueba ("imprimir prueba" / "leer tarjeta"): queda en la bitacora ───────
  if (partes[1] && partes[2] === 'prueba' && metodo === 'POST') {
    exige(yo, 'dispositivos', 'editar');
    const b = await cuerpo(req);
    const d = await uno(`select * from dispositivos where id = $1 and borrado = false`, [partes[1]]);
    if (!d) return json(res, 404, { error: 'Ese dispositivo ya no está.' });
    await anota(yo, 'dispositivos', 'probo', d.tipo, d.id,
      { nombre: d.nombre, resultado: b.resultado || 'sin respuesta', via: b.via || 'navegador' });
    return ok(res, { listo: true, anotado: true });
  }

  // ── Cambiar / borrar ────────────────────────────────────────────────────────
  if (partes[1] && metodo === 'PATCH') {
    exige(yo, 'dispositivos', 'editar');
    const b = await cuerpo(req);
    const d = await uno(
      `update dispositivos set nombre = coalesce($2,nombre), tipo = coalesce($3,tipo),
              ubicacion = coalesce($4,ubicacion), responsable = coalesce($5,responsable),
              enlace_hls = coalesce($6,enlace_hls)
        where id = $1 and borrado = false returning id, nombre, tipo, ubicacion, responsable, enlace_hls`,
      [partes[1], b.nombre || null, b.tipo || null, b.ubicacion ?? null,
       b.responsable ?? null, b.enlace_hls ?? null]);
    if (!d) return json(res, 404, { error: 'Ese dispositivo ya no está.' });
    await anota(yo, 'dispositivos', 'cambio', d.tipo, d.id, { nombre: d.nombre });
    return ok(res, { dispositivo: d });
  }

  if (partes[1] && metodo === 'DELETE') {
    exige(yo, 'dispositivos', 'borrar');
    const d = await uno(`select * from dispositivos where id = $1 and borrado = false`, [partes[1]]);
    if (!d) return json(res, 404, { error: 'Ese dispositivo ya no está.' });
    await q(`update dispositivos set borrado = true where id = $1`, [d.id]);
    await q(`insert into papelera (tabla, registro_id, etiqueta, datos, borrado_por)
             values ('dispositivos',$1,$2,$3,$4)`, [d.id, d.nombre, JSON.stringify(d), yo.nombre]);
    await anota(yo, 'dispositivos', 'borro', d.tipo, d.id, { nombre: d.nombre });
    return ok(res, { listo: true, a_papelera: true });
  }

  return json(res, 404, { error: 'Esa dirección no existe en el panel.' });
}

// rayo cruzado, para geocercas
function puntoEnPoligono(lat, lng, poligono) {
  const pts = Array.isArray(poligono) ? poligono : [];
  let dentro = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [yi, xi] = pts[i], [yj, xj] = pts[j];
    const cruza = ((xi > lng) !== (xj > lng)) &&
      (lat < (yj - yi) * (lng - xi) / ((xj - xi) || 1e-12) + yi);
    if (cruza) dentro = !dentro;
  }
  return dentro;
}

module.exports = { manejar, puntoEnPoligono, estadoDe };
