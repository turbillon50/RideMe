const crypto = require('crypto');
const { q, uno } = require('./db');

const DIAS_SESION = 30;

// ───────────────────────── claves (scrypt, sin dependencias nativas) ──────────
function hashClave(clave) {
  const sal = crypto.randomBytes(16);
  const dk = crypto.scryptSync(String(clave), sal, 64, { N: 16384, r: 8, p: 1 });
  return 's1$' + sal.toString('base64url') + '$' + dk.toString('base64url');
}

function verificaClave(clave, guardado) {
  if (!guardado) return false;
  const partes = String(guardado).split('$');
  if (partes.length !== 3 || partes[0] !== 's1') return false;
  const sal = Buffer.from(partes[1], 'base64url');
  const esperado = Buffer.from(partes[2], 'base64url');
  const dk = crypto.scryptSync(String(clave), sal, esperado.length, { N: 16384, r: 8, p: 1 });
  return dk.length === esperado.length && crypto.timingSafeEqual(dk, esperado);
}

function hashToken(token) {
  return crypto.createHmac('sha256', process.env.SESSION_SECRET || 'sin-secreto')
    .update(String(token)).digest('base64url');
}

function nuevoToken(prefijo = 'pm') {
  return prefijo + '_' + crypto.randomBytes(32).toString('base64url');
}

// ───────────────────────── el dueño ───────────────────────────────────────────
// La clave la escoge Luis y llega por PANEL_CLAVE_INICIAL. Si el dueño todavia
// no tiene clave guardada y la variable existe, la primera entrada la siembra.
async function dueno() {
  return await uno(`select * from personas where es_dueno = true and borrado = false limit 1`);
}

async function aseguraDueno() {
  let d = await dueno();
  if (!d) {
    d = await uno(
      `insert into personas (nombre, correo, es_dueno) values ($1,$2,true) returning *`,
      ['Dueño del negocio', 'dueno@negocio-ejemplo.mx']
    );
  }
  return d;
}

// ───────────────────────── sesiones ───────────────────────────────────────────
async function creaSesion(personaId, dispositivo) {
  const token = nuevoToken('ses');
  const expira = new Date(Date.now() + DIAS_SESION * 864e5);
  await q(
    `insert into sesiones (persona_id, token_hash, dispositivo, expira) values ($1,$2,$3,$4)`,
    [personaId, hashToken(token), (dispositivo || '').slice(0, 200), expira]
  );
  return { token, expira };
}

// Devuelve el actor: dueño, colaborador, o la casa (soporte) / el MCP.
async function actor(req) {
  const h = req.headers || {};
  const bearer = String(h.authorization || '').replace(/^Bearer\s+/i, '').trim();
  const cab = String(h['x-panel-token'] || '').trim();
  const token = bearer || cab;
  if (!token) return null;

  // Acceso de soporte de la casa (CASA_PANEL_TOKEN). No es una persona del negocio.
  const casa = process.env.CASA_PANEL_TOKEN;
  if (casa && token.length === casa.length &&
      crypto.timingSafeEqual(Buffer.from(token), Buffer.from(casa))) {
    return { id: null, nombre: 'Soporte de la casa', es_dueno: true, via: 'casa', permisos: null };
  }

  // Token de MCP
  if (token.startsWith('mcp_')) {
    const t = await uno(
      `select m.*, p.nombre as persona_nombre, p.es_dueno, p.estado as persona_estado, p.driver_id
         from mcp_tokens m left join personas p on p.id = m.persona_id
        where m.token_hash = $1 and m.activo = true`, [hashToken(token)]);
    if (!t) return null;
    await q(`update mcp_tokens set ultimo_uso = now() where id = $1`, [t.id]);
    const permisos = t.persona_id ? await permisosDe(t.persona_id) : null;
    return {
      id: t.persona_id, nombre: t.persona_nombre || 'MCP del negocio',
      es_dueno: t.es_dueno === true || !t.persona_id, via: 'mcp', permisos, driver_id: t.driver_id || null,
    };
  }

  // Sesion del panel
  const s = await uno(
    `select s.*, p.nombre, p.es_dueno, p.estado, p.sesiones_validas_desde, p.borrado, p.driver_id
       from sesiones s join personas p on p.id = s.persona_id
      where s.token_hash = $1`, [hashToken(token)]);
  if (!s) return null;
  if (new Date(s.expira) < new Date()) return null;
  if (s.borrado || s.estado !== 'activa') return null;
  // "cerrar sesion en todos los dispositivos": invalida lo creado antes del corte
  if (new Date(s.creada) < new Date(s.sesiones_validas_desde)) return null;

  const permisos = s.es_dueno ? null : await permisosDe(s.persona_id);
  return {
    id: s.persona_id, nombre: s.nombre, es_dueno: s.es_dueno,
    via: 'panel', sesion_id: s.id, permisos, driver_id: s.driver_id || null,
  };
}

async function permisosDe(personaId) {
  const filas = await q(
    `select r.nombre, r.permisos from roles r
       join persona_roles pr on pr.rol_id = r.id
      where pr.persona_id = $1 and r.borrado = false`, [personaId]);
  const todos = [];
  for (const f of filas) {
    const ps = Array.isArray(f.permisos) ? f.permisos : [];
    for (const p of ps) todos.push({ ...p, rol: f.nombre });
  }
  return todos;
}

module.exports = {
  hashClave, verificaClave, hashToken, nuevoToken,
  dueno, aseguraDueno, creaSesion, actor, permisosDe, DIAS_SESION,
};
