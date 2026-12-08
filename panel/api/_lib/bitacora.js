const { q } = require('./db');

// Deja constancia de quien hizo que y cuando. Las acciones criticas
// (borrar, cambiar precio, cancelar, dar acceso) SIEMPRE pasan por aqui.
async function anota(actor, modulo, accion, objeto, objetoId, detalle = {}) {
  try {
    await q(
      `insert into bitacora (quien, persona_id, modulo, accion, objeto, objeto_id, detalle)
       values ($1,$2,$3,$4,$5,$6,$7)`,
      [
        (actor && actor.nombre) || 'desconocido',
        (actor && actor.id) || null,
        modulo || null, accion || null, objeto || null,
        objetoId == null ? null : String(objetoId),
        JSON.stringify(detalle || {}),
      ]);
  } catch (e) {
    // la bitacora nunca debe tumbar la operacion
    console.error('bitacora:', e.message);
  }
}

module.exports = { anota };
