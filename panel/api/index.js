// Router unico del Panel Maestro. Vercel reescribe /api/* hacia aqui.
const { json, falla } = require('./_lib/http');
const { actor } = require('./_lib/auth');
const { Negado } = require('./_lib/roles');

const acceso        = require('./_rutas/acceso');
const personas      = require('./_rutas/personas');
const datos         = require('./_rutas/datos');
const canvas        = require('./_rutas/canvas');
const papelera      = require('./_rutas/papelera');
const bitacora      = require('./_rutas/bitacora');
const archivos      = require('./_rutas/archivos');
const inicio        = require('./_rutas/inicio');
const mcp           = require('./_rutas/mcp');
const integraciones = require('./_rutas/integraciones');
const avisos        = require('./_rutas/avisos');
const dispositivos  = require('./_rutas/dispositivos');
const publico       = require('./_rutas/publico');
const rideme        = require('./_rutas/rideme');

// Rutas que NO piden sesion del panel (las usa la app de usuarios o el cron).
const ABIERTAS = [
  ['POST', /^acceso\/entrar$/],
  ['GET',  /^config$/],
  ['POST', /^push\/suscribir$/],
  ['GET',  /^push\/abierto$/],
  ['GET',  /^push\/llave$/],
  ['GET',  /^cron\/avisos$/],
  ['POST', /^dispositivos\/latido$/],
  ['POST', /^movil\/posicion$/],
  ['GET',  /^app\/pantallas$/],
  ['GET',  /^salud$/],
];

module.exports = async function handler(req, res) {
  try {
    const url = new URL(req.url, 'http://x');
    const ruta = url.pathname.replace(/^\/+api\/?/, '').replace(/\/+$/, '');
    const metodo = (req.method || 'GET').toUpperCase();

    if (metodo === 'OPTIONS') { res.statusCode = 204; return res.end(); }

    // El MCP trae su propia autenticacion por token (Nivel 2).
    if (ruta === 'mcp') return await mcp.streamable(req, res, url);

    const abierta = ABIERTAS.some(([m, re]) => m === metodo && re.test(ruta));
    const yo = await actor(req);
    if (!abierta && !yo) {
      return json(res, 401, { error: 'Hay que entrar al panel para ver esto.' });
    }
    const ctx = { req, res, url, ruta, metodo, yo };

    // ── despacho ──
    if (ruta === 'salud')  return json(res, 200, { ok: true, cuando: new Date().toISOString() });
    if (ruta === 'config' || ruta === 'app/pantallas') return await publico.manejar(ctx);
    if (ruta.startsWith('acceso'))        return await acceso.manejar(ctx);
    if (ruta.startsWith('personas') || ruta.startsWith('roles')) return await personas.manejar(ctx);
    if (ruta.startsWith('datos'))         return await datos.manejar(ctx);
    if (ruta.startsWith('canvas'))        return await canvas.manejar(ctx);
    if (ruta.startsWith('papelera'))      return await papelera.manejar(ctx);
    if (ruta.startsWith('bitacora'))      return await bitacora.manejar(ctx);
    if (ruta.startsWith('archivos'))      return await archivos.manejar(ctx);
    if (ruta.startsWith('inicio') || ruta.startsWith('buscar') || ruta.startsWith('reportes'))
      return await inicio.manejar(ctx);
    if (ruta.startsWith('mcp/'))          return await mcp.manejar(ctx);
    if (ruta.startsWith('integraciones')) return await integraciones.manejar(ctx);
    if (ruta.startsWith('avisos') || ruta.startsWith('push') || ruta.startsWith('cron/avisos'))
      return await avisos.manejar(ctx);
    if (ruta.startsWith('dispositivos') || ruta.startsWith('movil'))
      return await dispositivos.manejar(ctx);

    if (ruta.startsWith('rideme/'))       return await rideme.manejar(ctx);

    return json(res, 404, { error: 'Esa dirección no existe en el panel.' });
  } catch (e) {
    return falla(res, e);
  }
};

module.exports.Negado = Negado;
