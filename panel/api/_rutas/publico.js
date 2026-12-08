// Lo que la APP DE USUARIOS lee sin sesion del panel: su marca y sus pantallas
// tal como el dueño las dejo en el Canvas. Aqui se ve que el Canvas edita de verdad.
const { q } = require('../_lib/db');
const { ok, json } = require('../_lib/http');
const { CONFIG } = require('../_lib/config');
const { marcaActual } = require('./canvas');

async function manejar(ctx) {
  const { res, ruta, metodo } = ctx;
  if (metodo !== 'GET') return json(res, 404, { error: 'Esa dirección no existe.' });

  const marca = await marcaActual();

  if (ruta === 'config') {
    const modulos = {};
    for (const [id, m] of Object.entries(CONFIG.modulos)) {
      modulos[id] = { on: m.on, nombre: m.nombre, grupo: m.grupo };
    }
    return ok(res, {
      app: { id: CONFIG.id, nombre: CONFIG.nombre, panel: CONFIG.nombrePanel, es_ejemplo: CONFIG.esEjemplo },
      marca,
      modulos,
      llave_push: process.env.VAPID_PUBLIC_KEY || null,
    });
  }

  // /api/app/pantallas — lo que la app publica dibuja
  const pantallas = await q(`select * from pantallas where visible = true order by orden, nombre`);
  const bloques = await q(
    `select b.* from bloques b join pantallas p on p.id = b.pantalla_id
      where b.visible = true and p.visible = true order by b.pantalla_id, b.orden`);
  const porPantalla = {};
  for (const b of bloques) {
    (porPantalla[b.pantalla_id] ||= []).push({
      id: b.id, tipo: b.tipo, orden: b.orden, contenido: b.contenido,
    });
  }
  return ok(res, {
    marca,
    secciones: marca.secciones_publicas,
    pantallas: pantallas.map((p) => ({
      id: p.id, nombre: p.nombre, ruta: p.ruta, bloques: porPantalla[p.id] || [],
    })),
  });
}

module.exports = { manejar };
