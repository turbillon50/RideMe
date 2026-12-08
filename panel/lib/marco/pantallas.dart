import 'package:flutter/widgets.dart';

import '../config/app_config.dart';
import '../datos/api.dart';
import '../pantallas/accesos.dart';
import '../pantallas/archivos.dart';
import '../pantallas/avisos.dart';
import '../pantallas/ayuda.dart';
import '../pantallas/bitacora.dart';
import '../pantallas/camaras.dart';
import '../pantallas/canvas.dart';
import '../pantallas/conexion.dart';
import '../pantallas/datos_io.dart';
import '../pantallas/dispositivos.dart';
import '../pantallas/donde.dart';
import '../pantallas/inicio.dart';
import '../pantallas/integraciones.dart';
import '../pantallas/mapas.dart';
import '../pantallas/modulos.dart';
import '../pantallas/papelera.dart';
import '../pantallas/perfil.dart';
import '../pantallas/piezas_pantalla.dart';
import '../pantallas/reportes.dart';
import '../pantallas/rideme.dart';
import '../pantallas/soporte.dart';

/// Qué pantalla le toca a cada módulo. Si un módulo está apagado en
/// app_config.dart o el rol no lo alcanza, aquí no se dibuja (y el servidor
/// además lo niega con 403).
class Pantallas {
  const Pantallas._();

  static Widget para(String modulo) {
    final m = AppConfig.busca(modulo);
    if (m == null || !m.on) {
      return const NoTeToca('esa sección');
    }
    if (!Api.yo.veo(modulo)) {
      return NoTeToca(m.nombre);
    }

    return switch (modulo) {
      // Nivel 5 — la operación de todos los días
      'inicio' => const Inicio(),
      'conductores' => const Conductores(),
      'viajes' => const Viajes(),
      'pasajeros' => const Pasajeros(),
      'cuotas' => const Cuotas(),
      'mi_negocio' => const MiNegocio(),
      'calculadora' => const Calculadora(),
      'gastos' => const Gastos(),
      'mi_auto' => const MiAuto(),
      'mantenimiento' => const Mantenimiento(),
      'pendientes' => const Pendientes(),
      'catalogo' => const Catalogo(),
      'clientes' => const Clientes(),
      'datos' => const DatosIO(),

      // Nivel 1 — página, archivos, accesos, papelera, bitácora
      'pagina' => const Pagina(),
      'archivos' => const Archivos(),
      'accesos' => const Accesos(),
      'papelera' => const Papelera(),
      'bitacora' => const Bitacora(),

      // Nivel 2 — MCP e integraciones del dueño
      'conexion' => const Conexion(),
      'integraciones' => const Integraciones(),

      // Nivel 3 — avisos push
      'avisos' => const Avisos(),

      // Nivel 4 — mapas, cámaras y hardware
      'mapas' => const Mapas(),
      'donde' => const Donde(),
      'camaras' => const Camaras(),
      'dispositivos' => const Dispositivos(),

      // Nivel 6 — módulos por giro
      'pedidos' => const Pedidos(),
      'citas' => const Citas(),
      'caja' => const Caja(),
      'inventario' => const Inventario(),
      'promociones' => const Promociones(),
      'soporte' => const Soporte(),
      'sucursales' => const Sucursales(),
      'reportes' => const Reportes(),
      'contratos' => const Contratos(),
      'comisiones' => const Comisiones(),

      // Nivel 7 — comodidad
      'perfil' => const Perfil(),
      'ayuda' => const Ayuda(),

      _ => NoTeToca(m.nombre),
    };
  }
}
