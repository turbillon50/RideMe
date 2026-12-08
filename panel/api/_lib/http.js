// Utilidades de respuesta. Todos los errores salen en lenguaje humano.

function json(res, codigo, cuerpo) {
  res.statusCode = codigo;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  res.end(JSON.stringify(cuerpo));
}

function ok(res, cuerpo = {}) { json(res, 200, cuerpo); }

function falla(res, e) {
  if (e && e.esNegado) return json(res, e.codigo || 403, { error: e.message });
  console.error('falla:', e && e.stack || e);
  return json(res, 500, { error: 'Algo se atoró de nuestro lado. Vuelve a intentarlo en un momento.' });
}

async function cuerpo(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  const trozos = [];
  for await (const t of req) trozos.push(t);
  const crudo = Buffer.concat(trozos).toString('utf8');
  if (!crudo) return {};
  try { return JSON.parse(crudo); } catch { return { _crudo: crudo }; }
}

async function crudo(req) {
  if (req.body && Buffer.isBuffer(req.body)) return req.body;
  const trozos = [];
  for await (const t of req) trozos.push(t);
  return Buffer.concat(trozos);
}

module.exports = { json, ok, falla, cuerpo, crudo };
