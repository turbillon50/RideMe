// NIVEL 1 — Subir, reemplazar y descargar fotos y archivos (Vercel Blob).
// El dueño decide quien sube, quien descarga y quien exporta (permisos aparte).
const { q, uno } = require('../_lib/db');
const { ok, json, cuerpo, crudo } = require('../_lib/http');
const { anota } = require('../_lib/bitacora');
const { exige } = require('../_lib/roles');

const MAX_BYTES = 12 * 1024 * 1024;
const TIPOS_OK = new Set([
  'image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif',
  'application/pdf', 'text/csv', 'video/mp4', 'video/webm',
]);

async function manejar(ctx) {
  const { res, ruta, metodo, req, yo, url } = ctx;
  const partes = ruta.split('/');

  // ── Lista ───────────────────────────────────────────────────────────────────
  if (metodo === 'GET' && !partes[1]) {
    exige(yo, 'archivos', 'ver');
    const carpeta = url.searchParams.get('carpeta');
    const params = []; let where = 'where borrado = false';
    if (carpeta) { params.push(carpeta); where += ` and carpeta = $${params.length}`; }
    const filas = await q(`select * from archivos ${where} order by creado desc limit 300`, params);
    const p = exige(yo, 'archivos', 'ver');
    return ok(res, { filas, puedo: p.acciones });
  }

  // ── Subir ───────────────────────────────────────────────────────────────────
  if (metodo === 'POST' && partes[1] === 'subir') {
    exige(yo, 'archivos', 'subir');
    const nombre = String(url.searchParams.get('nombre') || 'archivo');
    const carpeta = String(url.searchParams.get('carpeta') || 'general');
    const tipo = String(req.headers['x-tipo-archivo'] || req.headers['content-type'] || 'application/octet-stream')
      .split(';')[0].trim();
    if (!TIPOS_OK.has(tipo)) {
      return json(res, 400, {
        error: `No se subió: los archivos de tipo "${tipo}" no se aceptan. Usa fotos, PDF, CSV o video.`,
      });
    }
    const bytes = await crudo(req);
    if (!bytes.length) return json(res, 400, { error: 'No se subió porque el archivo llegó vacío.' });
    if (bytes.length > MAX_BYTES) {
      return json(res, 400, {
        error: `No se subió porque pesa más de ${Math.round(MAX_BYTES / 1048576)} MB.`,
      });
    }
    if (!process.env.BLOB_READ_WRITE_TOKEN) {
      return json(res, 503, { error: 'El guardado de archivos no está configurado todavía.' });
    }
    const { put } = require('@vercel/blob');
    const limpio = nombre.replace(/[^\w.\-]+/g, '-').slice(0, 80);
    const subido = await put(`${carpeta}/${Date.now()}-${limpio}`, bytes, {
      access: 'public', contentType: tipo, addRandomSuffix: false,
    });
    const f = await uno(
      `insert into archivos (nombre, url, tipo, bytes, carpeta, subido_por)
       values ($1,$2,$3,$4,$5,$6) returning *`,
      [limpio, subido.url, tipo, bytes.length, carpeta, yo.nombre]);
    await anota(yo, 'archivos', 'subio', 'archivo', f.id, { nombre: limpio, bytes: bytes.length });
    return ok(res, { archivo: f });
  }

  // ── Descargar (permiso aparte) ──────────────────────────────────────────────
  if (metodo === 'GET' && partes[1] === 'descargar' && partes[2]) {
    exige(yo, 'archivos', 'descargar');
    const f = await uno(`select * from archivos where id = $1 and borrado = false`, [partes[2]]);
    if (!f) return json(res, 404, { error: 'Ese archivo ya no está.' });
    await anota(yo, 'archivos', 'descargo', 'archivo', f.id, { nombre: f.nombre });
    res.statusCode = 302;
    res.setHeader('location', f.url);
    return res.end();
  }

  // ── Borrar (a la papelera) ──────────────────────────────────────────────────
  if (metodo === 'DELETE' && partes[1]) {
    exige(yo, 'archivos', 'borrar');
    const f = await uno(`select * from archivos where id = $1 and borrado = false`, [partes[1]]);
    if (!f) return json(res, 404, { error: 'Ese archivo ya no está.' });
    await q(`update archivos set borrado = true where id = $1`, [f.id]);
    await q(`insert into papelera (tabla, registro_id, etiqueta, datos, borrado_por)
             values ('archivos',$1,$2,$3,$4)`,
      [f.id, f.nombre, JSON.stringify(f), yo.nombre]);
    await anota(yo, 'archivos', 'borro', 'archivo', f.id, { nombre: f.nombre });
    return ok(res, { listo: true, a_papelera: true });
  }

  // ── Renombrar / mover de carpeta ────────────────────────────────────────────
  if (metodo === 'PATCH' && partes[1]) {
    exige(yo, 'archivos', 'editar');
    const b = await cuerpo(req);
    const f = await uno(
      `update archivos set nombre = coalesce($2,nombre), carpeta = coalesce($3,carpeta)
        where id = $1 and borrado = false returning *`,
      [partes[1], b.nombre || null, b.carpeta || null]);
    if (!f) return json(res, 404, { error: 'Ese archivo ya no está.' });
    await anota(yo, 'archivos', 'cambio', 'archivo', f.id, { nombre: f.nombre });
    return ok(res, { archivo: f });
  }

  return json(res, 404, { error: 'Esa dirección no existe en el panel.' });
}

module.exports = { manejar };
