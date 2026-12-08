// NIVEL 2 — MCP propio de la app en /api/mcp (Streamable HTTP, JSON-RPC 2.0).
// Entra con su token (guardado con hash). Las herramientas respetan los roles:
// si el rol del token no puede, responde el mismo 403 en lenguaje de dueño.
const { q, uno } = require('../_lib/db');
const { ok, json, cuerpo } = require('../_lib/http');
const { anota } = require('../_lib/bitacora');
const { exige, Negado, mapaDePermisos } = require('../_lib/roles');
const { CONFIG, TABLAS, moduloEncendido, ordenDe } = require('../_lib/config');
const auth = require('../_lib/auth');

const PROTOCOLO = '2025-06-18';

// ───────────────────────── herramientas ───────────────────────────────────────
const HERRAMIENTAS = [
  {
    name: 'que_hacer_hoy',
    title: 'Qué hay que hacer hoy',
    description: 'Los pendientes reales del negocio de hoy: pedidos nuevos, citas, mensajes sin contestar.',
    inputSchema: { type: 'object', properties: {} },
    modulo: 'inicio', accion: 'ver',
    async correr(yo) {
      const { queHacerHoy } = require('./inicio');
      const hoy = await queHacerHoy(yo);
      if (!hoy.length) return 'Hoy no hay nada urgente.';
      return hoy.map((r) => `• ${r.texto} (${r.accion})`).join('\n');
    },
  },
  {
    name: 'buscar',
    title: 'Buscar en el negocio',
    description: 'Busca un cliente, un producto, un pedido o una cita por su nombre o folio.',
    inputSchema: {
      type: 'object',
      properties: { texto: { type: 'string', description: 'Qué buscar' } },
      required: ['texto'],
    },
    modulo: 'inicio', accion: 'ver',
    async correr(yo, args) {
      const t = '%' + String(args.texto || '') + '%';
      const partes = [];
      const cli = await q(`select nombre, telefono from clientes where borrado = false and nombre ilike $1 limit 5`, [t]);
      if (cli.length) partes.push('Clientes:\n' + cli.map((c) => `• ${c.nombre} ${c.telefono || ''}`).join('\n'));
      const pro = await q(`select nombre, precio from catalogo where borrado = false and nombre ilike $1 limit 5`, [t]);
      if (pro.length) partes.push('Productos:\n' + pro.map((p) => `• ${p.nombre} — $${p.precio}`).join('\n'));
      const ped = await q(`select folio, estado, total from pedidos where borrado = false and (folio ilike $1 or cliente_nombre ilike $1) limit 5`, [t]);
      if (ped.length) partes.push('Pedidos:\n' + ped.map((p) => `• ${p.folio} ${p.estado} $${p.total}`).join('\n'));
      return partes.length ? partes.join('\n\n') : 'No encontré nada con eso.';
    },
  },
  {
    name: 'listar',
    title: 'Ver una lista del negocio',
    description: 'Lista los registros de una sección: catálogo, clientes, pedidos, citas, pendientes, promociones o sucursales.',
    inputSchema: {
      type: 'object',
      properties: {
        seccion: { type: 'string', description: 'catalogo | clientes | pedidos | citas | pendientes | promociones | sucursales' },
        limite: { type: 'integer', description: 'Cuántos renglones, hasta 50' },
      },
      required: ['seccion'],
    },
    async correr(yo, args) {
      const tabla = String(args.seccion || '');
      const d = TABLAS[tabla];
      if (!d) throw new Negado(`La sección "${tabla}" no existe. Usa: ${Object.keys(TABLAS).join(', ')}.`, 400);
      exige(yo, d.modulo, 'ver');
      const limite = Math.min(Number(args.limite || 20), 50);
      const filas = await q(`select * from ${tabla} where borrado = false order by ${ordenDe(tabla)} limit ${limite}`);
      if (!filas.length) return `Todavía no hay nada en ${tabla}.`;
      return filas.map((f) => {
        const campos = d.campos.slice(0, 4).map((c) => `${c}: ${f[c] ?? '—'}`).join(' · ');
        return `• ${campos}`;
      }).join('\n');
    },
  },
  {
    name: 'agregar',
    title: 'Agregar un registro',
    description: 'Agrega un registro a una sección del negocio. Respeta los permisos de quien entra.',
    inputSchema: {
      type: 'object',
      properties: {
        seccion: { type: 'string' },
        datos: { type: 'object', description: 'Los campos del registro' },
      },
      required: ['seccion', 'datos'],
    },
    async correr(yo, args) {
      const tabla = String(args.seccion || '');
      const d = TABLAS[tabla];
      if (!d) throw new Negado(`La sección "${tabla}" no existe.`, 400);
      exige(yo, d.modulo, 'crear');
      const b = args.datos || {};
      if (!b[d.etiqueta]) throw new Negado(`No se guardó porque falta ${d.etiqueta.replace(/_/g, ' ')}.`, 400);
      const cols = [], vals = [];
      for (const c of d.campos) {
        if (!(c in b)) continue;
        let v = b[c];
        if (v != null && typeof v === 'object') v = JSON.stringify(v);
        cols.push(c); vals.push(v);
      }
      const marcas = cols.map((_, k) => `$${k + 1}`).join(',');
      const f = await uno(`insert into ${tabla} (${cols.join(',')}) values (${marcas}) returning *`, vals);
      await anota(yo, d.modulo, 'agrego', tabla, f.id, { via: 'mcp', etiqueta: f[d.etiqueta] });
      return `Listo: se agregó "${f[d.etiqueta]}" en ${tabla}.`;
    },
  },
  {
    name: 'cambiar',
    title: 'Cambiar un registro',
    description: 'Cambia campos de un registro existente por su id. Respeta los permisos de quien entra.',
    inputSchema: {
      type: 'object',
      properties: { seccion: { type: 'string' }, id: { type: 'string' }, datos: { type: 'object' } },
      required: ['seccion', 'id', 'datos'],
    },
    async correr(yo, args) {
      const tabla = String(args.seccion || '');
      const d = TABLAS[tabla];
      if (!d) throw new Negado(`La sección "${tabla}" no existe.`, 400);
      exige(yo, d.modulo, 'editar');
      const b = args.datos || {};
      const cols = [], vals = [];
      for (const c of d.campos) {
        if (!(c in b)) continue;
        let v = b[c];
        if (v != null && typeof v === 'object') v = JSON.stringify(v);
        cols.push(c); vals.push(v);
      }
      if (!cols.length) throw new Negado('No mandaste nada que cambiar.', 400);
      const set = cols.map((c, k) => `${c} = $${k + 2}`).join(', ');
      const f = await uno(`update ${tabla} set ${set} where id = $1 and borrado = false returning *`,
        [args.id, ...vals]);
      if (!f) throw new Negado('Ese registro ya no está.', 404);
      await anota(yo, d.modulo, 'cambio', tabla, f.id, { via: 'mcp' });
      return `Listo: se cambió "${f[d.etiqueta]}".`;
    },
  },
  {
    name: 'mandar_aviso',
    title: 'Mandar un aviso al celular',
    description: 'Manda un aviso al celular de los usuarios de la app (a todos, a un grupo o a una persona).',
    inputSchema: {
      type: 'object',
      properties: {
        titulo: { type: 'string' }, cuerpo: { type: 'string' },
        liga: { type: 'string' },
        destino: { type: 'string', description: 'todos | el nombre del grupo' },
      },
      required: ['titulo'],
    },
    modulo: 'avisos', accion: 'crear',
    async correr(yo, args) {
      const { manda } = require('./avisos');
      const a = await uno(
        `insert into avisos (titulo, cuerpo, liga, destino, estado, creado_por)
         values ($1,$2,$3,$4,'borrador',$5) returning *`,
        [args.titulo, args.cuerpo || null, args.liga || null,
         JSON.stringify(args.destino && args.destino !== 'todos'
           ? { tipo: 'grupo', valor: args.destino } : { tipo: 'todos' }),
         yo.nombre + ' (por MCP)']);
      const r = await manda(a, yo);
      return `Aviso "${a.titulo}" enviado: llegó a ${r.entregados}, falló en ${r.fallidos}.`;
    },
  },
  {
    name: 'bitacora',
    title: 'Ver la bitácora',
    description: 'Quién hizo qué y cuándo en el panel.',
    inputSchema: { type: 'object', properties: { limite: { type: 'integer' } } },
    modulo: 'bitacora', accion: 'ver',
    async correr(yo, args) {
      const limite = Math.min(Number(args.limite || 20), 100);
      const filas = await q(`select * from bitacora order by cuando desc limit ${limite}`);
      return filas.map((f) =>
        `${new Date(f.cuando).toLocaleString('es-MX')} — ${f.quien}: ${f.accion} ${f.objeto || ''}`).join('\n');
    },
  },
];

// ───────────────────────── quien entra al MCP ─────────────────────────────────
async function actorMcp(req) {
  const h = req.headers || {};
  const token = String(h.authorization || '').replace(/^Bearer\s+/i, '').trim()
    || String(h['x-mcp-token'] || '').trim();
  if (!token) return null;
  return await auth.actor({ headers: { authorization: 'Bearer ' + token } });
}

function rpc(id, resultado) { return { jsonrpc: '2.0', id, result: resultado }; }
function rpcError(id, codigo, mensaje) {
  return { jsonrpc: '2.0', id, error: { code: codigo, message: mensaje } };
}

// ───────────────────────── Streamable HTTP ────────────────────────────────────
async function streamable(req, res, url) {
  void url;
  const metodo = (req.method || 'GET').toUpperCase();

  // GET: el cliente abre el canal de eventos. No mandamos nada por iniciativa propia.
  if (metodo === 'GET') {
    res.statusCode = 200;
    res.setHeader('content-type', 'text/event-stream');
    res.setHeader('cache-control', 'no-store');
    res.setHeader('connection', 'keep-alive');
    res.write(': panel-maestro mcp listo\n\n');
    return res.end();
  }
  if (metodo === 'DELETE') { res.statusCode = 204; return res.end(); }
  if (metodo !== 'POST') return json(res, 405, { error: 'Método no permitido.' });

  const b = await cuerpo(req);
  const mensajes = Array.isArray(b) ? b : [b];
  const salidas = [];

  for (const m of mensajes) {
    const id = m.id ?? null;
    try {
      if (m.method === 'initialize') {
        salidas.push(rpc(id, {
          protocolVersion: PROTOCOLO,
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: CONFIG.mcp.nombre, version: CONFIG.mcp.version,
            title: `${CONFIG.nombre} — control` },
          instructions: `Conexión del negocio "${CONFIG.nombre}". Las herramientas respetan los permisos de quien entra.`,
        }));
        continue;
      }
      if (m.method === 'notifications/initialized' || m.method === 'ping') {
        if (id != null) salidas.push(rpc(id, {}));
        continue;
      }

      // De aqui en adelante hay que traer token valido.
      const yo = await actorMcp(req);
      if (!yo) { salidas.push(rpcError(id, -32001, 'Ese token no sirve o ya se regeneró.')); continue; }

      if (m.method === 'tools/list') {
        const lista = HERRAMIENTAS.filter((h) => {
          if (!h.modulo) return true;
          if (!moduloEncendido(h.modulo)) return false;
          try { exige(yo, h.modulo, h.accion || 'ver'); return true; } catch { return false; }
        }).map(({ name, title, description, inputSchema }) => ({ name, title, description, inputSchema }));
        salidas.push(rpc(id, { tools: lista }));
        continue;
      }

      if (m.method === 'tools/call') {
        const nombre = (m.params || {}).name;
        const args = (m.params || {}).arguments || {};
        const h = HERRAMIENTAS.find((x) => x.name === nombre);
        if (!h) { salidas.push(rpcError(id, -32602, `No existe la herramienta "${nombre}".`)); continue; }
        if (h.modulo) exige(yo, h.modulo, h.accion || 'ver');
        const texto = await h.correr(yo, args);
        salidas.push(rpc(id, { content: [{ type: 'text', text: String(texto) }], isError: false }));
        continue;
      }

      salidas.push(rpcError(id, -32601, `El método "${m.method}" no existe aquí.`));
    } catch (e) {
      if (e && e.esNegado) {
        salidas.push(rpc(id, { content: [{ type: 'text', text: e.message }], isError: true }));
      } else {
        console.error('mcp:', e);
        salidas.push(rpcError(id, -32603, 'Algo se atoró de nuestro lado.'));
      }
    }
  }

  const utiles = salidas.filter(Boolean);
  if (!utiles.length) { res.statusCode = 202; return res.end(); }
  res.statusCode = 200;
  res.setHeader('content-type', 'application/json');
  res.setHeader('mcp-protocol-version', PROTOCOLO);
  return res.end(JSON.stringify(Array.isArray(b) ? utiles : utiles[0]));
}

// ───────────────────────── /api/mcp/tokens (desde el panel) ───────────────────
async function manejar(ctx) {
  const { res, ruta, metodo, req, yo, url } = ctx;
  const partes = ruta.split('/');

  if (partes[1] === 'tokens') {
    if (metodo === 'GET') {
      exige(yo, 'conexion', 'ver');
      const filas = await q(
        `select id, nombre, prefijo, activo, creado, ultimo_uso from mcp_tokens
          where activo = true order by creado desc`);
      const base = (url.searchParams.get('base') || '').replace(/\/$/, '');
      return ok(res, {
        tokens: filas,
        liga: (base || '') + '/api/mcp',
        herramientas: HERRAMIENTAS.map((h) => ({ name: h.name, title: h.title, description: h.description })),
      });
    }
    // Regenerar: tumba el anterior y entrega uno nuevo (se muestra UNA vez).
    if (metodo === 'POST') {
      exige(yo, 'conexion', 'editar');
      const b = await cuerpo(req);
      const token = auth.nuevoToken('mcp');
      await q(`update mcp_tokens set activo = false where activo = true`);
      const t = await uno(
        `insert into mcp_tokens (nombre, token_hash, prefijo, persona_id)
         values ($1,$2,$3,$4) returning id, nombre, prefijo, creado`,
        [b.nombre || 'Token del dueño', auth.hashToken(token), token.slice(0, 12), yo.id]);
      await anota(yo, 'conexion', 'regenero-token', 'mcp', t.id, {});
      return ok(res, { token, info: t, aviso: 'Guárdalo ahora: no se vuelve a mostrar.' });
    }
    if (metodo === 'DELETE' && partes[2]) {
      exige(yo, 'conexion', 'borrar');
      await q(`update mcp_tokens set activo = false where id = $1`, [partes[2]]);
      await anota(yo, 'conexion', 'apago-token', 'mcp', partes[2], {});
      return ok(res, { listo: true });
    }
  }

  if (partes[1] === 'permisos' && metodo === 'GET') {
    exige(yo, 'conexion', 'ver');
    return ok(res, { permisos: mapaDePermisos(yo) });
  }

  return json(res, 404, { error: 'Esa dirección no existe en el panel.' });
}

module.exports = { manejar, streamable, HERRAMIENTAS, PROTOCOLO };
