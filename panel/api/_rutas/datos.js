// NIVEL 1 y 5 — CRUD de todas las secciones de datos con permisos por atributos,
// papelera, bitacora, e importar/exportar CSV.
const { q, uno } = require('../_lib/db');
const { ok, json, cuerpo } = require('../_lib/http');
const { anota } = require('../_lib/bitacora');
const { exige, exigeLimite, filtroAlcance, Negado } = require('../_lib/roles');
const { TABLAS, ordenDe, tieneCreado } = require('../_lib/config');

const JSONB = new Set(['items', 'condiciones', 'poligono', 'puntos', 'detalle']);

function def(tabla) {
  const d = TABLAS[tabla];
  if (!d) throw new Negado('Esa sección no existe en el panel.', 404);
  return d;
}

function limpia(d, b) {
  const cols = [], vals = [];
  for (const c of d.campos) {
    if (!(c in b)) continue;
    let v = b[c];
    if (v === '') v = null;
    if (JSONB.has(c) && v != null && typeof v !== 'string') v = JSON.stringify(v);
    cols.push(c); vals.push(v);
  }
  return { cols, vals };
}

// ───────────────────────────── CSV ────────────────────────────────────────────
function aCsv(filas, campos) {
  const esc = (v) => {
    if (v == null) return '';
    const s = typeof v === 'object' ? JSON.stringify(v) : String(v);
    return /[",\n;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  return [campos.join(','), ...filas.map((f) => campos.map((c) => esc(f[c])).join(','))].join('\n');
}

function deCsv(texto) {
  const lineas = String(texto).replace(/\r\n/g, '\n').split('\n').filter((l) => l.trim() !== '');
  if (!lineas.length) return [];
  const parte = (l) => {
    const out = []; let cur = ''; let dentro = false;
    for (let i = 0; i < l.length; i++) {
      const ch = l[i];
      if (dentro) {
        if (ch === '"' && l[i + 1] === '"') { cur += '"'; i++; }
        else if (ch === '"') dentro = false;
        else cur += ch;
      } else if (ch === '"') dentro = true;
      else if (ch === ',') { out.push(cur); cur = ''; }
      else cur += ch;
    }
    out.push(cur);
    return out;
  };
  const cab = parte(lineas[0]).map((h) => h.trim());
  return lineas.slice(1).map((l) => {
    const v = parte(l); const o = {};
    cab.forEach((h, i) => { o[h] = v[i] === undefined ? null : v[i]; });
    return o;
  });
}

async function manejar(ctx) {
  const { res, ruta, metodo, req, yo, url } = ctx;
  const partes = ruta.split('/');     // datos / <tabla> / <id|exportar|importar>
  const tabla = partes[1];
  if (!tabla) return json(res, 404, { error: 'Falta decir de qué sección.' });
  const d = def(tabla);

  // ── Exportar (permiso aparte: 'exportar') ───────────────────────────────────
  if (partes[2] === 'exportar' && metodo === 'GET') {
    const p = exige(yo, d.modulo, 'exportar');
    const alc = filtroAlcance(p, yo, tabla, 1);
    const filas = await q(
      `select * from ${tabla} where borrado = false ${alc.texto} order by ${ordenDe(tabla)} limit 10000`,
      alc.params);
    const campos = ['id', ...d.campos];
    if (tieneCreado(tabla)) campos.push('creado');
    await anota(yo, d.modulo, 'exporto', tabla, null, { renglones: filas.length });
    res.statusCode = 200;
    res.setHeader('content-type', 'text/csv; charset=utf-8');
    res.setHeader('content-disposition', `attachment; filename="${tabla}.csv"`);
    return res.end('﻿' + aCsv(filas, campos));
  }

  // ── Importar ────────────────────────────────────────────────────────────────
  if (partes[2] === 'importar' && metodo === 'POST') {
    const p = exige(yo, d.modulo, 'crear');
    const b = await cuerpo(req);
    const texto = b.csv || b._crudo || '';
    const renglones = deCsv(texto);
    if (!renglones.length) return json(res, 400, { error: 'El archivo no trae renglones.' });
    let metidos = 0; const problemas = [];
    for (const [i, r] of renglones.entries()) {
      try {
        const { cols, vals } = limpia(d, r);
        if (!cols.length) { problemas.push(`Renglón ${i + 2}: ninguna columna reconocida.`); continue; }
        if (d.monto && r[d.monto] != null) exigeLimite(p, d.monto, Number(r[d.monto]));
        const marcas = cols.map((_, k) => `$${k + 1}`).join(',');
        await q(`insert into ${tabla} (${cols.join(',')}) values (${marcas})`, vals);
        metidos++;
      } catch (e) {
        problemas.push(`Renglón ${i + 2}: ${e.message}`);
        if (problemas.length > 20) break;
      }
    }
    await anota(yo, d.modulo, 'importo', tabla, null, { metidos, problemas: problemas.length });
    return ok(res, { metidos, problemas });
  }

  // ── Lista ───────────────────────────────────────────────────────────────────
  if (metodo === 'GET' && !partes[2]) {
    const p = exige(yo, d.modulo, 'ver');
    const buscar = url.searchParams.get('q');
    const limite = Math.min(Number(url.searchParams.get('limite') || 200), 1000);
    const params = []; let where = `where borrado = false`;
    if (buscar) {
      params.push('%' + buscar + '%');
      where += ` and ${d.etiqueta}::text ilike $${params.length}`;
    }
    const alc = filtroAlcance(p, yo, tabla, params.length + 1);
    params.push(...alc.params);
    const orden = ordenDe(tabla);
    const filas = await q(
      `select * from ${tabla} ${where} ${alc.texto} order by ${orden} limit ${limite}`, params);
    return ok(res, { filas, puedo: p.acciones, alcance: p.alcance, limites: p.limites });
  }

  // ── Un registro ─────────────────────────────────────────────────────────────
  if (metodo === 'GET' && partes[2]) {
    const p = exige(yo, d.modulo, 'ver');
    const alc = filtroAlcance(p, yo, tabla, 2);
    const f = await uno(
      `select * from ${tabla} where id = $1 and borrado = false ${alc.texto}`,
      [partes[2], ...alc.params]);
    if (!f) return json(res, 404, { error: 'Ese registro ya no está, o no te toca verlo.' });
    return ok(res, { fila: f });
  }

  // ── Agregar ─────────────────────────────────────────────────────────────────
  if (metodo === 'POST' && !partes[2]) {
    const p = exige(yo, d.modulo, 'crear');
    const b = await cuerpo(req);
    if (!b[d.etiqueta]) {
      return json(res, 400, { error: `No se guardó porque falta ${d.etiqueta.replace(/_/g, ' ')}.` });
    }
    if (d.monto && b[d.monto] != null) exigeLimite(p, d.monto, Number(b[d.monto]));
    const { cols, vals } = limpia(d, b);
    // RideMe: lo que agrega un chofer queda a su nombre (su conductor ligado).
    if (d.propio === 'conductor_id') {
      const did = yo.driver_id || b.conductor_id;
      if (!did) return json(res, 400, { error: 'Esto se registra desde la cuenta de un conductor.' });
      cols.push('conductor_id'); vals.push(did);
    }
    const marcas = cols.map((_, k) => `$${k + 1}`).join(',');
    const f = await uno(
      `insert into ${tabla} (${cols.join(',')}) values (${marcas}) returning *`, vals);
    await anota(yo, d.modulo, 'agrego', tabla, f.id, { etiqueta: f[d.etiqueta] });
    return ok(res, { fila: f });
  }

  // ── Cambiar ─────────────────────────────────────────────────────────────────
  if ((metodo === 'PATCH' || metodo === 'PUT') && partes[2]) {
    const p = exige(yo, d.modulo, 'editar');
    const b = await cuerpo(req);
    const alcLee = filtroAlcance(p, yo, tabla, 2);
    const antes = await uno(
      `select * from ${tabla} where id = $1 and borrado = false ${alcLee.texto}`,
      [partes[2], ...alcLee.params]);
    if (!antes) return json(res, 404, { error: 'Ese registro ya no está, o no te toca cambiarlo.' });
    if (d.monto && b[d.monto] != null) exigeLimite(p, d.monto, Number(b[d.monto]));
    const { cols, vals } = limpia(d, b);
    if (!cols.length) return json(res, 400, { error: 'No mandaste nada que cambiar.' });
    const set = cols.map((c, k) => `${c} = $${k + 2}`).join(', ');
    const f = await uno(`update ${tabla} set ${set} where id = $1 returning *`, [partes[2], ...vals]);
    // cambiar precio es accion critica: va con su antes y despues
    const detalle = { etiqueta: f[d.etiqueta] };
    if ('precio' in b && antes.precio !== f.precio) {
      detalle.precio_antes = antes.precio; detalle.precio_ahora = f.precio;
    }
    await anota(yo, d.modulo, 'precio' in b && antes.precio !== f.precio ? 'cambio-precio' : 'cambio',
      tabla, f.id, detalle);
    // RideMe: el conductor recibe su recibo cuando se marca pagada su cuota.
    if (tabla === 'cuotas' && antes.estado !== 'pagado' && f.estado === 'pagado') {
      await require('../_lib/correo-pagos').reciboDeCuota(f.id);
    }
    return ok(res, { fila: f });
  }

  // ── Borrar (se va a la papelera, nunca se pierde) ───────────────────────────
  if (metodo === 'DELETE' && partes[2]) {
    const p = exige(yo, d.modulo, 'borrar');
    const alc = filtroAlcance(p, yo, tabla, 2);
    const f = await uno(
      `select * from ${tabla} where id = $1 and borrado = false ${alc.texto}`,
      [partes[2], ...alc.params]);
    if (!f) return json(res, 404, { error: 'Ese registro ya no está, o no te toca borrarlo.' });
    await q(`update ${tabla} set borrado = true where id = $1`, [partes[2]]);
    await q(`insert into papelera (tabla, registro_id, etiqueta, datos, borrado_por)
             values ($1,$2,$3,$4,$5)`,
      [tabla, String(f.id), String(f[d.etiqueta] ?? ''), JSON.stringify(f), yo.nombre]);
    await anota(yo, d.modulo, 'borro', tabla, f.id, { etiqueta: f[d.etiqueta] });
    return ok(res, { listo: true, a_papelera: true });
  }

  return json(res, 404, { error: 'Esa dirección no existe en el panel.' });
}

module.exports = { manejar, aCsv, deCsv };
