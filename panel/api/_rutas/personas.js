// NIVEL 1 — Accesos: el dueño da de alta colaboradores, crea roles por atributos,
// asigna, suspende y revoca.
const { q, uno } = require('../_lib/db');
const { ok, json, cuerpo } = require('../_lib/http');
const { anota } = require('../_lib/bitacora');
const { exige, ACCIONES, Negado } = require('../_lib/roles');
const { CONFIG } = require('../_lib/config');
const auth = require('../_lib/auth');

function validaPermisos(permisos) {
  if (!Array.isArray(permisos)) throw new Negado('Los permisos del rol no vienen en lista.', 400);
  for (const p of permisos) {
    if (!p.modulo || (p.modulo !== '*' && !CONFIG.modulos[p.modulo])) {
      throw new Negado(`La sección "${p.modulo}" no existe en este panel.`, 400);
    }
    for (const a of (p.acciones || [])) {
      if (!ACCIONES.includes(a)) throw new Negado(`La acción "${a}" no existe.`, 400);
    }
    const tipo = (p.alcance || {}).tipo || 'todo';
    if (!['todo', 'sucursal', 'propio'].includes(tipo)) {
      throw new Negado('El alcance de datos tiene que ser todo, por sucursal o solo lo suyo.', 400);
    }
  }
  return permisos;
}

async function manejar(ctx) {
  const { res, ruta, metodo, req, yo } = ctx;
  const partes = ruta.split('/');

  // ───────────────────────────── roles ──────────────────────────────────────
  if (partes[0] === 'roles') {
    if (metodo === 'GET' && !partes[1]) {
      exige(yo, 'accesos', 'ver');
      const roles = await q(
        `select r.*, (select count(*) from persona_roles pr where pr.rol_id = r.id)::int as personas
           from roles r where r.borrado = false order by r.nombre`);
      return ok(res, { roles, acciones: ACCIONES, modulos: CONFIG.modulos });
    }
    if (metodo === 'POST' && !partes[1]) {
      exige(yo, 'accesos', 'crear');
      const b = await cuerpo(req);
      if (!b.nombre) return json(res, 400, { error: 'El rol necesita un nombre.' });
      validaPermisos(b.permisos || []);
      const existe = await uno(`select id from roles where nombre = $1 and borrado = false`, [b.nombre]);
      if (existe) return json(res, 400, { error: `Ya hay un rol que se llama "${b.nombre}".` });
      const r = await uno(
        `insert into roles (nombre, descripcion, permisos) values ($1,$2,$3) returning *`,
        [b.nombre, b.descripcion || null, JSON.stringify(b.permisos || [])]);
      await anota(yo, 'accesos', 'creo-rol', 'rol', r.id, { nombre: r.nombre });
      return ok(res, { rol: r });
    }
    if (metodo === 'PATCH' && partes[1]) {
      exige(yo, 'accesos', 'editar');
      const b = await cuerpo(req);
      if (b.permisos) validaPermisos(b.permisos);
      const r = await uno(
        `update roles set nombre = coalesce($2, nombre),
                          descripcion = coalesce($3, descripcion),
                          permisos = coalesce($4, permisos)
          where id = $1 and borrado = false returning *`,
        [partes[1], b.nombre || null, b.descripcion ?? null,
         b.permisos ? JSON.stringify(b.permisos) : null]);
      if (!r) return json(res, 404, { error: 'Ese rol ya no está.' });
      await anota(yo, 'accesos', 'cambio-rol', 'rol', r.id, { nombre: r.nombre });
      return ok(res, { rol: r });
    }
    if (metodo === 'DELETE' && partes[1]) {
      exige(yo, 'accesos', 'borrar');
      const r = await uno(`update roles set borrado = true where id = $1 returning *`, [partes[1]]);
      if (!r) return json(res, 404, { error: 'Ese rol ya no está.' });
      await q(`delete from persona_roles where rol_id = $1`, [partes[1]]);
      await anota(yo, 'accesos', 'borro-rol', 'rol', r.id, { nombre: r.nombre });
      return ok(res, { listo: true });
    }
  }

  // ─────────────────────────── personas ─────────────────────────────────────
  if (partes[0] === 'personas') {
    if (metodo === 'GET' && !partes[1]) {
      exige(yo, 'accesos', 'ver');
      const personas = await q(
        `select p.id, p.nombre, p.correo, p.telefono, p.es_dueno, p.estado, p.creado,
                (p.clave_hash is not null) as tiene_clave,
                coalesce(array_agg(r.nombre) filter (where r.id is not null), '{}') as roles,
                coalesce(array_agg(r.id::text) filter (where r.id is not null), '{}') as rol_ids
           from personas p
           left join persona_roles pr on pr.persona_id = p.id
           left join roles r on r.id = pr.rol_id and r.borrado = false
          where p.borrado = false
          group by p.id order by p.es_dueno desc, p.nombre`);
      return ok(res, { personas });
    }
    if (metodo === 'POST' && !partes[1]) {
      exige(yo, 'accesos', 'crear');
      const b = await cuerpo(req);
      if (!b.nombre) return json(res, 400, { error: 'Falta el nombre de la persona.' });
      if (!b.correo) return json(res, 400, { error: 'Falta el correo con el que va a entrar.' });
      const correo = String(b.correo).trim().toLowerCase();
      const ya = await uno(`select id from personas where lower(correo) = $1 and borrado = false`, [correo]);
      if (ya) return json(res, 400, { error: 'Ya hay alguien con ese correo.' });
      const claveTemporal = b.clave || auth.nuevoToken('tmp').slice(4, 16);
      const p = await uno(
        `insert into personas (nombre, correo, telefono, clave_hash) values ($1,$2,$3,$4) returning *`,
        [b.nombre, correo, b.telefono || null, auth.hashClave(claveTemporal)]);
      for (const rid of (b.rol_ids || [])) {
        await q(`insert into persona_roles (persona_id, rol_id) values ($1,$2)
                 on conflict do nothing`, [p.id, rid]);
      }
      await anota(yo, 'accesos', 'dio-acceso', 'persona', p.id, { nombre: p.nombre, correo });
      // la clave temporal se devuelve UNA vez para que el dueño la pase; no se guarda en claro
      return ok(res, { persona: { id: p.id, nombre: p.nombre, correo: p.correo }, clave_temporal: claveTemporal });
    }
    if (metodo === 'PATCH' && partes[1]) {
      exige(yo, 'accesos', 'editar');
      const b = await cuerpo(req);
      const antes = await uno(`select * from personas where id = $1 and borrado = false`, [partes[1]]);
      if (!antes) return json(res, 404, { error: 'Esa persona ya no está.' });
      if (antes.es_dueno && b.estado === 'suspendida') {
        return json(res, 400, { error: 'Al dueño del negocio no se le puede suspender el acceso.' });
      }
      const p = await uno(
        `update personas set nombre = coalesce($2,nombre), telefono = coalesce($3,telefono),
                             estado = coalesce($4,estado)
          where id = $1 returning *`,
        [partes[1], b.nombre || null, b.telefono ?? null, b.estado || null]);
      if (Array.isArray(b.rol_ids)) {
        await q(`delete from persona_roles where persona_id = $1`, [p.id]);
        for (const rid of b.rol_ids) {
          await q(`insert into persona_roles (persona_id, rol_id) values ($1,$2) on conflict do nothing`,
            [p.id, rid]);
        }
      }
      if (b.estado === 'suspendida') await q(`delete from sesiones where persona_id = $1`, [p.id]);
      await anota(yo, 'accesos', b.estado === 'suspendida' ? 'suspendio' : 'cambio-acceso',
        'persona', p.id, { nombre: p.nombre, roles: b.rol_ids });
      return ok(res, { persona: { id: p.id, nombre: p.nombre, estado: p.estado } });
    }
    if (metodo === 'DELETE' && partes[1]) {
      exige(yo, 'accesos', 'borrar');
      const p = await uno(`select * from personas where id = $1`, [partes[1]]);
      if (!p) return json(res, 404, { error: 'Esa persona ya no está.' });
      if (p.es_dueno) return json(res, 400, { error: 'Al dueño del negocio no se le quita el acceso.' });
      await q(`update personas set borrado = true where id = $1`, [p.id]);
      await q(`delete from sesiones where persona_id = $1`, [p.id]);
      await q(`insert into papelera (tabla, registro_id, etiqueta, datos, borrado_por)
               values ('personas',$1,$2,$3,$4)`,
        [p.id, p.nombre, JSON.stringify(p), yo.nombre]);
      await anota(yo, 'accesos', 'revoco', 'persona', p.id, { nombre: p.nombre });
      return ok(res, { listo: true });
    }
  }

  return json(res, 404, { error: 'Esa dirección no existe en el panel.' });
}

module.exports = { manejar };
