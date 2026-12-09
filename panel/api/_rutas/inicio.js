// NIVEL 5 — Inicio: renglones accionables (NADA de tarjetas de numeros de colores),
// buscador global y reportes.
const { q } = require('../_lib/db');
const { ok, json } = require('../_lib/http');
const { exige, permisoDelModulo } = require('../_lib/roles');
const { moduloEncendido } = require('../_lib/config');

function puede(yo, modulo) {
  return moduloEncendido(modulo) && !!permisoDelModulo(yo, modulo);
}

// ───────────────────────── Que hay que hacer hoy ──────────────────────────────
async function queHacerHoy(yo) {
  const renglones = [];
  const add = (r) => { if (r.cuantos > 0) renglones.push(r); };

  // ── RideMe ──
  if (yo && yo.driver_id && puede(yo, 'mi_negocio')) {
    const [c] = await q(`select count(*)::int as n, coalesce(sum(monto),0) as m from driver_cargos
                          where driver_id = $1 and estado = 'pendiente'`, [yo.driver_id]);
    const f = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 0 });
    add({ clave: 'mi-cuenta', cuantos: c.n, urgencia: 1, modulo: 'cuotas', ruta: '/cuotas',
      texto: `Le debes ${f.format(c.m)} a RideMe` + (c.n === 1 ? ' (1 cargo)' : ` (${c.n} cargos)`), accion: 'Ver mi cuenta' });
    const [a] = await q(`select count(*)::int as n from chofer_autos where conductor_id = $1 and not borrado`, [yo.driver_id]);
    add({ clave: 'sin-auto', cuantos: a.n === 0 ? 1 : 0, urgencia: 2, modulo: 'mi_auto', ruta: '/mi_auto',
      texto: 'Registra tu auto para que tus números salgan completos', accion: 'Registrar' });
    const [v] = await q(`select count(*)::int as n from chofer_autos where conductor_id = $1 and not borrado and (
                           seguro_vence < current_date + 15 or verificacion_vence < current_date + 15 or proximo_pago < current_date + 3)`, [yo.driver_id]);
    add({ clave: 'auto-vence', cuantos: v.n, urgencia: 1, modulo: 'mi_auto', ruta: '/mi_auto',
      texto: 'Tu auto tiene un pago o un vencimiento cerca', accion: 'Revisar' });
  }
  // Pánico: lo primero que ve el dueño si alguien pidió ayuda
  if (puede(yo, 'soporte') && !(yo && yo.driver_id)) {
    const [p] = await q(`select count(*)::int as c from alertas_panico where estado = 'activa' and creada > now() - interval '12 hours'`).catch(() => [{ c: 0 }]);
    add({ clave: 'panico', cuantos: p.c, urgencia: 0, modulo: 'soporte', ruta: '/soporte',
      texto: p.c === 1 ? 'ALERTA DE PÁNICO: alguien pidió ayuda en un viaje' : `ALERTA DE PÁNICO: ${p.c} personas pidieron ayuda`,
      accion: 'Atender ya' });
  }
  if (puede(yo, 'conductores') && !(yo && yo.driver_id)) {
    const [r] = await q(`select count(*)::int as c from drivers where approval_status = 'pending' and not borrado`);
    add({ clave: 'por-revisar', cuantos: r.c, urgencia: 1, modulo: 'conductores', ruta: '/conductores?estado=por revisar',
      texto: r.c === 1 ? '1 conductor espera que revises sus papeles' : `${r.c} conductores esperan que revises sus papeles`,
      accion: 'Revisar' });
    const [l] = await q(`select count(*)::int as c from drivers where approval_status = 'approved' and not borrado
                          and license_expiry_date is not null and license_expiry_date < current_date + 30`);
    add({ clave: 'licencias', cuantos: l.c, urgencia: 2, modulo: 'conductores', ruta: '/conductores',
      texto: l.c === 1 ? '1 licencia vence este mes' : `${l.c} licencias vencen este mes`, accion: 'Ver quiénes' });
  }
  if (puede(yo, 'viajes') && !(yo && yo.driver_id)) {
    const [b] = await q(`select count(*)::int as c from rides where status in ('searching','negotiating')
                          and created_at < now() - interval '5 minutes' and created_at > now() - interval '2 hours'`);
    add({ clave: 'sin-conductor', cuantos: b.c, urgencia: 1, modulo: 'viajes', ruta: '/viajes',
      texto: b.c === 1 ? '1 pasajero lleva más de 5 minutos sin conductor' : `${b.c} pasajeros llevan más de 5 minutos sin conductor`,
      accion: 'Ver' });
  }
  if (puede(yo, 'cuotas') && !(yo && yo.driver_id)) {
    const [d] = await q(`select count(distinct driver_id)::int as c, coalesce(sum(monto),0) as m from driver_cargos
                          where estado = 'pendiente' and created_at < now() - interval '7 days'`);
    const f = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 0 });
    add({ clave: 'cuotas-atrasadas', cuantos: d.c, urgencia: 1, modulo: 'cuotas', ruta: '/cuotas?estado=pendiente',
      texto: (d.c === 1 ? '1 conductor debe' : `${d.c} conductores deben`) + ` ${f.format(d.m)} de hace más de una semana`,
      accion: 'Cobrar' });
  }

  if (puede(yo, 'pedidos')) {
    const [n] = await q(`select count(*)::int as c from pedidos where estado = 'nuevo' and borrado = false`);
    add({ clave: 'pedidos-nuevos', cuantos: n.c, urgencia: 1, modulo: 'pedidos', ruta: '/pedidos?estado=nuevo',
      texto: n.c === 1 ? 'Tienes 1 pedido nuevo sin atender' : `Tienes ${n.c} pedidos nuevos sin atender`,
      accion: 'Verlos' });
    const [l] = await q(`select count(*)::int as c from pedidos where estado = 'listo' and borrado = false`);
    add({ clave: 'pedidos-listos', cuantos: l.c, urgencia: 2, modulo: 'pedidos', ruta: '/pedidos?estado=listo',
      texto: l.c === 1 ? '1 pedido está listo y no se ha entregado' : `${l.c} pedidos están listos y no se han entregado`,
      accion: 'Entregar' });
  }

  if (puede(yo, 'citas')) {
    const [h] = await q(
      `select count(*)::int as c from citas
        where estado = 'agendada' and borrado = false
          and cuando >= date_trunc('day', now()) and cuando < date_trunc('day', now()) + interval '1 day'`);
    add({ clave: 'citas-hoy', cuantos: h.c, urgencia: 1, modulo: 'citas', ruta: '/citas',
      texto: h.c === 1 ? 'Hay 1 cita para hoy' : `Hay ${h.c} citas para hoy`, accion: 'Ver la agenda' });
  }

  if (puede(yo, 'soporte')) {
    const [m] = await q(
      `select count(distinct hilo)::int as c from mensajes
        where leido = false and por_persona = false and borrado = false`);
    add({ clave: 'mensajes', cuantos: m.c, urgencia: 1, modulo: 'soporte', ruta: '/mensajes',
      texto: m.c === 1 ? '1 persona espera respuesta' : `${m.c} personas esperan respuesta`,
      accion: 'Contestar' });
  }

  if (puede(yo, 'inventario')) {
    const [i] = await q(
      `select count(*)::int as c from catalogo
        where borrado = false and activo = true and minimo > 0 and existencia <= minimo`);
    add({ clave: 'inventario-bajo', cuantos: i.c, urgencia: 2, modulo: 'inventario', ruta: '/inventario',
      texto: i.c === 1 ? '1 producto está por acabarse' : `${i.c} productos están por acabarse`,
      accion: 'Revisar' });
  }

  if (puede(yo, 'catalogo')) {
    const [s] = await q(
      `select count(*)::int as c from catalogo where borrado = false and activo = true and (foto is null or foto = '')`);
    add({ clave: 'sin-foto', cuantos: s.c, urgencia: 3, modulo: 'catalogo', ruta: '/catalogo',
      texto: s.c === 1 ? '1 producto se ve sin foto en la app' : `${s.c} productos se ven sin foto en la app`,
      accion: 'Subir fotos' });
  }

  if (puede(yo, 'caja')) {
    const [c] = await q(`select count(*)::int as c from cortes where cerrado is null and borrado = false`);
    add({ clave: 'corte-abierto', cuantos: c.c, urgencia: 2, modulo: 'caja', ruta: '/caja',
      texto: c.c === 1 ? 'Quedó 1 corte de caja sin cerrar' : `Quedaron ${c.c} cortes de caja sin cerrar`,
      accion: 'Cerrarlo' });
  }

  if (puede(yo, 'dispositivos')) {
    const [d] = await q(
      `select count(*)::int as c from dispositivos
        where borrado = false and (ultimo_latido is null or ultimo_latido < now() - interval '15 minutes')`);
    add({ clave: 'dispositivos-sin-senal', cuantos: d.c, urgencia: 2, modulo: 'dispositivos', ruta: '/dispositivos',
      texto: d.c === 1 ? '1 dispositivo está sin señal' : `${d.c} dispositivos están sin señal`,
      accion: 'Revisar' });
  }

  if (puede(yo, 'pendientes')) {
    const [p] = await q(
      `select count(*)::int as c from pendientes where estado = 'abierto' and borrado = false
        and (vence is null or vence <= current_date + 1)`);
    add({ clave: 'pendientes', cuantos: p.c, urgencia: 2, modulo: 'pendientes', ruta: '/pendientes',
      texto: p.c === 1 ? '1 pendiente vence hoy o mañana' : `${p.c} pendientes vencen hoy o mañana`,
      accion: 'Abrir' });
  }

  if (puede(yo, 'avisos')) {
    const [a] = await q(
      `select count(*)::int as c from avisos where estado = 'programado' and borrado = false
        and programado_para <= now() + interval '24 hours'`);
    add({ clave: 'avisos-programados', cuantos: a.c, urgencia: 3, modulo: 'avisos', ruta: '/avisos',
      texto: a.c === 1 ? '1 aviso programado sale en las próximas horas' : `${a.c} avisos programados salen en las próximas horas`,
      accion: 'Revisarlos' });
  }

  renglones.sort((a, b) => a.urgencia - b.urgencia || b.cuantos - a.cuantos);
  return renglones;
}

// ───────────────────────── Contadores del menu ────────────────────────────────
async function contadores(yo) {
  const c = {};
  if (puede(yo, 'pedidos')) {
    const [r] = await q(`select count(*)::int as c from pedidos where estado = 'nuevo' and borrado = false`);
    c.pedidos = r.c;
  }
  if (puede(yo, 'citas')) {
    const [r] = await q(`select count(*)::int as c from citas where estado = 'agendada' and borrado = false and cuando >= now()`);
    c.citas = r.c;
  }
  if (puede(yo, 'soporte')) {
    const [r] = await q(`select count(distinct hilo)::int as c from mensajes where leido = false and por_persona = false and borrado = false`);
    c.soporte = r.c;
  }
  if (puede(yo, 'pendientes')) {
    const [r] = await q(`select count(*)::int as c from pendientes where estado = 'abierto' and borrado = false`);
    c.pendientes = r.c;
  }
  if (puede(yo, 'papelera')) {
    const [r] = await q(`select count(*)::int as c from papelera where restaurado = false`);
    c.papelera = r.c;
  }
  if (puede(yo, 'dispositivos')) {
    const [r] = await q(`select count(*)::int as c from dispositivos where borrado = false and (ultimo_latido is null or ultimo_latido < now() - interval '15 minutes')`);
    c.dispositivos = r.c;
  }
  if (puede(yo, 'inventario')) {
    const [r] = await q(`select count(*)::int as c from catalogo where borrado = false and activo = true and minimo > 0 and existencia <= minimo`);
    c.inventario = r.c;
  }
  return c;
}

// ───────────────────────── Buscador global (Ctrl/Cmd+K) ───────────────────────
async function buscarTodo(yo, texto) {
  const t = '%' + texto + '%';
  const res = [];
  const mete = (tipo, modulo, ruta, filas, etiqueta, nota) => {
    for (const f of filas) {
      res.push({ tipo, modulo, ruta: ruta(f), titulo: String(f[etiqueta] ?? ''), nota: nota ? nota(f) : null, id: f.id });
    }
  };
  if (puede(yo, 'clientes')) {
    mete('Cliente', 'clientes', (f) => `/clientes/${f.id}`,
      await q(`select * from clientes where borrado = false and (nombre ilike $1 or telefono ilike $1 or correo ilike $1) limit 6`, [t]),
      'nombre', (f) => f.telefono);
  }
  if (puede(yo, 'catalogo')) {
    mete('Producto', 'catalogo', (f) => `/catalogo/${f.id}`,
      await q(`select * from catalogo where borrado = false and (nombre ilike $1 or sku ilike $1 or categoria ilike $1) limit 6`, [t]),
      'nombre', (f) => f.sku ? 'Clave ' + f.sku : null);
  }
  if (puede(yo, 'pedidos')) {
    mete('Pedido', 'pedidos', (f) => `/pedidos/${f.id}`,
      await q(`select * from pedidos where borrado = false and (folio ilike $1 or cliente_nombre ilike $1) limit 6`, [t]),
      'folio', (f) => f.cliente_nombre);
  }
  if (puede(yo, 'citas')) {
    mete('Cita', 'citas', (f) => `/citas/${f.id}`,
      await q(`select * from citas where borrado = false and (cliente_nombre ilike $1 or servicio ilike $1) limit 6`, [t]),
      'cliente_nombre', (f) => f.servicio);
  }
  if (puede(yo, 'accesos')) {
    mete('Persona', 'accesos', () => `/accesos`,
      await q(`select * from personas where borrado = false and (nombre ilike $1 or correo ilike $1) limit 6`, [t]),
      'nombre', (f) => f.correo);
  }
  if (puede(yo, 'dispositivos')) {
    mete('Dispositivo', 'dispositivos', () => `/dispositivos`,
      await q(`select * from dispositivos where borrado = false and nombre ilike $1 limit 6`, [t]),
      'nombre', (f) => f.ubicacion);
  }
  return res;
}

// ───────────────────────── Reportes (N6) ──────────────────────────────────────
async function reportes(yo) {
  exige(yo, 'reportes', 'ver');
  const ventas = await q(
    `select to_char(date_trunc('day', creado), 'YYYY-MM-DD') as dia,
            count(*)::int as pedidos, coalesce(sum(total),0)::float as total
       from pedidos where borrado = false and estado <> 'cancelado'
        and creado >= now() - interval '14 days'
      group by 1 order by 1`);
  const top = await q(
    `select nombre, existencia, precio::float as precio from catalogo
      where borrado = false and activo = true order by orden, nombre limit 8`);
  const caja = await q(
    `select tipo, coalesce(sum(monto),0)::float as total from caja_movimientos
      where borrado = false and cuando >= now() - interval '30 days' group by tipo`);
  const porEstado = await q(
    `select estado, count(*)::int as c from pedidos where borrado = false group by estado order by 2 desc`);
  return { ventas, top, caja, pedidos_por_estado: porEstado };
}

async function manejar(ctx) {
  const { res, ruta, metodo, yo, url } = ctx;

  if (ruta === 'inicio' && metodo === 'GET') {
    exige(yo, 'inicio', 'ver');
    return ok(res, {
      hoy: await queHacerHoy(yo),
      contadores: await contadores(yo),
      saludo: yo.nombre,
    });
  }

  if (ruta === 'buscar' && metodo === 'GET') {
    const t = (url.searchParams.get('q') || '').trim();
    if (t.length < 2) return ok(res, { resultados: [] });
    return ok(res, { resultados: await buscarTodo(yo, t) });
  }

  if (ruta === 'reportes' && metodo === 'GET') {
    return ok(res, await reportes(yo));
  }

  return json(res, 404, { error: 'Esa dirección no existe en el panel.' });
}

module.exports = { manejar, queHacerHoy, contadores };
