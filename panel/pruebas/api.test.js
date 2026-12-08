#!/usr/bin/env node
// Pruebas de la API del Panel Maestro. Corren contra el servidor local
// apuntado a la base de PRUEBAS. Cada una mide, no supone.
//
//   PUERTO=4321 DATABASE_URL=<rama pruebas> node pruebas/api.test.js

const BASE = process.env.BASE || `http://127.0.0.1:${process.env.PUERTO || 4321}`;

let pasaron = 0;
let fallaron = 0;
const fallas = [];

function ok(nombre, condicion, detalle = '') {
  if (condicion) {
    pasaron++;
    console.log(`  ✓ ${nombre}`);
  } else {
    fallaron++;
    fallas.push(`${nombre}${detalle ? ' — ' + detalle : ''}`);
    console.log(`  ✗ ${nombre}${detalle ? ' — ' + detalle : ''}`);
  }
}

function grupo(titulo) {
  console.log(`\n${titulo}`);
}

async function pide(ruta, { metodo = 'GET', cuerpo, token, crudo, tipo } = {}) {
  const cab = {};
  if (token) cab.authorization = `Bearer ${token}`;
  if (cuerpo && !crudo) cab['content-type'] = 'application/json';
  if (tipo) {
    cab['content-type'] = tipo;
    cab['x-tipo-archivo'] = tipo;
  }
  const r = await fetch(BASE + ruta, {
    method: metodo,
    headers: cab,
    body: crudo ? crudo : cuerpo ? JSON.stringify(cuerpo) : undefined,
  });
  const texto = await r.text();
  let datos = null;
  try {
    datos = texto ? JSON.parse(texto) : null;
  } catch {
    datos = { crudo: texto.slice(0, 300) };
  }
  return { codigo: r.status, datos, texto };
}

(async () => {
  console.log(`Panel Maestro · pruebas de API contra ${BASE}`);

  // ───────────────────── salud ─────────────────────────────────────────────
  grupo('Está vivo');
  {
    const r = await pide('/api/salud');
    ok('contesta /api/salud', r.codigo === 200 && r.datos.ok === true, `codigo ${r.codigo}`);
  }

  // ───────────────────── N1 · acceso ───────────────────────────────────────
  grupo('NIVEL 1 · Acceso con clave propia');
  const CLAVE = process.env.PANEL_CLAVE_INICIAL;
  if (!CLAVE) {
    console.error('falta PANEL_CLAVE_INICIAL en el entorno de prueba');
    process.exit(1);
  }

  {
    const r = await pide('/api/acceso/entrar', { metodo: 'POST', cuerpo: { clave: 'no-es-esta' } });
    ok('rechaza una clave que no es', r.codigo === 401, `codigo ${r.codigo}`);
    ok('el error no habla en técnico',
      typeof r.datos?.error === 'string' && !/\b(token|null|endpoint|SQL|500)\b/i.test(r.datos.error),
      r.datos?.error);
  }

  let tokenDueno = null;
  {
    const r = await pide('/api/acceso/entrar', { metodo: 'POST', cuerpo: { clave: CLAVE } });
    ok('entra el dueño con su clave', r.codigo === 200 && !!r.datos?.token, `codigo ${r.codigo}`);
    tokenDueno = r.datos?.token;
    ok('el dueño llega como dueño', r.datos?.yo?.es_dueno === true);
    ok('trae sus permisos', !!r.datos?.permisos && Object.keys(r.datos.permisos).length > 10);
  }

  {
    const r = await pide('/api/inicio');
    ok('sin sesión no se ve nada (401)', r.codigo === 401, `codigo ${r.codigo}`);
  }

  {
    const r = await pide('/api/acceso/yo', { token: tokenDueno });
    ok('la sesión sirve', r.codigo === 200 && r.datos?.yo?.es_dueno === true);
  }

  // acceso de soporte de la casa
  grupo('NIVEL 1 · Acceso de soporte de la casa');
  {
    const casa = process.env.CASA_PANEL_TOKEN;
    const r = await pide('/api/acceso/yo', { token: casa });
    ok('la casa entra con CASA_PANEL_TOKEN', r.codigo === 200 && r.datos?.yo?.via === 'casa',
      `codigo ${r.codigo}`);
    const mal = await pide('/api/acceso/yo', { token: 'casa_inventado_que_no_sirve_xxxxx' });
    ok('un token inventado no entra', mal.codigo === 401, `codigo ${mal.codigo}`);
  }

  // ───────────────────── N1 · inicio y buscador ────────────────────────────
  grupo('NIVEL 5 · Inicio accionable y buscador');
  {
    const r = await pide('/api/inicio', { token: tokenDueno });
    ok('el inicio dice qué hacer hoy', r.codigo === 200 && Array.isArray(r.datos?.hoy));
    ok('cada renglón lleva a un módulo',
      (r.datos?.hoy || []).every((x) => x.modulo && x.texto && x.accion));
    ok('trae contadores del menú', !!r.datos?.contadores);
  }
  {
    const r = await pide('/api/buscar?q=Caf', { token: tokenDueno });
    ok('el buscador global encuentra', r.codigo === 200 && (r.datos?.resultados || []).length > 0,
      `${(r.datos?.resultados || []).length} resultados`);
  }

  // ───────────────────── N1 · roles por atributos y 403 ────────────────────
  grupo('NIVEL 1 · Roles por atributos y 403 del servidor');
  let rolId = null;
  let tokenLimitado = null;
  const correoPrueba = `prueba-rol-${Date.now()}@ejemplo.mx`;
  {
    // rol que SOLO ve catálogo, sin editar, y con tope de monto
    const r = await pide('/api/roles', {
      metodo: 'POST',
      token: tokenDueno,
      cuerpo: {
        nombre: `Prueba solo ver ${Date.now()}`,
        descripcion: 'Rol de prueba automática',
        permisos: [
          { modulo: 'inicio', acciones: ['ver'], alcance: { tipo: 'todo' } },
          { modulo: 'catalogo', acciones: ['ver'], alcance: { tipo: 'todo' } },
          { modulo: 'pedidos', acciones: ['ver', 'crear'], alcance: { tipo: 'todo' },
            limites: { monto_max: 100 } },
        ],
      },
    });
    ok('se crea un rol por atributos', r.codigo === 200 && !!r.datos?.rol?.id, `codigo ${r.codigo}`);
    rolId = r.datos?.rol?.id;
  }
  {
    const r = await pide('/api/roles', {
      metodo: 'POST',
      token: tokenDueno,
      cuerpo: { nombre: 'rol malo', permisos: [{ modulo: 'no-existe', acciones: ['ver'] }] },
    });
    ok('rechaza un módulo que no existe', r.codigo === 400, `codigo ${r.codigo}`);
  }
  {
    const r = await pide('/api/personas', {
      metodo: 'POST',
      token: tokenDueno,
      cuerpo: { nombre: 'Colaborador de prueba', correo: correoPrueba, rol_ids: [rolId] },
    });
    ok('se da de alta un colaborador', r.codigo === 200 && !!r.datos?.clave_temporal,
      `codigo ${r.codigo}`);
    const clave = r.datos?.clave_temporal;
    const entra = await pide('/api/acceso/entrar', {
      metodo: 'POST',
      cuerpo: { clave, correo: correoPrueba },
    });
    ok('el colaborador entra con su correo y su clave', entra.codigo === 200 && !!entra.datos?.token,
      `codigo ${entra.codigo}`);
    tokenLimitado = entra.datos?.token;
    ok('solo ve los módulos de su rol',
      Object.keys(entra.datos?.permisos || {}).sort().join(',') === 'catalogo,inicio,pedidos',
      Object.keys(entra.datos?.permisos || {}).join(','));
  }
  {
    const r = await pide('/api/datos/catalogo', { token: tokenLimitado });
    ok('el rol limitado SÍ ve catálogo', r.codigo === 200, `codigo ${r.codigo}`);
  }
  {
    const r = await pide('/api/datos/catalogo', {
      metodo: 'POST', token: tokenLimitado, cuerpo: { nombre: 'No debería entrar' },
    });
    ok('403 al crear donde no puede', r.codigo === 403, `codigo ${r.codigo}`);
    ok('el 403 se explica en lenguaje de dueño',
      /no te deja|no incluye/i.test(r.datos?.error || ''), r.datos?.error);
  }
  {
    const r = await pide('/api/datos/clientes', { token: tokenLimitado });
    ok('403 en un módulo que su rol no trae', r.codigo === 403, `codigo ${r.codigo}`);
  }
  {
    const r = await pide('/api/personas', { token: tokenLimitado });
    ok('403 en Accesos para quien no lo tiene', r.codigo === 403, `codigo ${r.codigo}`);
  }
  {
    const r = await pide('/api/bitacora', { token: tokenLimitado });
    ok('403 en Bitácora para quien no la tiene', r.codigo === 403, `codigo ${r.codigo}`);
  }
  {
    const r = await pide('/api/datos/catalogo/exportar', { token: tokenLimitado });
    ok('403 al exportar sin permiso de exportar', r.codigo === 403, `codigo ${r.codigo}`);
  }

  // límites del rol
  grupo('NIVEL 1 · Límites del rol (tope de monto)');
  {
    const bajo = await pide('/api/datos/pedidos', {
      metodo: 'POST', token: tokenLimitado,
      cuerpo: { folio: `P-OK-${Date.now()}`, total: 50 },
    });
    ok('deja capturar por debajo del tope', bajo.codigo === 200, `codigo ${bajo.codigo}`);
    const alto = await pide('/api/datos/pedidos', {
      metodo: 'POST', token: tokenLimitado,
      cuerpo: { folio: `P-NO-${Date.now()}`, total: 9999 },
    });
    ok('403 arriba del tope del rol', alto.codigo === 403, `codigo ${alto.codigo}`);
    ok('el tope se explica con el monto', /\$/.test(alto.datos?.error || ''), alto.datos?.error);
  }

  // ───────────────────── N1 · papelera que restaura ────────────────────────
  grupo('NIVEL 1 · Papelera que restaura de verdad');
  {
    const nuevo = await pide('/api/datos/catalogo', {
      metodo: 'POST', token: tokenDueno,
      cuerpo: { nombre: `Producto de prueba ${Date.now()}`, precio: 11, sku: `TMP-${Date.now()}` },
    });
    const id = nuevo.datos?.fila?.id;
    ok('se agrega un producto', nuevo.codigo === 200 && !!id);

    const borrado = await pide(`/api/datos/catalogo/${id}`, { metodo: 'DELETE', token: tokenDueno });
    ok('borrar lo manda a la papelera', borrado.codigo === 200 && borrado.datos?.a_papelera === true);

    const lista = await pide('/api/datos/catalogo', { token: tokenDueno });
    ok('ya no sale en la lista',
      !(lista.datos?.filas || []).some((f) => f.id === id));

    const pap = await pide('/api/papelera', { token: tokenDueno });
    const enPapelera = (pap.datos?.filas || []).find((f) => f.registro_id === id);
    ok('aparece en la papelera con quién lo borró',
      !!enPapelera && !!enPapelera.borrado_por, JSON.stringify(enPapelera || {}).slice(0, 120));

    const rest = await pide(`/api/papelera/${enPapelera?.id}/restaurar`, {
      metodo: 'POST', token: tokenDueno,
    });
    ok('se restaura', rest.codigo === 200, `codigo ${rest.codigo}`);

    const lista2 = await pide('/api/datos/catalogo', { token: tokenDueno });
    ok('volvió a la lista', (lista2.datos?.filas || []).some((f) => f.id === id));

    // se limpia
    await pide(`/api/datos/catalogo/${id}`, { metodo: 'DELETE', token: tokenDueno });
  }

  // ───────────────────── N1 · subir archivo ────────────────────────────────
  grupo('NIVEL 1 · Subir archivos (Vercel Blob)');
  {
    // PNG mínimo de verdad (1×1)
    const png = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==',
      'base64');
    const r = await pide('/api/archivos/subir?nombre=prueba.png&carpeta=pruebas', {
      metodo: 'POST', token: tokenDueno, crudo: png, tipo: 'image/png',
    });
    ok('sube una foto de verdad', r.codigo === 200 && /^https?:\/\//.test(r.datos?.archivo?.url || ''),
      `codigo ${r.codigo} ${r.datos?.error || ''}`);
    const subido = r.datos?.archivo;
    if (subido) {
      const baja = await fetch(subido.url);
      ok('la foto se puede abrir', baja.ok, `codigo ${baja.status}`);
      await pide(`/api/archivos/${subido.id}`, { metodo: 'DELETE', token: tokenDueno });
    }
    const malo = await pide('/api/archivos/subir?nombre=malo.exe', {
      metodo: 'POST', token: tokenDueno, crudo: Buffer.from('MZ'), tipo: 'application/x-msdownload',
    });
    ok('rechaza un tipo que no se acepta', malo.codigo === 400, `codigo ${malo.codigo}`);
    const sinPermiso = await pide('/api/archivos/subir?nombre=x.png', {
      metodo: 'POST', token: tokenLimitado, crudo: png, tipo: 'image/png',
    });
    ok('403 al subir sin permiso', sinPermiso.codigo === 403, `codigo ${sinPermiso.codigo}`);
  }

  // ───────────────────── N1 · Canvas ───────────────────────────────────────
  grupo('NIVEL 1 · Canvas: editar la app y restaurar');
  {
    const p = await pide('/api/canvas/pantallas', { token: tokenDueno });
    ok('trae las pantallas con sus bloques',
      p.codigo === 200 && (p.datos?.pantallas || []).length > 0);
    const portada = (p.datos?.pantallas || []).find((x) => x.id === 'portada');
    const bloqueTexto = (portada?.bloques || []).find((b) => b.tipo === 'texto');
    ok('la portada trae un bloque de texto', !!bloqueTexto);

    const antes = bloqueTexto?.contenido?.titulo;
    const nuevoTitulo = `Título de prueba ${Date.now()}`;
    const cambio = await pide(`/api/canvas/bloques/${bloqueTexto?.id}`, {
      metodo: 'PATCH', token: tokenDueno,
      cuerpo: { contenido: { ...bloqueTexto.contenido, titulo: nuevoTitulo } },
    });
    ok('se edita un bloque', cambio.codigo === 200, `codigo ${cambio.codigo}`);

    // la app pública ya lo ve
    const publica = await pide('/api/app/pantallas');
    const enApp = JSON.stringify(publica.datos || {}).includes(nuevoTitulo);
    ok('el cambio se ve en la app de usuarios', enApp);

    const rest = await pide('/api/canvas/restaurar', {
      metodo: 'POST', token: tokenDueno, cuerpo: { pantalla_id: 'portada' },
    });
    ok('restaurar lo original funciona', rest.codigo === 200, `codigo ${rest.codigo}`);

    const publica2 = await pide('/api/app/pantallas');
    ok('la app volvió al texto de origen',
      !JSON.stringify(publica2.datos || {}).includes(nuevoTitulo));
    ok('y el de origen es el que era', antes == null ||
      JSON.stringify(publica2.datos || {}).includes(antes));
  }

  grupo('NIVEL 1 · Canvas: la marca pasa por la Ley de la Casa');
  {
    const lavado = await pide('/api/canvas/marca', {
      metodo: 'PUT', token: tokenDueno, cuerpo: { acento: '#8A9A94' },
    });
    ok('rechaza un acento lavado', lavado.codigo === 400, `codigo ${lavado.codigo}`);
    ok('dice por qué, en palabras', /lavado|intensidad/i.test(lavado.datos?.error || ''),
      lavado.datos?.error);

    const negro = await pide('/api/canvas/marca', {
      metodo: 'PUT', token: tokenDueno, cuerpo: { oscuro_fondo: '#000000' },
    });
    ok('rechaza el negro absoluto', negro.codigo === 400, `codigo ${negro.codigo}`);

    const dorado = await pide('/api/canvas/marca', {
      metodo: 'PUT', token: tokenDueno, cuerpo: { acento: '#D4AF37' },
    });
    ok('rechaza dorados y arenas', dorado.codigo === 400, `codigo ${dorado.codigo}`);

    const bueno = await pide('/api/canvas/marca', {
      metodo: 'PUT', token: tokenDueno, cuerpo: { acento: '#2EE0AE' },
    });
    ok('acepta un acento vivo', bueno.codigo === 200, `codigo ${bueno.codigo}`);
  }

  // ───────────────────── N1 · bitácora ─────────────────────────────────────
  grupo('NIVEL 1 · Bitácora con filtro');
  {
    const r = await pide('/api/bitacora?limite=50', { token: tokenDueno });
    ok('la bitácora tiene movimientos', r.codigo === 200 && (r.datos?.filas || []).length > 0);
    ok('cada movimiento dice quién y cuándo',
      (r.datos?.filas || []).every((f) => f.quien && f.cuando));
    const filtrada = await pide('/api/bitacora?modulo=accesos', { token: tokenDueno });
    ok('el filtro por sección sirve',
      filtrada.codigo === 200 &&
      (filtrada.datos?.filas || []).every((f) => f.modulo === 'accesos'));
    const borrados = await pide('/api/bitacora?accion=borr', { token: tokenDueno });
    ok('el filtro por acción sirve', borrados.codigo === 200);
    const hayDelCanvas = (r.datos?.filas || []).some((f) => f.modulo === 'pagina');
    ok('lo del Canvas quedó anotado', hayDelCanvas);
  }

  // ───────────────────── N2 · MCP ──────────────────────────────────────────
  grupo('NIVEL 2 · MCP propio (Streamable HTTP)');
  let tokenMcp = null;
  {
    const r = await pide('/api/mcp/tokens', { metodo: 'POST', token: tokenDueno });
    ok('se genera la llave del MCP', r.codigo === 200 && /^mcp_/.test(r.datos?.token || ''),
      `codigo ${r.codigo}`);
    tokenMcp = r.datos?.token;
  }
  {
    const r = await pide('/api/mcp', {
      metodo: 'POST',
      cuerpo: {
        jsonrpc: '2.0', id: 1, method: 'initialize',
        params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'prueba', version: '1' } },
      },
    });
    ok('initialize contesta', r.codigo === 200 && !!r.datos?.result?.protocolVersion,
      `codigo ${r.codigo}`);
    ok('se presenta con su nombre', r.datos?.result?.serverInfo?.name === 'panel-maestro',
      JSON.stringify(r.datos?.result?.serverInfo || {}));
    ok('anuncia herramientas', !!r.datos?.result?.capabilities?.tools);
  }
  {
    const r = await pide('/api/mcp', {
      metodo: 'POST', token: tokenMcp,
      cuerpo: { jsonrpc: '2.0', id: 2, method: 'tools/list' },
    });
    const n = (r.datos?.result?.tools || []).length;
    ok('tools/list con la llave trae herramientas', r.codigo === 200 && n > 0, `${n} herramientas`);
    ok('las herramientas traen su esquema',
      (r.datos?.result?.tools || []).every((t) => t.name && t.inputSchema));
  }
  {
    const r = await pide('/api/mcp', {
      metodo: 'POST',
      cuerpo: { jsonrpc: '2.0', id: 3, method: 'tools/list' },
    });
    ok('sin llave no da herramientas', !!r.datos?.error, JSON.stringify(r.datos).slice(0, 100));
  }
  {
    const r = await pide('/api/mcp', {
      metodo: 'POST', token: tokenMcp,
      cuerpo: {
        jsonrpc: '2.0', id: 4, method: 'tools/call',
        params: { name: 'listar', arguments: { seccion: 'catalogo', limite: 3 } },
      },
    });
    ok('una herramienta de LECTURA corre',
      r.codigo === 200 && r.datos?.result?.isError === false,
      JSON.stringify(r.datos?.result || {}).slice(0, 120));
  }
  {
    const folio = `MCP-${Date.now()}`;
    const r = await pide('/api/mcp', {
      metodo: 'POST', token: tokenMcp,
      cuerpo: {
        jsonrpc: '2.0', id: 5, method: 'tools/call',
        params: { name: 'agregar', arguments: { seccion: 'pedidos', datos: { folio, total: 33 } } },
      },
    });
    ok('una herramienta de ESCRITURA corre',
      r.codigo === 200 && r.datos?.result?.isError === false,
      JSON.stringify(r.datos?.result || {}).slice(0, 120));
    const lista = await pide('/api/datos/pedidos', { token: tokenDueno });
    ok('lo que escribió el MCP está en la base',
      (lista.datos?.filas || []).some((f) => f.folio === folio));
  }
  {
    // la llave vieja deja de servir al regenerar
    const nueva = await pide('/api/mcp/tokens', { metodo: 'POST', token: tokenDueno });
    const r = await pide('/api/mcp', {
      metodo: 'POST', token: tokenMcp,
      cuerpo: { jsonrpc: '2.0', id: 6, method: 'tools/list' },
    });
    ok('al regenerar, la llave vieja ya no sirve', !!r.datos?.error,
      JSON.stringify(r.datos).slice(0, 100));
    tokenMcp = nueva.datos?.token;
    const r2 = await pide('/api/mcp', {
      metodo: 'POST', token: tokenMcp,
      cuerpo: { jsonrpc: '2.0', id: 7, method: 'tools/list' },
    });
    ok('y la nueva sí sirve', (r2.datos?.result?.tools || []).length > 0);
  }

  // ───────────────────── N3 · avisos push ─────────────────────────────────
  grupo('NIVEL 3 · Avisos push');
  {
    const r = await pide('/api/push/llave');
    ok('la llave pública de avisos existe',
      r.codigo === 200 && typeof r.datos?.llave === 'string' && r.datos.llave.length > 80,
      `largo ${(r.datos?.llave || '').length}`);
  }
  let avisoId = null;
  {
    const r = await pide('/api/avisos', {
      metodo: 'POST', token: tokenDueno,
      cuerpo: { titulo: 'Aviso de prueba', cuerpo: 'Solo es una prueba.', destino: { tipo: 'todos' } },
    });
    ok('se guarda un aviso', r.codigo === 200 && !!r.datos?.aviso?.id, `codigo ${r.codigo}`);
    avisoId = r.datos?.aviso?.id;
  }
  {
    const r = await pide(`/api/avisos/${avisoId}/enviar`, { metodo: 'POST', token: tokenDueno });
    ok('pide DOBLE CONFIRMACIÓN para mandar a todos',
      r.codigo === 409 && r.datos?.confirmar === true, `codigo ${r.codigo}`);
    ok('dice a cuántos les va a llegar', typeof r.datos?.cuantos === 'number');
  }
  {
    const r = await pide(`/api/avisos/${avisoId}/enviar`, {
      metodo: 'POST', token: tokenDueno, cuerpo: { confirmo: true },
    });
    ok('con la confirmación sí manda', r.codigo === 200, `codigo ${r.codigo} ${r.datos?.error || ''}`);
    ok('reporta el conteo real',
      typeof r.datos?.entregados === 'number' && typeof r.datos?.fallidos === 'number',
      JSON.stringify({ e: r.datos?.entregados, f: r.datos?.fallidos, i: r.datos?.intentados }));
  }
  {
    const r = await pide('/api/avisos/plantillas', { token: tokenDueno });
    ok('hay plantillas guardadas', r.codigo === 200 && (r.datos?.plantillas || []).length > 0);
  }
  {
    const r = await pide('/api/push/suscribir', {
      metodo: 'POST',
      cuerpo: {
        endpoint: `https://ejemplo.invalido/push/${Date.now()}`,
        keys: { p256dh: 'BPrueba', auth: 'auth' },
        grupo: 'pruebas',
      },
    });
    ok('la app de usuarios se suscribe sin sesión del panel', r.codigo === 200);
  }
  {
    const r = await pide('/api/cron/avisos', { token: process.env.CRON_SECRET });
    ok('el cron de avisos programados corre', r.codigo === 200, `codigo ${r.codigo}`);
    const sinSecreto = await pide('/api/cron/avisos');
    ok('el cron no corre sin su secreto', sinSecreto.codigo === 401, `codigo ${sinSecreto.codigo}`);
  }
  {
    const r = await pide('/api/avisos', { token: tokenLimitado });
    ok('403 en avisos para quien no los tiene', r.codigo === 403, `codigo ${r.codigo}`);
  }

  // ───────────────────── N4 · dispositivos y mapas ────────────────────────
  grupo('NIVEL 4 · Dispositivos con latido');
  let dispId = null;
  let dispToken = null;
  {
    const r = await pide('/api/dispositivos', {
      metodo: 'POST', token: tokenDueno,
      cuerpo: { nombre: `Aparato de prueba ${Date.now()}`, tipo: 'impresora', ubicacion: 'Prueba' },
    });
    ok('se registra un aparato y entrega su llave',
      r.codigo === 200 && /^dis_/.test(r.datos?.token || ''), `codigo ${r.codigo}`);
    dispId = r.datos?.dispositivo?.id;
    dispToken = r.datos?.token;
  }
  {
    const lista = await pide('/api/dispositivos', { token: tokenDueno });
    const mio = (lista.datos?.filas || []).find((f) => f.id === dispId);
    ok('nace "nunca se ha conectado"', mio?.estado === 'nunca se ha conectado', mio?.estado);
  }
  {
    const r = await pide('/api/dispositivos/latido', {
      metodo: 'POST',
      cuerpo: { token: dispToken, evento: 'prueba-automatica', detalle: { de: 'las pruebas' } },
    });
    ok('el aparato reporta su latido con su llave', r.codigo === 200, `codigo ${r.codigo}`);
    const lista = await pide('/api/dispositivos', { token: tokenDueno });
    const mio = (lista.datos?.filas || []).find((f) => f.id === dispId);
    ok('ya aparece conectado', mio?.estado === 'conectado', mio?.estado);
    const bit = await pide('/api/bitacora?modulo=dispositivos', { token: tokenDueno });
    ok('lo que reportó el aparato entró a la bitácora',
      (bit.datos?.filas || []).some((f) => f.accion === 'prueba-automatica'));
  }
  {
    const r = await pide('/api/dispositivos/latido', {
      metodo: 'POST', cuerpo: { token: 'dis_inventado_que_no_existe' },
    });
    ok('un aparato sin registrar no reporta', r.codigo === 401, `codigo ${r.codigo}`);
  }
  {
    await pide(`/api/dispositivos/${dispId}`, { metodo: 'DELETE', token: tokenDueno });
  }

  grupo('NIVEL 4 · Mapas, zonas y dónde andan');
  {
    const z = await pide('/api/datos/zonas', { token: tokenDueno });
    ok('hay zonas dibujadas', z.codigo === 200 && (z.datos?.filas || []).length > 0);
    ok('cada zona trae su polígono',
      (z.datos?.filas || []).every((f) => Array.isArray(f.poligono) && f.poligono.length >= 3));
  }
  {
    const nueva = await pide('/api/datos/zonas', {
      metodo: 'POST', token: tokenDueno,
      cuerpo: {
        nombre: `Zona de prueba ${Date.now()}`,
        poligono: [[20.70, -103.38], [20.70, -103.32], [20.65, -103.32]],
        regla: 'Prueba', precio: 25, color: '#4A8CFF',
      },
    });
    ok('se guarda una zona dibujada', nueva.codigo === 200, `codigo ${nueva.codigo}`);
    if (nueva.datos?.fila?.id) {
      await pide(`/api/datos/zonas/${nueva.datos.fila.id}`, { metodo: 'DELETE', token: tokenDueno });
    }
  }
  {
    const r = await pide('/api/movil/posicion', {
      metodo: 'POST',
      cuerpo: { movil: 'Prueba automática', lat: 20.6736, lng: -103.344 },
    });
    ok('la app reporta posición', r.codigo === 200 && Array.isArray(r.datos?.dentro_de),
      `codigo ${r.codigo}`);
    ok('la geocerca dice en qué zona cayó', (r.datos?.dentro_de || []).length > 0,
      JSON.stringify(r.datos?.dentro_de));
    const donde = await pide('/api/movil/donde', { token: tokenDueno });
    ok('"dónde andan" lo muestra',
      (donde.datos?.moviles || []).some((m) => m.movil === 'Prueba automática'));
  }

  // ───────────────────── N5 · importar y exportar ─────────────────────────
  grupo('NIVEL 5 · Importar y exportar');
  {
    const r = await fetch(`${BASE}/api/datos/clientes/exportar`, {
      headers: { authorization: `Bearer ${tokenDueno}` },
    });
    const bytes = Buffer.from(await r.arrayBuffer());
    const texto = bytes.toString('utf8');
    ok('exporta CSV', r.ok && texto.includes('nombre'), `codigo ${r.status}`);
    ok('el CSV trae renglones', texto.trim().split('\n').length > 1);
    // el BOM se revisa en los BYTES: fetch().text() se lo come al decodificar
    ok('lleva BOM para que Excel lo abra bien',
      bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf,
      `primeros bytes ${bytes.subarray(0, 3).toString('hex')}`);
  }
  {
    const csv = 'nombre,telefono,notas\nImportado de prueba,33 9999 0001,Dato de prueba\n';
    const r = await pide('/api/datos/clientes/importar', {
      metodo: 'POST', token: tokenDueno, cuerpo: { csv },
    });
    ok('importa CSV', r.codigo === 200 && r.datos?.metidos === 1,
      JSON.stringify(r.datos).slice(0, 120));
  }

  // ───────────────────── N6 · módulos apagados ────────────────────────────
  grupo('NIVEL 6 · Los módulos apagados de verdad están apagados');
  {
    const r = await pide('/api/datos/contratos', { token: tokenDueno });
    ok('contratos (apagado) contesta 404', r.codigo === 404, `codigo ${r.codigo}`);
    ok('y lo dice en palabras', /no está encendida/i.test(r.datos?.error || ''), r.datos?.error);
    const c = await pide('/api/datos/comisiones', { token: tokenDueno });
    ok('comisiones (apagado) contesta 404', c.codigo === 404, `codigo ${c.codigo}`);
  }
  {
    const r = await pide('/api/config');
    ok('la configuración pública dice qué está prendido',
      r.codigo === 200 && r.datos?.modulos?.pedidos?.on === true &&
      r.datos?.modulos?.contratos?.on === false);
  }

  // ───────────────────── N1 · cambio de clave y cerrar todo ───────────────
  grupo('NIVEL 1 · Cambio de clave y cerrar en todos los aparatos');
  {
    const corta = await pide('/api/acceso/cambiar-clave', {
      metodo: 'POST', token: tokenDueno, cuerpo: { actual: CLAVE, nueva: 'corta' },
    });
    ok('no deja una clave muy corta', corta.codigo === 400, `codigo ${corta.codigo}`);

    const mal = await pide('/api/acceso/cambiar-clave', {
      metodo: 'POST', token: tokenDueno, cuerpo: { actual: 'no-es-la-mia', nueva: 'ClaveNueva2026!' },
    });
    ok('pide bien la clave de ahora', mal.codigo === 403, `codigo ${mal.codigo}`);

    const nueva = 'ClaveDePrueba2026!';
    const cambio = await pide('/api/acceso/cambiar-clave', {
      metodo: 'POST', token: tokenDueno, cuerpo: { actual: CLAVE, nueva },
    });
    ok('el dueño cambia su clave él mismo', cambio.codigo === 200, `codigo ${cambio.codigo}`);

    const entraNueva = await pide('/api/acceso/entrar', {
      metodo: 'POST', cuerpo: { clave: nueva },
    });
    ok('entra con la clave nueva', entraNueva.codigo === 200 && !!entraNueva.datos?.token);

    const entraVieja = await pide('/api/acceso/entrar', {
      metodo: 'POST', cuerpo: { clave: CLAVE },
    });
    ok('la clave vieja ya no sirve', entraVieja.codigo === 401, `codigo ${entraVieja.codigo}`);

    // cerrar sesión en TODOS los dispositivos
    const t = entraNueva.datos.token;
    const otra = await pide('/api/acceso/entrar', { metodo: 'POST', cuerpo: { clave: nueva } });
    const cerrar = await pide('/api/acceso/salir-todos', { metodo: 'POST', token: t });
    ok('cierra sesión en todos los aparatos', cerrar.codigo === 200, `codigo ${cerrar.codigo}`);
    const usaVieja = await pide('/api/acceso/yo', { token: otra.datos.token });
    ok('la otra sesión quedó muerta', usaVieja.codigo === 401, `codigo ${usaVieja.codigo}`);

    // se deja la clave como estaba para no romper otras corridas
    const volver = await pide('/api/acceso/entrar', { metodo: 'POST', cuerpo: { clave: nueva } });
    await pide('/api/acceso/cambiar-clave', {
      metodo: 'POST', token: volver.datos.token, cuerpo: { actual: nueva, nueva: CLAVE },
    });
    const final = await pide('/api/acceso/entrar', { metodo: 'POST', cuerpo: { clave: CLAVE } });
    ok('la clave queda como estaba', final.codigo === 200);
    tokenDueno = final.datos?.token;
  }

  // ───────────────────── limpieza de lo que se creó ───────────────────────
  grupo('Limpieza de los datos de la prueba');
  {
    const personas = await pide('/api/personas', { token: tokenDueno });
    const mia = (personas.datos?.personas || []).find((p) => p.correo === correoPrueba);
    if (mia) {
      const r = await pide(`/api/personas/${mia.id}`, { metodo: 'DELETE', token: tokenDueno });
      ok('se quita el colaborador de prueba', r.codigo === 200);
    }
    if (rolId) {
      const r = await pide(`/api/roles/${rolId}`, { metodo: 'DELETE', token: tokenDueno });
      ok('se borra el rol de prueba', r.codigo === 200);
    }
    const clientes = await pide('/api/datos/clientes', { token: tokenDueno });
    for (const c of (clientes.datos?.filas || []).filter((x) => x.nombre === 'Importado de prueba')) {
      await pide(`/api/datos/clientes/${c.id}`, { metodo: 'DELETE', token: tokenDueno });
    }
    const pedidos = await pide('/api/datos/pedidos', { token: tokenDueno });
    for (const p of (pedidos.datos?.filas || []).filter((x) => /^(P-OK|P-NO|MCP)-/.test(x.folio || ''))) {
      await pide(`/api/datos/pedidos/${p.id}`, { metodo: 'DELETE', token: tokenDueno });
    }
    ok('se limpió lo que creó la prueba', true);
  }

  // ───────────────────── resultado ────────────────────────────────────────
  console.log(`\n${'─'.repeat(60)}`);
  console.log(`pasaron: ${pasaron}   fallaron: ${fallaron}`);
  if (fallaron) {
    console.log('\nlo que falló:');
    for (const f of fallas) console.log(`  · ${f}`);
  }
  process.exit(fallaron ? 1 : 0);
})().catch((e) => {
  console.error('\nla prueba se cayó:', e);
  process.exit(1);
});
