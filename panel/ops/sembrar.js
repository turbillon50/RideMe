#!/usr/bin/env node
// Siembra el "Negocio de ejemplo". TODO va marcado como de prueba.
// Sin marcas reales, sin personas reales. Las fotos son reales y libres de derechos
// (Lorem Picsum / licencia Unsplash) y se suben al Blob del proyecto: no se cuelgan de otro sitio.
const { neon } = require('@neondatabase/serverless');

// Fotos reales y libres de derechos (Lorem Picsum, licencia Unsplash).
// Se escogieron por ID a ojo para que SÍ correspondan a lo que venden:
// nada de una foto de un oso en el pan.
const FOTOS = [
  ['cafe-de-olla',      312],   // taza de barro con bebida caliente
  ['pan-recien-hecho',  835],   // panecillos en un plato
  ['tazon-de-fruta',    493],   // tazón de yogur con fresa
  ['ensalada-de-casa',  488],   // tazón de ensalada
  ['taza-para-llevar',  431],   // taza de café servida
  ['portada-local',     365],   // mesa puesta, ambiente del local
  ['mostrador',         504],   // mostrador con mesa de madera
  ['terraza',           225],   // tetera y tazas en la mesa
];

async function subeFotos() {
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    console.log('! sin BLOB_READ_WRITE_TOKEN: las fotos se dejan vacías');
    return { urls: {}, pesos: {} };
  }
  const { put } = require('@vercel/blob');
  const urls = {};
  const pesos = {};
  for (const [nombre, id] of FOTOS) {
    const r = await fetch(`https://picsum.photos/id/${id}/1200/900`);
    if (!r.ok) { console.log('  no se pudo bajar', nombre, r.status); continue; }
    const bytes = Buffer.from(await r.arrayBuffer());
    const s = await put(`ejemplo/${nombre}.jpg`, bytes, {
      access: 'public', contentType: 'image/jpeg', addRandomSuffix: false,
      allowOverwrite: true,
    });
    urls[nombre] = s.url;
    pesos[nombre] = bytes.length;
    console.log('  foto subida:', nombre, bytes.length, 'bytes');
  }
  return { urls, pesos };
}

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) { console.error('falta DATABASE_URL'); process.exit(1); }
  const sql = neon(url);
  const q = (t, p = []) => sql.query(t, p);

  console.log('→ fotos');
  const { urls: fotos, pesos } = await subeFotos();
  for (const [nombre, u] of Object.entries(fotos)) {
    const peso = pesos[nombre] || 0;
    const yaArch = (await q(`select id from archivos where nombre = $1`, [nombre + '.jpg']))[0];
    if (yaArch) await q(`update archivos set url = $2, bytes = $3 where id = $1`, [yaArch.id, u, peso]);
    else await q(`insert into archivos (nombre, url, tipo, bytes, carpeta, subido_por)
                  values ($1,$2,'image/jpeg',$3,'ejemplo','Datos de prueba')`, [nombre + '.jpg', u, peso]);
  }
  const foto = (n) => fotos[n] || null;

  // ───────────────────────── roles de ejemplo ─────────────────────────────────
  console.log('→ roles');
  const roles = [
    ['Encargado de sucursal', 'Ve y mueve solo su sucursal. No toca precios ni accesos.', [
      { modulo: 'inicio', acciones: ['ver'], alcance: { tipo: 'todo' } },
      { modulo: 'pendientes', acciones: ['ver', 'crear', 'editar'], alcance: { tipo: 'todo' } },
      { modulo: 'pedidos', acciones: ['ver', 'crear', 'editar'], alcance: { tipo: 'sucursal', valores: [] }, limites: { monto_max: 5000 } },
      { modulo: 'citas', acciones: ['ver', 'crear', 'editar'], alcance: { tipo: 'sucursal', valores: [] } },
      { modulo: 'clientes', acciones: ['ver', 'editar'], alcance: { tipo: 'sucursal', valores: [] } },
      { modulo: 'catalogo', acciones: ['ver'], alcance: { tipo: 'todo' } },
      { modulo: 'soporte', acciones: ['ver', 'crear'], alcance: { tipo: 'todo' } },
    ]],
    ['Mostrador', 'Levanta pedidos y cobra. No ve reportes ni accesos.', [
      { modulo: 'inicio', acciones: ['ver'], alcance: { tipo: 'todo' } },
      { modulo: 'pedidos', acciones: ['ver', 'crear'], alcance: { tipo: 'todo' }, limites: { monto_max: 2000 } },
      { modulo: 'catalogo', acciones: ['ver'], alcance: { tipo: 'todo' } },
      { modulo: 'caja', acciones: ['ver', 'crear'], alcance: { tipo: 'propio' } },
    ]],
    ['Solo mirar', 'Entra y ve, no cambia nada.', [
      { modulo: 'inicio', acciones: ['ver'], alcance: { tipo: 'todo' } },
      { modulo: 'catalogo', acciones: ['ver'], alcance: { tipo: 'todo' } },
      { modulo: 'clientes', acciones: ['ver'], alcance: { tipo: 'todo' } },
      { modulo: 'reportes', acciones: ['ver'], alcance: { tipo: 'todo' } },
    ]],
  ];
  for (const [nombre, desc, permisos] of roles) {
    await q(`insert into roles (nombre, descripcion, permisos) values ($1,$2,$3)
             on conflict (nombre) do update set descripcion = $2, permisos = $3`,
      [nombre, desc, JSON.stringify(permisos)]);
  }

  // ───────────────────────── sucursales ───────────────────────────────────────
  console.log('→ sucursales');
  const sucs = [
    ['Sucursal Centro (prueba)', 'Av. Principal 100, Centro', '33 0000 0001', 20.6736, -103.344],
    ['Sucursal Norte (prueba)', 'Calle Norte 25', '33 0000 0002', 20.7203, -103.3918],
  ];
  const sucIds = [];
  for (const [nombre, dir, tel, lat, lng] of sucs) {
    const ya = (await q(`select id from sucursales where nombre = $1`, [nombre]))[0];
    if (ya) { sucIds.push(ya.id); continue; }
    const f = (await q(
      `insert into sucursales (nombre, direccion, telefono, lat, lng) values ($1,$2,$3,$4,$5) returning id`,
      [nombre, dir, tel, lat, lng]))[0];
    sucIds.push(f.id);
  }
  // los roles de sucursal apuntan a la primera
  await q(`update roles set permisos = replace(permisos::text, '"valores": []', $1)::jsonb
            where nombre = 'Encargado de sucursal'`,
    [`"valores": ["${sucIds[0]}"]`]);

  // ───────────────────────── catalogo ─────────────────────────────────────────
  console.log('→ catálogo');
  const prods = [
    ['Café de olla', 'Café de la casa con piloncillo y canela.', 48, 'Bebidas', 'CAF-01', foto('cafe-de-olla'), 40, 10],
    ['Pan recién hecho', 'Pieza del día, sale del horno cada mañana.', 26, 'Panadería', 'PAN-01', foto('pan-recien-hecho'), 8, 12],
    ['Tazón de yogur con fruta', 'Yogur natural con fruta de temporada.', 65, 'Comida', 'TAZ-FR', foto('tazon-de-fruta'), 25, 6],
    ['Ensalada de la casa', 'Verdura fresca, aderezo aparte.', 95, 'Comida', 'ENS-01', foto('ensalada-de-casa'), 14, 5],
    ['Taza para llevar', 'Taza de la casa, 350 ml.', 180, 'Tienda', 'TAZ-01', foto('taza-para-llevar'), 30, 4],
    ['Paquete desayuno', 'Café, pan y jugo chico.', 120, 'Paquetes', 'PQT-01', foto('mostrador'), 0, 0],
  ];
  for (const [i, [nombre, desc, precio, cat, sku, f, ex, min]] of prods.entries()) {
    const ya = (await q(`select id from catalogo where sku = $1`, [sku]))[0];
    if (ya) {
      await q(`update catalogo set foto = coalesce($2, foto), nombre = $3,
                                   descripcion = $4, precio = $5, categoria = $6
                where id = $1`, [ya.id, f, nombre, desc, precio, cat]);
      continue;
    }
    await q(
      `insert into catalogo (nombre, descripcion, precio, categoria, sku, foto, existencia, minimo, orden, sucursal_id)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [nombre, desc, precio, cat, sku, f, ex, min, i, sucIds[i % sucIds.length]]);
  }
  // El semillero anterior dejó "Jugo de naranja" (JUG-01) con una foto que no
  // era jugo. El producto de esa fila ahora es el tazón (TAZ-FR). Se esconde
  // el sobrante para que el ejemplo no muestre dos cosas por una.
  await q(`update catalogo set borrado = true where sku = 'JUG-01' and borrado = false`);

  // ───────────────────────── clientes (inventados) ────────────────────────────
  console.log('→ clientes');
  const clis = [
    ['Cliente de prueba Uno', '33 1111 0001', 'uno@ejemplo.mx'],
    ['Cliente de prueba Dos', '33 1111 0002', 'dos@ejemplo.mx'],
    ['Cliente de prueba Tres', '33 1111 0003', 'tres@ejemplo.mx'],
    ['Cliente de prueba Cuatro', '33 1111 0004', null],
    ['Cliente de prueba Cinco', '33 1111 0005', 'cinco@ejemplo.mx'],
  ];
  const cliIds = [];
  for (const [i, [nombre, tel, correo]] of clis.entries()) {
    const ya = (await q(`select id from clientes where nombre = $1`, [nombre]))[0];
    if (ya) { cliIds.push(ya.id); continue; }
    const f = (await q(
      `insert into clientes (nombre, telefono, correo, notas, sucursal_id)
       values ($1,$2,$3,'Dato de prueba',$4) returning id`,
      [nombre, tel, correo, sucIds[i % sucIds.length]]))[0];
    cliIds.push(f.id);
  }

  // ───────────────────────── pedidos ──────────────────────────────────────────
  console.log('→ pedidos');
  const estados = ['nuevo', 'nuevo', 'preparando', 'listo', 'entregado', 'entregado', 'listo'];
  for (const [i, est] of estados.entries()) {
    const folio = `E-${1001 + i}`;
    const ya = (await q(`select id from pedidos where folio = $1`, [folio]))[0];
    if (ya) continue;
    const items = [
      { nombre: prods[i % prods.length][0], cantidad: 1 + (i % 3), precio: prods[i % prods.length][2] },
    ];
    const total = items.reduce((s, it) => s + it.cantidad * it.precio, 0);
    await q(
      `insert into pedidos (folio, cliente_id, cliente_nombre, items, total, estado, sucursal_id, creado)
       values ($1,$2,$3,$4,$5,$6,$7, now() - ($8 || ' hours')::interval)`,
      [folio, cliIds[i % cliIds.length], clis[i % clis.length][0], JSON.stringify(items),
       total, est, sucIds[i % sucIds.length], String(i * 7)]);
  }

  // ───────────────────────── citas ────────────────────────────────────────────
  console.log('→ citas');
  for (let i = 0; i < 5; i++) {
    const nombre = clis[i % clis.length][0];
    const ya = (await q(
      `select id from citas where cliente_nombre = $1 and servicio = $2`,
      [nombre, 'Asesoría de prueba']))[0];
    if (ya) continue;
    await q(
      `insert into citas (cliente_nombre, servicio, cuando, duracion_min, responsable, sucursal_id)
       values ($1,'Asesoría de prueba', date_trunc('day', now()) + ($2 || ' hours')::interval, 45, $3, $4)`,
      [nombre, String(9 + i * 2), 'Encargado de prueba', sucIds[i % sucIds.length]]);
  }

  // ───────────────────────── caja ─────────────────────────────────────────────
  console.log('→ caja');
  const movs = [
    ['ingreso', 'Venta de mostrador (prueba)', 480, 'efectivo'],
    ['ingreso', 'Venta con tarjeta (prueba)', 1260, 'tarjeta'],
    ['egreso', 'Compra de insumos (prueba)', 340, 'efectivo'],
    ['ingreso', 'Pedido para llevar (prueba)', 215, 'transferencia'],
  ];
  for (const [tipo, concepto, monto, metodo] of movs) {
    const ya = (await q(`select id from caja_movimientos where concepto = $1`, [concepto]))[0];
    if (ya) continue;
    await q(`insert into caja_movimientos (tipo, concepto, monto, metodo, sucursal_id, quien)
             values ($1,$2,$3,$4,$5,'Mostrador de prueba')`,
      [tipo, concepto, monto, metodo, sucIds[0]]);
  }
  if (!(await q(`select id from cortes limit 1`)).length) {
    await q(`insert into cortes (sucursal_id, inicial, esperado, quien) values ($1, 500, 1615, 'Mostrador de prueba')`,
      [sucIds[0]]);
  }

  // ───────────────────────── promociones y recompensas ────────────────────────
  console.log('→ promociones');
  for (const [nombre, tipo, valor] of [
    ['10% en bebidas (prueba)', 'descuento', 10],
    ['2x1 en pan los martes (prueba)', '2x1', 0],
  ]) {
    if (!(await q(`select id from promociones where nombre = $1`, [nombre])).length) {
      await q(`insert into promociones (nombre, tipo, valor, desde, hasta)
               values ($1,$2,$3, current_date, current_date + 30)`, [nombre, tipo, valor]);
    }
  }
  for (const [nombre, puntos, desc] of [
    ['Café gratis', 100, 'Junta 100 puntos y llévate un café.'],
    ['Pan gratis', 60, 'Junta 60 puntos por una pieza de pan.'],
  ]) {
    if (!(await q(`select id from recompensas where nombre = $1`, [nombre])).length) {
      await q(`insert into recompensas (nombre, puntos, descripcion) values ($1,$2,$3)`,
        [nombre, puntos, desc]);
    }
  }

  // ───────────────────────── mensajes ─────────────────────────────────────────
  console.log('→ mensajes');
  const hilos = [
    ['hilo-1', 'Cliente de prueba Uno', '¿A qué hora abren el domingo?', false],
    ['hilo-2', 'Cliente de prueba Dos', 'Me faltó el jugo en mi pedido.', false],
    ['hilo-3', 'Cliente de prueba Tres', 'Gracias, todo llegó bien.', false],
  ];
  for (const [hilo, cliente, texto, porPersona] of hilos) {
    const ya = (await q(`select id from mensajes where hilo = $1`, [hilo]))[0];
    if (ya) continue;
    await q(`insert into mensajes (hilo, cliente_nombre, texto, por_persona, leido)
             values ($1,$2,$3,$4,false)`, [hilo, cliente, texto, porPersona]);
  }

  // ───────────────────────── pendientes ───────────────────────────────────────
  console.log('→ pendientes');
  for (const [titulo, detalle, modulo, ruta, prio, vence] of [
    ['Subir la foto del paquete desayuno', 'Se ve sin foto en la app.', 'catalogo', '/catalogo', 1, 0],
    ['Cerrar el corte de ayer', 'Quedó abierto en Centro.', 'caja', '/caja', 1, 0],
    ['Contestar a quien preguntó por el domingo', null, 'soporte', '/mensajes', 2, 1],
    ['Revisar el pan: va a faltar', 'Existencia por debajo del mínimo.', 'inventario', '/inventario', 2, 2],
  ]) {
    const ya = (await q(`select id from pendientes where titulo = $1`, [titulo]))[0];
    if (ya) continue;
    await q(`insert into pendientes (titulo, detalle, modulo, ruta, prioridad, vence)
             values ($1,$2,$3,$4,$5, current_date + $6::int)`, [titulo, detalle, modulo, ruta, prio, vence]);
  }

  // ───────────────────────── mapas ────────────────────────────────────────────
  console.log('→ mapa, zonas y rutas');
  for (const [nombre, tipo, lat, lng, dir] of [
    ['Sucursal Centro (prueba)', 'negocio', 20.6736, -103.344, 'Av. Principal 100'],
    ['Sucursal Norte (prueba)', 'negocio', 20.7203, -103.3918, 'Calle Norte 25'],
    ['Punto de entrega (prueba)', 'punto', 20.69, -103.36, 'Parque de prueba'],
  ]) {
    if (!(await q(`select id from ubicaciones where nombre = $1`, [nombre])).length) {
      await q(`insert into ubicaciones (nombre, tipo, lat, lng, direccion) values ($1,$2,$3,$4,$5)`,
        [nombre, tipo, lat, lng, dir]);
    }
  }
  if (!(await q(`select id from zonas limit 1`)).length) {
    const z = (await q(
      `insert into zonas (nombre, poligono, regla, precio, color)
       values ('Zona cerca (prueba)', $1, 'Entrega sin costo', 0, '#2BD9A8') returning id`,
      [JSON.stringify([[20.70, -103.38], [20.70, -103.32], [20.65, -103.32], [20.65, -103.38]])]))[0];
    await q(
      `insert into zonas (nombre, poligono, regla, precio, color)
       values ('Zona lejos (prueba)', $1, 'Entrega con costo', 45, '#4A8CFF')`,
      [JSON.stringify([[20.75, -103.42], [20.75, -103.30], [20.70, -103.30], [20.70, -103.42]])]);
    await q(`insert into geocercas (nombre, zona_id, aviso_al) values ('Avísame al entrar a Zona cerca', $1, 'entrar')`, [z.id]);
  }
  if (!(await q(`select id from rutas limit 1`)).length) {
    await q(
      `insert into rutas (nombre, puntos, responsable, estado)
       values ('Reparto mañana (prueba)', $1, 'Reparto de prueba', 'en curso')`,
      [JSON.stringify([[20.6736, -103.344], [20.69, -103.36], [20.7203, -103.3918]])]);
  }
  // posiciones para "Dónde andan"
  for (const [movil, lat, lng] of [
    ['Reparto 1 (prueba)', 20.6800, -103.3500],
    ['Reparto 2 (prueba)', 20.7100, -103.3800],
  ]) {
    await q(`insert into posiciones (movil, lat, lng) values ($1,$2,$3)`, [movil, lat, lng]);
  }

  // ───────────────────────── dispositivos ─────────────────────────────────────
  console.log('→ dispositivos');
  const { createHmac, randomBytes } = require('crypto');
  const hash = (t) => createHmac('sha256', process.env.SESSION_SECRET || 'sin-secreto').update(t).digest('base64url');
  const disp = [
    ['Impresora del mostrador (prueba)', 'impresora', 'Sucursal Centro', 'Mostrador', null, true],
    ['Lector de código (prueba)', 'lector', 'Sucursal Centro', 'Mostrador', null, true],
    ['Báscula de mostrador (prueba)', 'bascula', 'Sucursal Centro', 'Cocina', null, false],
    ['Terminal de pago (prueba)', 'terminal', 'Sucursal Norte', 'Encargado', null, false],
    ['Cámara de entrada (prueba)', 'camara', 'Sucursal Centro', 'Encargado',
      'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8', true],
  ];
  for (const [nombre, tipo, ubic, resp, hls, conectado] of disp) {
    const ya = (await q(`select id from dispositivos where nombre = $1`, [nombre]))[0];
    if (ya) continue;
    const tok = 'dis_' + randomBytes(24).toString('base64url');
    await q(
      `insert into dispositivos (nombre, tipo, ubicacion, responsable, token_hash, prefijo, enlace_hls, ultimo_latido, estado)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [nombre, tipo, ubic, resp, hash(tok), tok.slice(0, 12), hls,
       conectado ? new Date() : null, conectado ? 'conectado' : 'sin señal']);
  }

  // ───────────────────────── Canvas: pantallas y bloques ──────────────────────
  console.log('→ Canvas (pantallas de la app)');
  const pantallas = [
    ['portada', 'Portada', '/', 'pagina', 0],
    ['catalogo', 'Lo que vendemos', '/catalogo', 'catalogo', 1],
    ['promociones', 'Promociones', '/promociones', 'promociones', 2],
    ['citas', 'Agendar', '/agendar', 'citas', 3],
    ['contacto', 'Contacto', '/contacto', 'sucursales', 4],
  ];
  for (const [id, nombre, ruta, mod, orden] of pantallas) {
    await q(`insert into pantallas (id, nombre, ruta, modulo_control, orden)
             values ($1,$2,$3,$4,$5) on conflict (id) do update
               set nombre = $2, ruta = $3, modulo_control = $4, orden = $5`,
      [id, nombre, ruta, mod, orden]);
  }
  const bloques = [
    ['portada', 'imagen', 0, { url: foto('portada-local'), alto: 'hero', texto_alt: 'El local por dentro' }],
    ['portada', 'texto', 1, { titulo: 'Todo tu negocio, en una sola app', cuerpo: 'Pide, agenda y sigue tus pedidos sin llamar a nadie.' }],
    ['portada', 'boton', 2, { texto: 'Ver lo que vendemos', destino: '/catalogo' }],
    ['portada', 'carrusel', 3, { fotos: [foto('mostrador'), foto('terraza'), foto('pan-recien-hecho')].filter(Boolean) }],
    ['portada', 'video', 4, { url: '', nota: 'Sin video todavía' }],
    ['catalogo', 'texto', 0, { titulo: 'Lo que vendemos', cuerpo: 'Precios al día, directo del panel.' }],
    ['catalogo', 'seccion', 1, { fuente: 'catalogo', mostrar: 'rejilla' }],
    ['promociones', 'texto', 0, { titulo: 'Promociones de la semana', cuerpo: 'Las cambia el dueño desde su panel.' }],
    ['promociones', 'seccion', 1, { fuente: 'promociones', mostrar: 'lista' }],
    ['citas', 'texto', 0, { titulo: 'Agenda tu cita', cuerpo: 'Escoge día y hora.' }],
    ['citas', 'seccion', 1, { fuente: 'citas', mostrar: 'calendario' }],
    ['contacto', 'texto', 0, { titulo: 'Dónde estamos', cuerpo: 'Dos sucursales, abiertas toda la semana.' }],
    ['contacto', 'seccion', 1, { fuente: 'sucursales', mostrar: 'mapa' }],
  ];
  for (const [pantalla, tipo, orden, contenido] of bloques) {
    const ya = (await q(
      `select id from bloques where pantalla_id = $1 and tipo = $2 and orden = $3`,
      [pantalla, tipo, orden]))[0];
    if (ya) continue;
    const c = JSON.stringify(contenido);
    await q(`insert into bloques (pantalla_id, tipo, orden, contenido, original)
             values ($1,$2,$3,$4,$4)`, [pantalla, tipo, orden, c]);
  }

  // ───────────────────────── plantillas de avisos ─────────────────────────────
  console.log('→ plantillas de avisos');
  for (const [nombre, titulo, cuerpo, liga] of [
    ['Pedido listo', 'Tu pedido ya está listo', 'Pásale por él cuando quieras.', '/pedidos'],
    ['Promoción del día', 'Hoy hay promoción', 'Entra y checa lo que trae descuento.', '/promociones'],
    ['Recordatorio de cita', 'Tu cita es mañana', 'Te esperamos a la hora que agendaste.', '/agendar'],
  ]) {
    if (!(await q(`select id from aviso_plantillas where nombre = $1`, [nombre])).length) {
      await q(`insert into aviso_plantillas (nombre, titulo, cuerpo, liga) values ($1,$2,$3,$4)`,
        [nombre, titulo, cuerpo, liga]);
    }
  }

  // ───────────────────────── integraciones (filas vacías) ─────────────────────
  for (const [app, nombre] of [
    ['googledrive', 'Google Drive'], ['gmail', 'Gmail'],
    ['googlecalendar', 'Google Calendar'], ['notion', 'Notion'],
  ]) {
    await q(`insert into integraciones (app, nombre) values ($1,$2) on conflict (app) do nothing`,
      [app, nombre]);
  }

  // ───────────────────────── marca ────────────────────────────────────────────
  if (!(await q(`select clave from ajustes where clave = 'marca'`)).length) {
    await q(`insert into ajustes (clave, valor) values ('marca', '{}'::jsonb)`);
  }

  // ───────────────────────── el dueño (SIN clave: la pone Luis) ───────────────
  console.log('→ dueño');
  if (!(await q(`select id from personas where es_dueno = true`)).length) {
    await q(`insert into personas (nombre, correo, es_dueno) values ($1,$2,true)`,
      ['Dueño del negocio', 'dueno@negocio-ejemplo.mx']);
  }

  const [c] = await q(`select
      (select count(*) from catalogo)::int as productos,
      (select count(*) from clientes)::int as clientes,
      (select count(*) from pedidos)::int as pedidos,
      (select count(*) from bloques)::int as bloques,
      (select count(*) from dispositivos)::int as dispositivos,
      (select count(*) from roles)::int as roles`);
  console.log('sembrado:', c);
}

main().catch((e) => { console.error(e.stack || e.message); process.exit(1); });
