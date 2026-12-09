// RideMe sobre el Panel Maestro: el negocio del chofer y la operación del dueño.
// Todo sale de las tablas de la app (rides, drivers, driver_cargos) y de las del chofer.
const crypto = require('crypto');
const { q, uno } = require('../_lib/db');
const { ok, json, cuerpo } = require('../_lib/http');
const { exige } = require('../_lib/roles');
const { anota } = require('../_lib/bitacora');
const auth = require('../_lib/auth');

const CUOTA_SEMANAL = Number(process.env.RIDEME_CUOTA_SEMANAL || 200);
const CUOTA_SERVICIO = Number(process.env.RIDEME_CUOTA_SERVICIO || 10);
const n = (v) => Number(v || 0);
const VECES_POR_SEMANA = { semanal: 1, quincenal: 0.5, mensual: 12 / 52 };

// Cuánto gana, gasta y debe un chofer en un periodo.
async function numerosDe(driverId, desde) {
  const [v] = await q(
    `select count(*) filter (where status = 'completed')::int as viajes,
            count(*) filter (where status = 'cancelled')::int as cancelados,
            coalesce(sum(coalesce(final_price, proposed_price)) filter (where status = 'completed'), 0) as cobrado,
            coalesce(sum(estimated_km) filter (where status = 'completed'), 0) as km,
            coalesce(sum(estimated_minutes) filter (where status = 'completed'), 0) as minutos
       from rides where driver_id = $1 and created_at >= $2`, [driverId, desde]);
  const [g] = await q(
    `select coalesce(sum(monto), 0) as total,
            coalesce(sum(monto) filter (where categoria = 'gasolina'), 0) as gasolina
       from chofer_gastos where conductor_id = $1 and not borrado and fecha >= $2::date`, [driverId, desde]);
  const [m] = await q(
    `select coalesce(sum(costo), 0) as total from chofer_mantenimientos
      where conductor_id = $1 and not borrado and fecha >= $2::date`, [driverId, desde]);
  const [c] = await q(
    `select coalesce(sum(monto), 0) as cargado,
            coalesce(sum(monto) filter (where estado = 'pendiente'), 0) as pendiente
       from driver_cargos where driver_id = $1 and created_at >= $2`, [driverId, desde]);
  return { v, g, m, c };
}

async function miNegocio(driverId) {
  const lunes = new Date(); lunes.setHours(0, 0, 0, 0);
  lunes.setDate(lunes.getDate() - ((lunes.getDay() + 6) % 7));
  const mes = new Date(); mes.setHours(0, 0, 0, 0); mes.setDate(1);

  const auto = await uno(
    `select * from chofer_autos where conductor_id = $1 and not borrado order by creado desc limit 1`, [driverId]);
  const pagoAutoSemana = auto && auto.tenencia !== 'propio'
    ? n(auto.pago_monto) * (VECES_POR_SEMANA[auto.pago_frecuencia] || 1) : 0;
  const seguroSemana = auto && auto.seguro_costo ? n(auto.seguro_costo) / 52 : 0;

  const semana = await numerosDe(driverId, lunes.toISOString());
  const delMes = await numerosDe(driverId, mes.toISOString());
  const debeTotal = await uno(
    `select coalesce(sum(monto),0) as d, count(*)::int as n from driver_cargos where driver_id = $1 and estado = 'pendiente'`, [driverId]);

  const arma = (x, semanas) => {
    const cobrado = n(x.v.cobrado);
    const rideme = n(x.c.cargado);
    const gastos = n(x.g.total) + n(x.m.total);
    const auto = (pagoAutoSemana + seguroSemana) * semanas;
    return {
      viajes: x.v.viajes, cancelados: x.v.cancelados, km: n(x.v.km), horas: Math.round(n(x.v.minutos) / 6) / 10,
      cobrado, rideme, gastos, gasolina: n(x.g.gasolina), mantenimiento: n(x.m.total), auto,
      neto: cobrado - rideme - gastos - auto,
      por_viaje: x.v.viajes ? (cobrado - rideme - gastos - auto) / x.v.viajes : 0,
    };
  };
  const diasMes = Math.max(1, (Date.now() - mes.getTime()) / 86400000);

  // Lo que viene: pagos, vencimientos y servicios.
  const proximos = [];
  if (auto) {
    if (auto.proximo_pago) proximos.push({ que: auto.tenencia === 'renta' ? 'Pago de la renta del auto' : 'Pago del crédito del auto', cuando: auto.proximo_pago, monto: n(auto.pago_monto) });
    if (auto.seguro_vence) proximos.push({ que: 'Vence el seguro', cuando: auto.seguro_vence, monto: n(auto.seguro_costo) || null });
    if (auto.verificacion_vence) proximos.push({ que: 'Toca verificación', cuando: auto.verificacion_vence });
    if (auto.tenencia_vence) proximos.push({ que: 'Tenencia o refrendo', cuando: auto.tenencia_vence });
  }
  const serv = await q(
    `select servicio, proxima_fecha, proximo_km from chofer_mantenimientos
      where conductor_id = $1 and not borrado and (proxima_fecha is not null or proximo_km is not null)
      order by fecha desc limit 5`, [driverId]);
  for (const s of serv) {
    proximos.push({ que: `Siguiente ${s.servicio.toLowerCase()}`, cuando: s.proxima_fecha,
      km: s.proximo_km, faltan_km: s.proximo_km && auto && auto.km_actual ? s.proximo_km - auto.km_actual : null });
  }
  const t = (x) => (x.cuando ? new Date(x.cuando).getTime() : (x.faltan_km != null && x.faltan_km < 500 ? 0 : 8e15));
  proximos.sort((a, b) => t(a) - t(b));

  return {
    semana: arma(semana, 1),
    mes: arma(delMes, diasMes / 7),
    debe: { monto: n(debeTotal.d), cargos: debeTotal.n },
    auto: auto ? {
      vehiculo: auto.vehiculo, tenencia: auto.tenencia, pago_semana: Math.round(pagoAutoSemana),
      seguro_semana: Math.round(seguroSemana), rendimiento: n(auto.rendimiento_km_l) || 14,
      gasolina: n(auto.precio_gasolina) || 24.5, km_actual: auto.km_actual,
    } : null,
    cuotas: { semanal: CUOTA_SEMANAL, servicio: CUOTA_SERVICIO },
    proximos: proximos.slice(0, 8),
  };
}

async function manejar(ctx) {
  const { res, ruta, metodo, req, yo, url } = ctx;

  // ── El negocio del chofer (su panel) ─────────────────────────────────────────
  if (ruta === 'rideme/mi-negocio' && metodo === 'GET') {
    exige(yo, 'mi_negocio', 'ver');
    const did = yo.driver_id || (yo.es_dueno ? url.searchParams.get('conductor') : null);
    if (!did) return json(res, 400, { error: 'Esto es para la cuenta de un conductor.' });
    return ok(res, await miNegocio(did));
  }

  // ── El dueño ve el negocio de un chofer (entrelazado) ────────────────────────
  if (ruta === 'rideme/negocio-de' && metodo === 'GET') {
    exige(yo, 'conductores', 'ver');
    const did = url.searchParams.get('conductor');
    if (!did) return json(res, 400, { error: 'Falta decir de qué conductor.' });
    return ok(res, await miNegocio(did));
  }

  // ── El día de la operación, en renglones (dueño) ─────────────────────────────
  if (ruta === 'rideme/hoy' && metodo === 'GET') {
    exige(yo, 'viajes', 'ver');
    const [h] = await q(
      `select count(*)::int as pedidos,
              count(*) filter (where status = 'completed')::int as terminados,
              count(*) filter (where status = 'cancelled')::int as cancelados,
              count(*) filter (where status in ('accepted','driver_en_route','arrived','in_progress'))::int as en_curso,
              count(*) filter (where status in ('searching','negotiating'))::int as buscando,
              coalesce(sum(coalesce(final_price, proposed_price)) filter (where status = 'completed'), 0) as movido,
              coalesce(avg(coalesce(final_price, proposed_price)) filter (where status = 'completed'), 0) as ticket
         from rides where created_at >= date_trunc('day', now() at time zone 'America/Merida') at time zone 'America/Merida'`);
    const [d] = await q(
      `select count(*) filter (where is_online and approval_status = 'approved'
                                and current_location_updated_at > now() - interval '30 minutes')::int as en_linea,
              count(*) filter (where approval_status = 'approved' and not borrado)::int as aprobados,
              count(*) filter (where approval_status = 'pending' and not borrado)::int as por_revisar
         from drivers`);
    const [c] = await q(
      `select coalesce(sum(monto) filter (where estado = 'pendiente'), 0) as por_cobrar,
              count(distinct driver_id) filter (where estado = 'pendiente')::int as deudores,
              coalesce(sum(monto) filter (where estado = 'pagado' and pagado_at >= date_trunc('week', now())), 0) as cobrado_semana
         from driver_cargos`);
    const [p] = await q(
      `select count(*)::int as total,
              count(*) filter (where created_at >= now() - interval '7 days')::int as nuevos
         from users where role = 'passenger' and deleted_at is null`);
    return ok(res, { viajes: h, conductores: d, cuotas: c, pasajeros: p });
  }

  // ── Soporte en vivo: devolver la conversación a la IA o cerrarla ───────────────
  if (ruta === 'rideme/soporte-modo' && metodo === 'POST') {
    exige(yo, 'soporte', 'editar');
    const b = await cuerpo(req);
    if (!['ia', 'persona', 'cerrado'].includes(b.modo)) return json(res, 400, { error: 'Modo inválido.' });
    const h = await uno(`update soporte_hilos set modo = $2, actualizado = now() where hilo = $1 returning hilo, modo`, [b.hilo, b.modo]);
    if (!h) return json(res, 404, { error: 'No encontré esa conversación.' });
    if (b.modo !== 'persona') await q(`update mensajes set leido = true where hilo = $1 and leido = false`, [b.hilo]);
    if (b.modo === 'cerrado') await q(`update alertas_panico set estado = 'atendida', actualizada = now() where hilo = $1 and estado = 'activa'`, [b.hilo]).catch(() => {});
    await anota(yo, 'soporte', 'modo-' + b.modo, 'hilo', null, { hilo: b.hilo });
    return ok(res, h);
  }
  if (ruta === 'rideme/soporte-hilos' && metodo === 'GET') {
    exige(yo, 'soporte', 'ver');
    return ok(res, { hilos: await q(`select hilo, rol, modo, motivo from soporte_hilos order by actualizado desc limit 300`) });
  }

  // ── Darle a un conductor su panel de negocio ─────────────────────────────────
  if (ruta === 'rideme/acceso-chofer' && metodo === 'POST') {
    exige(yo, 'accesos', 'crear');
    const b = await cuerpo(req);
    const d = await uno(
      `select d.id, u.email, coalesce(nullif(u.name,''), u.email) as nombre, u.phone
         from drivers d join users u on u.id = d.user_id where d.id = $1`, [b.conductor_id]);
    if (!d) return json(res, 404, { error: 'No encontré a ese conductor.' });
    if (!d.email) return json(res, 400, { error: 'Ese conductor no tiene correo en la app.' });
    const rol = await uno(`select id from roles where nombre = 'Conductor' and borrado = false`);
    // Clave temporal de 8 dígitos: se le pasa al chofer y él la cambia en Mi perfil.
    const clave = String(crypto.randomInt(10000000, 99999999));
    let p = await uno(`select * from personas where driver_id = $1 or lower(correo) = lower($2) limit 1`, [d.id, d.email]);
    if (p && p.es_dueno) return json(res, 400, { error: 'Ese correo es el del dueño.' });
    if (p) {
      p = await uno(
        `update personas set driver_id = $1, clave_hash = $2, estado = 'activa', borrado = false,
                sesiones_validas_desde = now() where id = $3 returning *`, [d.id, auth.hashClave(clave), p.id]);
    } else {
      p = await uno(
        `insert into personas (nombre, correo, telefono, clave_hash, driver_id)
         values ($1, lower($2), $3, $4, $5) returning *`, [d.nombre, d.email, d.phone, auth.hashClave(clave), d.id]);
    }
    if (rol) await q(`insert into persona_roles (persona_id, rol_id) values ($1,$2) on conflict do nothing`, [p.id, rol.id]);
    await anota(yo, 'accesos', 'acceso-chofer', 'persona', p.id, { conductor: d.id });
    return ok(res, { correo: p.correo, clave, nombre: p.nombre });
  }

  return json(res, 404, { error: 'Esa dirección no existe en el panel.' });
}

module.exports = { manejar, miNegocio };
