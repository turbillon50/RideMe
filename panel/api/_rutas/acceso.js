// NIVEL 1 — Acceso con clave propia de la app. Sin Clerk.
const { q, uno } = require('../_lib/db');
const { ok, json, cuerpo } = require('../_lib/http');
const { anota } = require('../_lib/bitacora');
const { mapaDePermisos } = require('../_lib/roles');
const auth = require('../_lib/auth');

async function manejar(ctx) {
  const { res, ruta, metodo, req, yo } = ctx;

  // ── Entrar ──────────────────────────────────────────────────────────────────
  if (ruta === 'acceso/entrar' && metodo === 'POST') {
    const b = await cuerpo(req);
    const clave = String(b.clave || '');
    const correo = b.correo ? String(b.correo).trim().toLowerCase() : null;
    if (!clave) return json(res, 400, { error: 'Falta la clave.' });

    let persona;
    if (correo) {
      persona = await uno(
        `select * from personas where lower(correo) = $1 and borrado = false`, [correo]);
    } else {
      persona = await auth.aseguraDueno();
    }
    if (!persona) return json(res, 401, { error: 'Esa clave no es.' });
    if (persona.estado !== 'activa') {
      return json(res, 403, { error: 'Tu acceso está suspendido. Habla con el dueño del negocio.' });
    }

    // La primera clave la escoge Luis y llega por PANEL_CLAVE_INICIAL.
    // Si el dueño aun no tiene clave guardada, la primera entrada la siembra.
    if (!persona.clave_hash && persona.es_dueno) {
      const inicial = process.env.PANEL_CLAVE_INICIAL;
      if (!inicial) {
        return json(res, 503, {
          error: 'El panel todavía no tiene su clave puesta. Pídesela a quien te entregó la liga.',
        });
      }
      if (clave !== inicial) return json(res, 401, { error: 'Esa clave no es.' });
      const h = auth.hashClave(inicial);
      await q(`update personas set clave_hash = $1 where id = $2`, [h, persona.id]);
      persona.clave_hash = h;
    }

    if (!auth.verificaClave(clave, persona.clave_hash)) {
      await anota({ nombre: persona.nombre, id: persona.id }, 'accesos', 'intento-fallido',
        'persona', persona.id, {});
      return json(res, 401, { error: 'Esa clave no es.' });
    }

    const { token, expira } = await auth.creaSesion(
      persona.id, String(req.headers['user-agent'] || ''));
    await anota({ nombre: persona.nombre, id: persona.id }, 'accesos', 'entro',
      'persona', persona.id, {});

    const permisos = persona.es_dueno
      ? mapaDePermisos({ es_dueno: true, driver_id: persona.driver_id })
      : mapaDePermisos({ es_dueno: false, driver_id: persona.driver_id, permisos: await auth.permisosDe(persona.id) });

    return ok(res, {
      token, expira,
      yo: { id: persona.id, nombre: persona.nombre, correo: persona.correo, es_dueno: persona.es_dueno, conductor: !!persona.driver_id },
      permisos,
    });
  }

  // ── Quien soy ───────────────────────────────────────────────────────────────
  if (ruta === 'acceso/yo' && metodo === 'GET') {
    return ok(res, {
      yo: { id: yo.id, nombre: yo.nombre, es_dueno: yo.es_dueno, via: yo.via, conductor: !!yo.driver_id },
      permisos: mapaDePermisos(yo),
    });
  }

  // ── Salir de este dispositivo ───────────────────────────────────────────────
  if (ruta === 'acceso/salir' && metodo === 'POST') {
    if (yo.sesion_id) await q(`delete from sesiones where id = $1`, [yo.sesion_id]);
    await anota(yo, 'accesos', 'salio', 'persona', yo.id, {});
    return ok(res, { listo: true });
  }

  // ── Cerrar sesión en todos los dispositivos ─────────────────────────────────
  if (ruta === 'acceso/salir-todos' && metodo === 'POST') {
    if (!yo.id) return json(res, 400, { error: 'Ese acceso no tiene sesiones que cerrar.' });
    await q(`update personas set sesiones_validas_desde = now() where id = $1`, [yo.id]);
    const n = await q(`delete from sesiones where persona_id = $1 returning id`, [yo.id]);
    await anota(yo, 'accesos', 'cerro-todo', 'persona', yo.id, { sesiones: n.length });
    return ok(res, { listo: true, sesiones_cerradas: n.length });
  }

  // ── Cambiar mi clave (lo hace el dueño solo, sin hablarnos) ─────────────────
  if (ruta === 'acceso/cambiar-clave' && metodo === 'POST') {
    const b = await cuerpo(req);
    const actual = String(b.actual || '');
    const nueva = String(b.nueva || '');
    if (!yo.id) return json(res, 400, { error: 'Ese acceso no usa clave.' });
    if (nueva.length < 8) {
      return json(res, 400, { error: 'La clave nueva necesita al menos 8 caracteres.' });
    }
    if (nueva === actual) {
      return json(res, 400, { error: 'La clave nueva tiene que ser distinta de la de ahora.' });
    }
    const p = await uno(`select * from personas where id = $1`, [yo.id]);
    if (!auth.verificaClave(actual, p.clave_hash)) {
      return json(res, 403, { error: 'La clave de ahora no coincide.' });
    }
    await q(`update personas set clave_hash = $1, sesiones_validas_desde = now() where id = $2`,
      [auth.hashClave(nueva), yo.id]);
    // al cambiar la clave se cierran las demas sesiones, menos la de aqui
    await q(`delete from sesiones where persona_id = $1 and id <> $2`, [yo.id, yo.sesion_id || null]);
    await anota(yo, 'accesos', 'cambio-clave', 'persona', yo.id, {});
    return ok(res, { listo: true });
  }

  // ── Mis sesiones abiertas ───────────────────────────────────────────────────
  if (ruta === 'acceso/sesiones' && metodo === 'GET') {
    const filas = await q(
      `select id, dispositivo, creada, expira from sesiones
        where persona_id = $1 order by creada desc limit 50`, [yo.id]);
    return ok(res, { sesiones: filas.map((s) => ({ ...s, esta: s.id === yo.sesion_id })) });
  }

  return json(res, 404, { error: 'Esa dirección no existe en el panel.' });
}

module.exports = { manejar };
