// NIVEL 1 — Papelera que de verdad restaura.
const { q, uno } = require('../_lib/db');
const { ok, json } = require('../_lib/http');
const { anota } = require('../_lib/bitacora');
const { exige } = require('../_lib/roles');
const { TABLAS } = require('../_lib/config');

const RESTAURABLES = new Set([
  ...Object.keys(TABLAS), 'personas', 'bloques', 'avisos', 'archivos',
  'aviso_plantillas', 'recompensas', 'movimientos_inventario',
]);

async function manejar(ctx) {
  const { res, ruta, metodo, yo, url } = ctx;
  const partes = ruta.split('/');

  if (metodo === 'GET' && !partes[1]) {
    exige(yo, 'papelera', 'ver');
    const soloPendientes = url.searchParams.get('todo') !== '1';
    const filas = await q(
      `select * from papelera ${soloPendientes ? 'where restaurado = false' : ''}
        order by cuando desc limit 300`);
    return ok(res, { filas });
  }

  if (metodo === 'POST' && partes[2] === 'restaurar') {
    exige(yo, 'papelera', 'editar');
    const p = await uno(`select * from papelera where id = $1 and restaurado = false`, [partes[1]]);
    if (!p) return json(res, 404, { error: 'Eso ya se restauró o ya no está en la papelera.' });
    if (!RESTAURABLES.has(p.tabla)) {
      return json(res, 400, { error: 'Eso no se puede restaurar desde aquí.' });
    }
    if (p.tabla === 'bloques') {
      const d = p.datos;
      await q(
        `insert into bloques (id, pantalla_id, tipo, orden, visible, contenido, original)
         values ($1,$2,$3,$4,true,$5,$6)
         on conflict (id) do update set contenido = $5, visible = true`,
        [d.id, d.pantalla_id, d.tipo, d.orden || 0,
         JSON.stringify(d.contenido || {}), JSON.stringify(d.original || d.contenido || {})]);
    } else {
      const r = await q(`update ${p.tabla} set borrado = false where id = $1 returning id`,
        [p.registro_id]);
      if (!r.length) return json(res, 404, { error: 'El registro original ya no existe.' });
    }
    await q(`update papelera set restaurado = true, restaurado_en = now() where id = $1`, [p.id]);
    await anota(yo, 'papelera', 'restauro', p.tabla, p.registro_id, { etiqueta: p.etiqueta });
    return ok(res, { listo: true, tabla: p.tabla, registro_id: p.registro_id });
  }

  return json(res, 404, { error: 'Esa dirección no existe en el panel.' });
}

module.exports = { manejar };
