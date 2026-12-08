// NIVEL 1 — Bitacora con filtro (quien, que modulo, que accion, desde cuando).
const { q } = require('../_lib/db');
const { ok, json } = require('../_lib/http');
const { exige } = require('../_lib/roles');

async function manejar(ctx) {
  const { res, metodo, yo, url } = ctx;
  if (metodo !== 'GET') return json(res, 404, { error: 'Esa dirección no existe en el panel.' });
  exige(yo, 'bitacora', 'ver');

  const params = []; const cond = [];
  const quien = url.searchParams.get('quien');
  const modulo = url.searchParams.get('modulo');
  const accion = url.searchParams.get('accion');
  const desde = url.searchParams.get('desde');
  if (quien)  { params.push('%' + quien + '%'); cond.push(`quien ilike $${params.length}`); }
  if (modulo) { params.push(modulo); cond.push(`modulo = $${params.length}`); }
  if (accion) { params.push('%' + accion + '%'); cond.push(`accion ilike $${params.length}`); }
  if (desde)  { params.push(desde); cond.push(`cuando >= $${params.length}::timestamptz`); }
  const where = cond.length ? 'where ' + cond.join(' and ') : '';
  const limite = Math.min(Number(url.searchParams.get('limite') || 300), 1000);

  const filas = await q(
    `select * from bitacora ${where} order by cuando desc limit ${limite}`, params);
  const modulos = await q(`select distinct modulo from bitacora where modulo is not null order by modulo`);
  const acciones = await q(`select distinct accion from bitacora where accion is not null order by accion`);
  return ok(res, {
    filas,
    modulos: modulos.map((m) => m.modulo),
    acciones: acciones.map((a) => a.accion),
  });
}

module.exports = { manejar };
