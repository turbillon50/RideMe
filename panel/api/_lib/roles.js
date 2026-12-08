const { CONFIG, TABLAS, moduloEncendido } = require('./config');

const ACCIONES = ['ver', 'crear', 'editar', 'borrar', 'publicar', 'subir', 'descargar', 'exportar'];

// Error con mensaje en lenguaje de dueño (Ley del Panel §4 punto 18).
class Negado extends Error {
  constructor(mensaje, codigo = 403) {
    super(mensaje);
    this.codigo = codigo;
    this.esNegado = true;
  }
}

function permisoDelModulo(actor, modulo) {
  if (!actor) return null;
  if (actor.es_dueno) return { acciones: ACCIONES, alcance: { tipo: 'todo' }, limites: {} };
  const lista = actor.permisos || [];
  // Varios roles: se suman las acciones y gana el alcance mas amplio.
  const dentro = lista.filter((p) => p.modulo === modulo || p.modulo === '*');
  if (!dentro.length) return null;
  const acciones = new Set();
  let alcance = { tipo: 'propio' };
  const orden = { propio: 0, sucursal: 1, todo: 2 };
  let limites = {};
  for (const p of dentro) {
    for (const a of (p.acciones || [])) acciones.add(a);
    const al = p.alcance || { tipo: 'propio' };
    if ((orden[al.tipo] ?? 0) > (orden[alcance.tipo] ?? 0)) alcance = al;
    for (const [k, v] of Object.entries(p.limites || {})) {
      // con varios roles, el limite mas alto es el que vale
      if (limites[k] == null || Number(v) > Number(limites[k])) limites[k] = v;
    }
  }
  return { acciones: [...acciones], alcance, limites };
}

// Lanza Negado si el actor no puede. Devuelve el permiso efectivo si si puede.
function exige(actor, modulo, accion) {
  if (!actor) throw new Negado('Hay que entrar al panel para hacer eso.', 401);
  if (!moduloEncendido(modulo)) {
    throw new Negado(`La sección "${modulo}" no está encendida en este negocio.`, 404);
  }
  const p = permisoDelModulo(actor, modulo);
  const nombreMod = (CONFIG.modulos[modulo] || {}).nombre || modulo;
  if (!p) throw new Negado(`Tu acceso no incluye ${nombreMod}.`, 403);
  if (!p.acciones.includes(accion)) {
    const comoSeDice = {
      ver: 'ver', crear: 'agregar', editar: 'cambiar', borrar: 'borrar',
      publicar: 'publicar', subir: 'subir archivos en', descargar: 'descargar de',
      exportar: 'exportar',
    }[accion] || accion;
    throw new Negado(`Tu acceso no te deja ${comoSeDice} en ${nombreMod}.`, 403);
  }
  return p;
}

// Revisa el limite de monto del rol (p. ej. no puede capturar pedidos > $5,000).
function exigeLimite(permiso, campoMonto, valor) {
  if (!permiso || !permiso.limites) return;
  const max = permiso.limites.monto_max;
  if (max == null || valor == null) return;
  if (Number(valor) > Number(max)) {
    const f = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });
    throw new Negado(
      `Tu acceso llega hasta ${f.format(max)} y esto es de ${f.format(valor)}. Pídele a tu jefe que lo autorice.`,
      403);
  }
}

// Filtro SQL por alcance de datos. Devuelve {texto, params} para pegar en el where.
function filtroAlcance(permiso, actor, tabla, siguienteParam) {
  const al = (permiso && permiso.alcance) || { tipo: 'todo' };
  if (al.tipo === 'todo') return { texto: '', params: [] };
  if (al.tipo === 'sucursal') {
    const ids = (al.valores || []).filter(Boolean);
    if (!ids.length) return { texto: ' and false ', params: [] };
    // tablas sin sucursal_id no se pueden recortar por sucursal: se niegan
    const conSucursal = ['catalogo', 'clientes', 'pedidos', 'citas', 'caja_movimientos', 'cortes', 'sucursales'];
    if (!conSucursal.includes(tabla)) return { texto: '', params: [] };
    const col = tabla === 'sucursales' ? 'id' : 'sucursal_id';
    return { texto: ` and ${col} = any($${siguienteParam}::uuid[]) `, params: [ids] };
  }
  if (al.tipo === 'propio') {
    // RideMe: el chofer ve solo lo de su conductor ligado (personas.driver_id).
    const colChofer = (TABLAS[tabla] || {}).propio;
    if (colChofer) {
      if (!actor || !actor.driver_id) return { texto: ' and false ', params: [] };
      return { texto: ` and ${colChofer} = $${siguienteParam}::uuid `, params: [actor.driver_id] };
    }
    // "solo lo suyo": por responsable / quien / creado_por segun exista la columna
    const col = { citas: 'responsable', caja_movimientos: 'quien', cortes: 'quien', comisiones: 'persona' }[tabla];
    if (!col) return { texto: ' and false ', params: [] };
    return { texto: ` and ${col} = $${siguienteParam} `, params: [actor.nombre] };
  }
  return { texto: '', params: [] };
}

// Que puede hacer el actor en cada modulo. El panel usa esto para no dibujar
// lo que el rol no puede (Ley del Panel §3 punto 11).
const SOLO_DESDE_APP = {
  conductores: ['crear'], pasajeros: ['crear'],
  viajes: ['crear', 'borrar'], cuotas: ['crear', 'borrar'],
};

function mapaDePermisos(actor) {
  const mapa = {};
  for (const [id, m] of Object.entries(CONFIG.modulos)) {
    if (!m.on) continue;
    // El negocio del chofer solo existe para quien tiene su conductor ligado.
    if (m.grupo === 'chofer' && !(actor && actor.driver_id)) continue;
    const p = permisoDelModulo(actor, id);
    if (!p) continue;
    // RideMe: conductores, pasajeros, viajes y cuotas nacen en la app, no en el panel.
    const fuera = SOLO_DESDE_APP[id] || [];
    const acciones = (p.acciones || []).filter((a) => !fuera.includes(a));
    mapa[id] = { acciones, alcance: p.alcance, limites: p.limites };
  }
  return mapa;
}

module.exports = { ACCIONES, Negado, exige, exigeLimite, filtroAlcance, permisoDelModulo, mapaDePermisos };
