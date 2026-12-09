// ╔══════════════════════════════════════════════════════════════════════════╗
// ║  EL ARCHIVO DEL TRASPLANTE (lado servidor)                              ║
// ║  Para montar este panel en otra app solo se cambia ESTE archivo y su    ║
// ║  gemelo lib/config/app_config.dart. Ver TRASPLANTE.md.                  ║
// ╚══════════════════════════════════════════════════════════════════════════╝

// Modulos de giro: se prenden o apagan aqui. Si esta en false, el servidor
// responde 404 "Ese modulo no esta encendido" y el panel no lo dibuja.
const MODULOS = {
  // ── Tu día ──
  inicio:        { on: true,  nombre: 'Hoy',                   grupo: 'dia' },
  pendientes:    { on: true,  nombre: 'Pendientes',            grupo: 'dia' },
  datos:         { on: true,  nombre: 'Importar y exportar',   grupo: 'dia' },

  // ── La operación de RideMe ──
  conductores:   { on: true,  nombre: 'Conductores',           grupo: 'giro' },
  viajes:        { on: true,  nombre: 'Viajes',                grupo: 'giro' },
  pasajeros:     { on: true,  nombre: 'Pasajeros',             grupo: 'giro' },
  cuotas:        { on: true,  nombre: 'Cuotas y cobranza',     grupo: 'giro' },
  soporte:       { on: true,  nombre: 'Soporte en vivo',       grupo: 'giro' },

  // ── El negocio del chofer (solo lo ve quien tiene su cuenta de conductor ligada) ──
  mi_negocio:    { on: true,  nombre: 'Mi negocio',            grupo: 'chofer' },
  calculadora:   { on: true,  nombre: 'Calculadora',           grupo: 'chofer' },
  gastos:        { on: true,  nombre: 'Mis gastos',            grupo: 'chofer' },
  mi_auto:       { on: true,  nombre: 'Mi auto',               grupo: 'chofer' },
  mantenimiento: { on: true,  nombre: 'Mantenimiento',         grupo: 'chofer' },

  pagina:        { on: true,  nombre: 'Página',                grupo: 'pagina' },
  archivos:      { on: true,  nombre: 'Fotos y archivos',      grupo: 'pagina' },

  mapas:         { on: true,  nombre: 'Mapa y zonas',          grupo: 'campo' },
  donde:         { on: true,  nombre: 'Dónde andan',           grupo: 'campo' },

  conexion:      { on: true,  nombre: 'Conexión con tus IAs',  grupo: 'conexion' },
  avisos:        { on: true,  nombre: 'Avisos al celular',     grupo: 'conexion' },
  integraciones: { on: false, nombre: 'Tus cuentas',           grupo: 'conexion' },

  accesos:       { on: true,  nombre: 'Accesos',               grupo: 'casa' },
  papelera:      { on: true,  nombre: 'Papelera',              grupo: 'casa' },
  bitacora:      { on: true,  nombre: 'Bitácora',              grupo: 'casa' },

  // ── Piezas de la base que este giro no usa ──
  catalogo:      { on: false, nombre: 'Catálogo y precios',    grupo: 'dia' },
  clientes:      { on: false, nombre: 'Clientes',              grupo: 'dia' },
  camaras:       { on: false, nombre: 'Cámaras y escáner',     grupo: 'campo' },
  dispositivos:  { on: false, nombre: 'Dispositivos',          grupo: 'campo' },
  pedidos:       { on: false, nombre: 'Pedidos',               grupo: 'giro' },
  citas:         { on: false, nombre: 'Citas y agenda',        grupo: 'giro' },
  caja:          { on: false, nombre: 'Caja y cortes',         grupo: 'giro' },
  inventario:    { on: false, nombre: 'Inventario',            grupo: 'giro' },
  promociones:   { on: false, nombre: 'Promociones y premios', grupo: 'giro' },
  sucursales:    { on: false, nombre: 'Sucursales',            grupo: 'giro' },
  reportes:      { on: false, nombre: 'Reportes',              grupo: 'giro' },
  contratos:     { on: false, nombre: 'Contratos y documentos', grupo: 'giro' },
  comisiones:    { on: false, nombre: 'Red y comisiones',       grupo: 'giro' },
  reparto:       { on: false, nombre: 'Rutas de reparto',       grupo: 'giro' },

  ayuda:         { on: true,  nombre: 'Ayuda',                 grupo: 'yo' },
  perfil:        { on: true,  nombre: 'Mi perfil',             grupo: 'yo' },
};

// Tablas (y vistas de RideMe) que maneja el CRUD genérico. "propio" dice con qué
// columna se recorta "solo lo suyo" para el chofer (contra su conductor ligado).
const TABLAS = {
  pendientes:  { modulo: 'pendientes',  etiqueta: 'titulo',
    campos: ['titulo','detalle','modulo','ruta','prioridad','estado','vence'] },
  // Vistas sobre las tablas de la app (db/migrations/002_rideme.sql)
  conductores: { modulo: 'conductores', etiqueta: 'nombre', propio: 'id',
    campos: ['nombre','telefono','estado','notas','licencia','licencia_vence'] },
  viajes:      { modulo: 'viajes',      etiqueta: 'origen', propio: 'conductor_id',
    campos: ['estado','motivo_cancelacion'] },
  pasajeros:   { modulo: 'pasajeros',   etiqueta: 'nombre',
    campos: ['nombre','telefono','estado'] },
  cuotas:      { modulo: 'cuotas',      etiqueta: 'concepto', propio: 'conductor_id',
    campos: ['estado','referencia'], monto: 'monto' },
  // El negocio del chofer
  chofer_gastos: { modulo: 'gastos', etiqueta: 'concepto', propio: 'conductor_id',
    campos: ['fecha','categoria','concepto','monto','notas','foto'], monto: 'monto' },
  chofer_autos:  { modulo: 'mi_auto', etiqueta: 'vehiculo', propio: 'conductor_id',
    campos: ['vehiculo','tenencia','pago_monto','pago_frecuencia','proximo_pago','pagos_restantes','aseguradora','seguro_costo','seguro_vence','verificacion_vence','tenencia_vence','km_actual','rendimiento_km_l','precio_gasolina','notas','foto'] },
  chofer_mantenimientos: { modulo: 'mantenimiento', etiqueta: 'servicio', propio: 'conductor_id',
    campos: ['fecha','servicio','km','costo','taller','proximo_km','proxima_fecha','notas','foto'], monto: 'costo' },
  // Soporte en vivo: la app escribe aquí (cliente e IA) y el dueño contesta desde el panel
  mensajes:    { modulo: 'soporte',     etiqueta: 'texto',
    campos: ['hilo','cliente_nombre','texto','por_persona','leido'] },
  ubicaciones: { modulo: 'mapas',       etiqueta: 'nombre',
    campos: ['nombre','tipo','lat','lng','direccion'] },
  zonas:       { modulo: 'mapas',       etiqueta: 'nombre',
    campos: ['nombre','poligono','regla','precio','color'] },
  rutas:       { modulo: 'mapas',       etiqueta: 'nombre',
    campos: ['nombre','puntos','responsable','estado'] },
  geocercas:   { modulo: 'mapas',       etiqueta: 'nombre',
    campos: ['nombre','zona_id','aviso_al','activa'] },
};

// Orden de las listas. Estas tablas no tienen columna "creado"
// (así quedó en db/migrations/001_base.sql). Pedirla truena con 500.
const ORDEN = {
  catalogo: 'orden asc, nombre asc',
  citas: 'cuando desc',
  mensajes: 'cuando desc',
  caja_movimientos: 'cuando desc',
  cortes: 'abierto desc',
  geocercas: 'nombre asc',
  chofer_gastos: 'fecha desc, creado desc',
  chofer_mantenimientos: 'fecha desc, creado desc',
};
const SIN_CREADO = new Set(['geocercas', 'caja_movimientos', 'cortes', 'mensajes']);

function ordenDe(tabla) {
  return ORDEN[tabla] || 'creado desc';
}

function tieneCreado(tabla) {
  return !SIN_CREADO.has(tabla);
}

const CONFIG = {
  // ── Identidad de la app ──
  id: 'rideme',
  nombre: 'RideMe',
  nombrePanel: 'Centro de control',
  esEjemplo: false,              // pinta el sello "Datos de prueba" en todo el panel

  // ── Marca (dentro de la Ley de la Casa §9: oscuro con tinte, acentos vivos) ──
  marca: {
    logoTexto: 'RM',
    acento:      '#C6F432',     // lima RideMe, HSL 76 90% 58%
    acento2:     '#E4F53A',
    oscuroFondo: '#0B0E0A',     // grafito con tinte verde, nunca #000000
    claroFondo:  '#FFFFFF',
  },

  // ── Modulos y tablas ──
  modulos: MODULOS,
  tablas: TABLAS,

  // ── Nivel 2: MCP ──
  mcp: { nombre: 'rideme-panel', version: '1.0.0' },

  // ── Integraciones del dueño que se ofrecen (Nivel 2) ──
  integraciones: [
    { app: 'googledrive',     nombre: 'Google Drive' },
    { app: 'gmail',           nombre: 'Gmail' },
    { app: 'googlecalendar',  nombre: 'Google Calendar' },
    { app: 'notion',          nombre: 'Notion' },
  ],
};

function moduloEncendido(id) {
  const m = CONFIG.modulos[id];
  return !!(m && m.on);
}

module.exports = { CONFIG, MODULOS, TABLAS, moduloEncendido, ordenDe, tieneCreado };
