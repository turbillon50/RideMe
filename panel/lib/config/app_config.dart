import 'package:flutter/widgets.dart';

/// ╔════════════════════════════════════════════════════════════════════════╗
/// ║  EL ARCHIVO DEL TRASPLANTE (lado panel)                                ║
/// ║                                                                        ║
/// ║  Para montar este panel en otra app se cambia SOLO este archivo y su   ║
/// ║  gemelo api/_lib/config.js. Nada más. Ver TRASPLANTE.md.               ║
/// ║                                                                        ║
/// ║  Los colores tienen que cumplir la Ley de la Casa §9:                  ║
/// ║  acentos con saturación ≥ 70% y luz 50–65%; oscuro CON TINTE (nunca   ║
/// ║  #000000); prohibidos champán, café, arena, tierra y dorados.          ║
/// ║  El servidor los vuelve a revisar y rechaza los que no cumplen.        ║
/// ╚════════════════════════════════════════════════════════════════════════╝

/// Un módulo del panel: si [on] es false, no se dibuja y el servidor lo niega.
@immutable
class Modulo {
  final String id;
  final String nombre;
  final String icono;
  final String grupo;
  final bool on;

  const Modulo(this.id, this.nombre, this.icono, this.grupo, {this.on = true});
}

/// Los grupos del menú izquierdo, en el orden en que se ven.
/// Lenguaje de dueño: nunca "Dashboard", "CRUD", "Analytics" ni "Audit log".
const List<({String id, String nombre})> gruposMenu = [
  (id: 'dia', nombre: 'Tu día'),
  (id: 'giro', nombre: 'La operación'),
  (id: 'chofer', nombre: 'Mi negocio'),
  (id: 'pagina', nombre: 'Tu página'),
  (id: 'campo', nombre: 'En la calle'),
  (id: 'conexion', nombre: 'Conexiones'),
  (id: 'casa', nombre: 'Quién entra'),
  (id: 'yo', nombre: 'Tú'),
];

class AppConfig {
  const AppConfig._();

  // ── Identidad de la app ──────────────────────────────────────────────────
  static const String id = 'rideme';
  static const String nombre = 'RideMe';
  static const String nombrePanel = 'Centro de control';

  /// Pinta el sello "Datos de prueba". En una app de cliente va en false.
  static const bool esEjemplo = false;

  // ── Marca ────────────────────────────────────────────────────────────────
  /// Texto del logo cuando no hay imagen (2–3 letras).
  static const String logoTexto = 'RM';
  static const String? logoUrl = 'icons/icono-192.png';

  /// Acento principal: lima RideMe (HSL 76°, 90%, 58%).
  static const Color acento = Color(0xFFC6F432);
  /// Segundo acento: amarillo lima (HSL 65°, 90%, 59%).
  static const Color acento2 = Color(0xFFE4F53A);
  /// Fondo oscuro con tinte: grafito verdoso. Nunca #000000.
  static const Color oscuroFondo = Color(0xFF0B0E0A);

  // ── Dónde vive la API ────────────────────────────────────────────────────
  /// Vacío = el mismo sitio donde está servido el panel.
  static const String apiBase = '';

  // ── Módulos. Aquí se prende y apaga por giro. ───────────────────────────
  static const List<Modulo> modulos = [
    Modulo('inicio', 'Hoy', 'inicio', 'dia'),
    Modulo('pendientes', 'Pendientes', 'pendientes', 'dia'),
    Modulo('datos', 'Importar y exportar', 'datos', 'dia'),

    // La operación de RideMe (el dueño)
    Modulo('conductores', 'Conductores', 'clientes', 'giro'),
    Modulo('viajes', 'Viajes', 'pedidos', 'giro'),
    Modulo('pasajeros', 'Pasajeros', 'perfil', 'giro'),
    Modulo('cuotas', 'Cuotas y cobranza', 'caja', 'giro'),

    // El negocio del chofer (solo con su conductor ligado)
    Modulo('mi_negocio', 'Mi negocio', 'reportes', 'chofer'),
    Modulo('calculadora', 'Calculadora', 'caja', 'chofer'),
    Modulo('gastos', 'Mis gastos', 'tarjeta', 'chofer'),
    Modulo('mi_auto', 'Mi auto', 'donde', 'chofer'),
    Modulo('mantenimiento', 'Mantenimiento', 'lapiz', 'chofer'),

    Modulo('pagina', 'Página', 'pagina', 'pagina'),
    Modulo('archivos', 'Fotos y archivos', 'archivos', 'pagina'),

    Modulo('mapas', 'Mapa y zonas', 'mapas', 'campo'),
    Modulo('donde', 'Dónde andan', 'donde', 'campo'),

    Modulo('conexion', 'Conexión con tus IAs', 'conexion', 'conexion'),
    Modulo('avisos', 'Avisos al celular', 'avisos', 'conexion'),

    Modulo('accesos', 'Accesos', 'accesos', 'casa'),
    Modulo('papelera', 'Papelera', 'papelera', 'casa'),
    Modulo('bitacora', 'Bitácora', 'bitacora', 'casa'),

    Modulo('perfil', 'Mi perfil', 'perfil', 'yo'),
    Modulo('ayuda', 'Ayuda', 'ayuda', 'yo'),

    // Piezas de la base que este giro no usa
    Modulo('catalogo', 'Catálogo y precios', 'catalogo', 'dia', on: false),
    Modulo('clientes', 'Clientes', 'clientes', 'dia', on: false),
    Modulo('pedidos', 'Pedidos', 'pedidos', 'giro', on: false),
    Modulo('citas', 'Citas y agenda', 'citas', 'giro', on: false),
    Modulo('caja', 'Caja y cortes', 'caja', 'giro', on: false),
    Modulo('inventario', 'Inventario', 'inventario', 'giro', on: false),
    Modulo('promociones', 'Promociones y premios', 'promociones', 'giro', on: false),
    Modulo('soporte', 'Mensajes', 'soporte', 'giro', on: false),
    Modulo('sucursales', 'Sucursales', 'sucursales', 'giro', on: false),
    Modulo('reportes', 'Reportes', 'reportes', 'giro', on: false),
    Modulo('contratos', 'Contratos y documentos', 'contratos', 'giro', on: false),
    Modulo('comisiones', 'Red y comisiones', 'comisiones', 'giro', on: false),
    Modulo('reparto', 'Rutas de reparto', 'donde', 'giro', on: false),
    Modulo('camaras', 'Cámaras y escáner', 'camaras', 'campo', on: false),
    Modulo('dispositivos', 'Dispositivos', 'dispositivos', 'campo', on: false),
    Modulo('integraciones', 'Tus cuentas', 'integraciones', 'conexion', on: false),
  ];

  static List<Modulo> get prendidos => modulos.where((m) => m.on).toList();

  static Modulo? busca(String id) {
    for (final m in modulos) {
      if (m.id == id) return m;
    }
    return null;
  }

  static String nombreDe(String id) => busca(id)?.nombre ?? id;
  static String iconoDe(String id) => busca(id)?.icono ?? 'punto';
}
