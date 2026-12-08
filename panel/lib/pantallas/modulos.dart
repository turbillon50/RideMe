import 'package:flutter/widgets.dart';

import '../casa/piezas.dart';
import '../datos/api.dart';
import 'lista.dart';
import 'piezas_pantalla.dart';

/// Las secciones de datos del panel. Todas salen de la misma pantalla
/// (ListaDatos): por eso trasplantar el panel a otra app es cambiar config,
/// no reescribir pantallas.

// ───────────────────────── NIVEL 5 ──────────────────────────────────────────

class Pendientes extends StatelessWidget {
  const Pendientes({super.key});
  @override
  Widget build(BuildContext context) => ListaDatos(
        modulo: 'pendientes',
        tabla: 'pendientes',
        titulo: 'Pendientes',
        icono: 'pendientes',
        nombreSingular: 'pendiente',
        vacioTexto: 'No tienes pendientes.',
        vacioQueHacer: 'Cuando algo te falte, anótalo aquí para no olvidarlo.',
        campos: const [
          CampoDef('titulo', 'Qué hay que hacer', obligatorio: true,
              pista: 'Llamar al proveedor del pan'),
          CampoDef('detalle', 'Detalles', tipo: 'largo'),
          CampoDef('prioridad', 'Qué tan urgente', tipo: 'entero',
              pista: '1 urgente, 2 normal, 3 cuando se pueda'),
          CampoDef('vence', 'Para cuándo', tipo: 'fecha', pista: '2026-12-10'),
          CampoDef('estado', 'Cómo va', tipo: 'opciones',
              opciones: ['abierto', 'resuelto']),
        ],
        porDefecto: {'estado': 'abierto', 'prioridad': 2},
        tituloFila: _t('titulo'),
        notaFila: _n((f) {
          final v = f['vence'];
          final d = f['detalle'];
          final partes = <String>[];
          if (v != null) partes.add('Para el ${cuando(v, conHora: false)}');
          if (d != null && '$d'.isNotEmpty) partes.add('$d');
          return partes.join(' · ');
        }),
        senalFila: _senal((f) => switch ('${f['estado']}') {
              'resuelto' => ('Resuelto', 'bien'),
              _ => switch ((f['prioridad'] as num?)?.toInt() ?? 2) {
                  1 => ('Urgente', 'mal'),
                  2 => ('Normal', 'cuidado'),
                  _ => ('Cuando se pueda', 'callado'),
                },
            }),
        filtros: {
          'Abiertos': (f) => f['estado'] == 'abierto',
          'Urgentes': (f) => ((f['prioridad'] as num?)?.toInt() ?? 2) == 1,
          'Resueltos': (f) => f['estado'] == 'resuelto',
        },
      );
}

class Catalogo extends StatelessWidget {
  const Catalogo({super.key});
  @override
  Widget build(BuildContext context) => ListaDatos(
        modulo: 'catalogo',
        tabla: 'catalogo',
        titulo: 'Catálogo y precios',
        icono: 'catalogo',
        nombreSingular: 'producto',
        nota: 'Lo que cambies aquí se ve en la app de tus clientes',
        vacioTexto: 'Aún no hay productos.',
        vacioQueHacer: 'Agrega el primero y aparece en la app.',
        campos: const [
          CampoDef('nombre', 'Cómo se llama', obligatorio: true, pista: 'Café de olla'),
          CampoDef('descripcion', 'Cómo se lo explicas al cliente', tipo: 'largo'),
          CampoDef('precio', 'Precio', tipo: 'dinero', pista: '48'),
          CampoDef('categoria', 'En qué grupo va', pista: 'Bebidas'),
          CampoDef('sku', 'Clave interna', pista: 'CAF-01'),
          CampoDef('foto', 'Foto', tipo: 'foto'),
          CampoDef('existencia', 'Cuántos hay', tipo: 'entero'),
          CampoDef('minimo', 'Avísame cuando bajen de', tipo: 'entero',
              ayuda: 'Deja 0 si no quieres aviso'),
          CampoDef('activo', 'Se ve en la app', tipo: 'bool',
              ayuda: 'Apágalo para esconderlo sin borrarlo'),
        ],
        porDefecto: {'activo': true, 'existencia': 0, 'minimo': 0},
        tituloFila: _t('nombre'),
        notaFila: _n((f) {
          final partes = <String>[];
          if (f['categoria'] != null) partes.add('${f['categoria']}');
          partes.add('${f['existencia'] ?? 0} en existencia');
          return partes.join(' · ');
        }),
        fotoFila: _f('foto'),
        cifraFila: _c((f) => pesos(f['precio'])),
        senalFila: _senal((f) {
          if (f['activo'] != true) return ('Escondido', 'callado');
          final ex = (f['existencia'] as num?)?.toInt() ?? 0;
          final min = (f['minimo'] as num?)?.toInt() ?? 0;
          if (min > 0 && ex <= min) return ('Por acabarse', 'mal');
          return ('En la app', 'bien');
        }),
        filtros: {
          'En la app': (f) => f['activo'] == true,
          'Escondidos': (f) => f['activo'] != true,
          'Sin foto': (f) => f['foto'] == null || '${f['foto']}'.isEmpty,
          'Por acabarse': (f) {
            final ex = (f['existencia'] as num?)?.toInt() ?? 0;
            final min = (f['minimo'] as num?)?.toInt() ?? 0;
            return min > 0 && ex <= min;
          },
        },
      );
}

class Clientes extends StatelessWidget {
  const Clientes({super.key});
  @override
  Widget build(BuildContext context) => ListaDatos(
        modulo: 'clientes',
        tabla: 'clientes',
        titulo: 'Clientes',
        icono: 'clientes',
        nombreSingular: 'cliente',
        vacioTexto: 'Todavía no tienes clientes guardados.',
        vacioQueHacer: 'Agrega el primero o espera a que se registren en la app.',
        campos: const [
          CampoDef('nombre', 'Nombre', obligatorio: true),
          CampoDef('telefono', 'Teléfono', pista: '33 1234 5678'),
          CampoDef('correo', 'Correo'),
          CampoDef('notas', 'Notas', tipo: 'largo',
              pista: 'Lo que te sirva recordar de esta persona'),
          CampoDef('estado', 'Puede usar la app', tipo: 'opciones',
              opciones: ['activo', 'suspendido']),
        ],
        porDefecto: {'estado': 'activo'},
        tituloFila: _t('nombre'),
        notaFila: _n((f) => [f['telefono'], f['correo']]
            .where((e) => e != null && '$e'.isNotEmpty)
            .join(' · ')),
        senalFila: _senal((f) => f['estado'] == 'suspendido'
            ? ('Suspendido', 'mal')
            : ('Activo', 'bien')),
        filtros: {
          'Activos': (f) => f['estado'] == 'activo',
          'Suspendidos': (f) => f['estado'] == 'suspendido',
        },
      );
}

// ───────────────────────── NIVEL 6 ──────────────────────────────────────────

class Pedidos extends StatelessWidget {
  const Pedidos({super.key});
  @override
  Widget build(BuildContext context) => ListaDatos(
        modulo: 'pedidos',
        tabla: 'pedidos',
        titulo: 'Pedidos',
        icono: 'pedidos',
        nombreSingular: 'pedido',
        vacioTexto: 'No hay pedidos.',
        vacioQueHacer: 'Cuando alguien pida en la app, aparece aquí.',
        campos: const [
          CampoDef('folio', 'Folio', obligatorio: true, pista: 'E-1008'),
          CampoDef('cliente_nombre', 'De quién es'),
          CampoDef('total', 'Total', tipo: 'dinero'),
          CampoDef('estado', 'Cómo va', tipo: 'opciones',
              opciones: ['nuevo', 'preparando', 'listo', 'entregado', 'cancelado']),
        ],
        porDefecto: {'estado': 'nuevo', 'total': 0},
        tituloFila: _t('folio'),
        notaFila: _n((f) =>
            '${f['cliente_nombre'] ?? 'Sin nombre'} · ${cuando(f['creado'])}'),
        cifraFila: _c((f) => pesos(f['total'])),
        senalFila: _senal((f) => switch ('${f['estado']}') {
              'nuevo' => ('Nuevo', 'mal'),
              'preparando' => ('Preparando', 'cuidado'),
              'listo' => ('Listo', 'cuidado'),
              'entregado' => ('Entregado', 'bien'),
              'cancelado' => ('Cancelado', 'callado'),
              _ => ('${f['estado']}', 'callado'),
            }),
        filtros: {
          'Nuevos': (f) => f['estado'] == 'nuevo',
          'Preparando': (f) => f['estado'] == 'preparando',
          'Listos': (f) => f['estado'] == 'listo',
          'Entregados': (f) => f['estado'] == 'entregado',
        },
      );
}

class Citas extends StatelessWidget {
  const Citas({super.key});
  @override
  Widget build(BuildContext context) => ListaDatos(
        modulo: 'citas',
        tabla: 'citas',
        titulo: 'Citas y agenda',
        icono: 'citas',
        nombreSingular: 'cita',
        vacioTexto: 'No hay citas agendadas.',
        vacioQueHacer: 'Agenda la primera o espera a que te agenden desde la app.',
        campos: const [
          CampoDef('cliente_nombre', 'Con quién', obligatorio: true),
          CampoDef('servicio', 'Para qué', pista: 'Asesoría'),
          CampoDef('cuando', 'Cuándo', tipo: 'cuando', pista: '2026-12-05 14:30'),
          CampoDef('duracion_min', 'Cuánto dura (minutos)', tipo: 'entero'),
          CampoDef('responsable', 'Quién la atiende'),
          CampoDef('estado', 'Cómo va', tipo: 'opciones',
              opciones: ['agendada', 'atendida', 'cancelada']),
        ],
        porDefecto: {'estado': 'agendada', 'duracion_min': 60},
        tituloFila: _t('cliente_nombre'),
        notaFila: _n((f) =>
            '${f['servicio'] ?? 'Sin servicio'} · ${cuando(f['cuando'])}'),
        senalFila: _senal((f) => switch ('${f['estado']}') {
              'agendada' => ('Agendada', 'cuidado'),
              'atendida' => ('Atendida', 'bien'),
              _ => ('Cancelada', 'callado'),
            }),
        filtros: {
          'Agendadas': (f) => f['estado'] == 'agendada',
          'Atendidas': (f) => f['estado'] == 'atendida',
        },
      );
}

class Caja extends StatelessWidget {
  const Caja({super.key});
  @override
  Widget build(BuildContext context) => ListaDatos(
        modulo: 'caja',
        tabla: 'caja_movimientos',
        titulo: 'Caja y cortes',
        icono: 'caja',
        nombreSingular: 'movimiento',
        nota: 'Lo que entra y lo que sale',
        vacioTexto: 'No hay movimientos de caja.',
        vacioQueHacer: 'Registra el primer ingreso o gasto del día.',
        campos: const [
          CampoDef('concepto', 'De qué se trata', obligatorio: true,
              pista: 'Venta de mostrador'),
          CampoDef('tipo', 'Entra o sale', tipo: 'opciones',
              opciones: ['ingreso', 'egreso']),
          CampoDef('monto', 'Cuánto', tipo: 'dinero'),
          CampoDef('metodo', 'Cómo pagaron', tipo: 'opciones',
              opciones: ['efectivo', 'tarjeta', 'transferencia']),
          CampoDef('quien', 'Quién lo registró'),
        ],
        porDefecto: {'tipo': 'ingreso', 'metodo': 'efectivo', 'monto': 0},
        tituloFila: _t('concepto'),
        notaFila: _n((f) => '${f['metodo'] ?? ''} · ${cuando(f['cuando'])}'),
        cifraFila: _c((f) =>
            '${f['tipo'] == 'egreso' ? '−' : '+'}${pesos(f['monto'])}'),
        senalFila: _senal((f) =>
            f['tipo'] == 'egreso' ? ('Salió', 'mal') : ('Entró', 'bien')),
        filtros: {
          'Entradas': (f) => f['tipo'] == 'ingreso',
          'Salidas': (f) => f['tipo'] == 'egreso',
        },
      );
}

class Inventario extends StatelessWidget {
  const Inventario({super.key});
  @override
  Widget build(BuildContext context) => ListaDatos(
        modulo: 'inventario',
        tabla: 'catalogo',
        titulo: 'Inventario',
        icono: 'inventario',
        nombreSingular: 'producto',
        nota: 'Cuánto te queda de cada cosa',
        vacioTexto: 'No hay nada que contar todavía.',
        vacioQueHacer: 'Agrega productos en Catálogo y aquí llevas su existencia.',
        campos: const [
          CampoDef('nombre', 'Producto', obligatorio: true),
          CampoDef('existencia', 'Cuántos hay', tipo: 'entero'),
          CampoDef('minimo', 'Avísame cuando bajen de', tipo: 'entero'),
          CampoDef('sku', 'Clave interna'),
        ],
        tituloFila: _t('nombre'),
        notaFila: _n((f) {
          final min = (f['minimo'] as num?)?.toInt() ?? 0;
          return min > 0 ? 'Mínimo $min' : 'Sin aviso de mínimo';
        }),
        cifraFila: _c((f) => '${f['existencia'] ?? 0}'),
        senalFila: _senal((f) {
          final ex = (f['existencia'] as num?)?.toInt() ?? 0;
          final min = (f['minimo'] as num?)?.toInt() ?? 0;
          if (ex <= 0) return ('Agotado', 'mal');
          if (min > 0 && ex <= min) return ('Por acabarse', 'cuidado');
          return ('Suficiente', 'bien');
        }),
        filtros: {
          'Por acabarse': (f) {
            final ex = (f['existencia'] as num?)?.toInt() ?? 0;
            final min = (f['minimo'] as num?)?.toInt() ?? 0;
            return min > 0 && ex <= min;
          },
          'Agotados': (f) => ((f['existencia'] as num?)?.toInt() ?? 0) <= 0,
        },
      );
}

class Promociones extends StatelessWidget {
  const Promociones({super.key});
  @override
  Widget build(BuildContext context) => ListaDatos(
        modulo: 'promociones',
        tabla: 'promociones',
        titulo: 'Promociones y premios',
        icono: 'promociones',
        nombreSingular: 'promoción',
        nota: 'Lo que prendas aquí se ve en la app',
        vacioTexto: 'No hay promociones.',
        vacioQueHacer: 'Crea la primera y sale en la app de tus clientes.',
        campos: const [
          CampoDef('nombre', 'Cómo se llama', obligatorio: true,
              pista: '10% en bebidas'),
          CampoDef('tipo', 'De qué tipo', tipo: 'opciones',
              opciones: ['descuento', '2x1', 'envio']),
          CampoDef('valor', 'Cuánto (porcentaje o pesos)', tipo: 'numero'),
          CampoDef('desde', 'Desde', tipo: 'fecha', pista: '2026-12-01'),
          CampoDef('hasta', 'Hasta', tipo: 'fecha', pista: '2026-12-31'),
          CampoDef('activa', 'Se ve en la app', tipo: 'bool'),
        ],
        porDefecto: {'activa': true, 'tipo': 'descuento', 'valor': 0},
        tituloFila: _t('nombre'),
        notaFila: _n((f) =>
            'Del ${cuando(f['desde'], conHora: false)} al ${cuando(f['hasta'], conHora: false)}'),
        senalFila: _senal((f) =>
            f['activa'] == true ? ('En la app', 'bien') : ('Apagada', 'callado')),
        filtros: {
          'Prendidas': (f) => f['activa'] == true,
          'Apagadas': (f) => f['activa'] != true,
        },
      );
}

class Sucursales extends StatelessWidget {
  const Sucursales({super.key});
  @override
  Widget build(BuildContext context) => ListaDatos(
        modulo: 'sucursales',
        tabla: 'sucursales',
        titulo: 'Sucursales',
        icono: 'sucursales',
        nombreSingular: 'sucursal',
        vacioTexto: 'No hay sucursales.',
        vacioQueHacer: 'Agrega la primera con su dirección y teléfono.',
        campos: const [
          CampoDef('nombre', 'Cómo se llama', obligatorio: true),
          CampoDef('direccion', 'Dirección'),
          CampoDef('telefono', 'Teléfono'),
          CampoDef('lat', 'Latitud', tipo: 'numero', pista: '20.6736'),
          CampoDef('lng', 'Longitud', tipo: 'numero', pista: '-103.344'),
          CampoDef('activa', 'Está abierta', tipo: 'bool'),
        ],
        porDefecto: {'activa': true},
        tituloFila: _t('nombre'),
        notaFila: _n((f) => '${f['direccion'] ?? 'Sin dirección'}'),
        senalFila: _senal((f) =>
            f['activa'] == true ? ('Abierta', 'bien') : ('Cerrada', 'callado')),
      );
}

class Contratos extends StatelessWidget {
  const Contratos({super.key});
  @override
  Widget build(BuildContext context) => ListaDatos(
        modulo: 'contratos',
        tabla: 'contratos',
        titulo: 'Contratos y documentos',
        icono: 'contratos',
        nombreSingular: 'contrato',
        vacioTexto: 'No hay contratos.',
        vacioQueHacer: 'Sube el primero o crea uno desde un machote.',
        campos: const [
          CampoDef('nombre', 'Cómo se llama', obligatorio: true),
          CampoDef('cliente_nombre', 'De quién es'),
          CampoDef('estado', 'Cómo va', tipo: 'opciones',
              opciones: ['borrador', 'enviado', 'firmado']),
        ],
        porDefecto: {'estado': 'borrador'},
        tituloFila: _t('nombre'),
        notaFila: _n((f) => '${f['cliente_nombre'] ?? ''}'),
        senalFila: _senal((f) => switch ('${f['estado']}') {
              'firmado' => ('Firmado', 'bien'),
              'enviado' => ('Enviado', 'cuidado'),
              _ => ('Borrador', 'callado'),
            }),
      );
}

class Comisiones extends StatelessWidget {
  const Comisiones({super.key});
  @override
  Widget build(BuildContext context) => ListaDatos(
        modulo: 'comisiones',
        tabla: 'comisiones',
        titulo: 'Red y comisiones',
        icono: 'comisiones',
        nombreSingular: 'comisión',
        vacioTexto: 'No hay comisiones.',
        vacioQueHacer: 'Registra la primera cuando alguien de tu red venda.',
        campos: const [
          CampoDef('persona', 'De quién', obligatorio: true),
          CampoDef('concepto', 'Por qué'),
          CampoDef('monto', 'Cuánto', tipo: 'dinero'),
          CampoDef('periodo', 'De qué periodo', pista: 'dic-2026'),
          CampoDef('estado', 'Cómo va', tipo: 'opciones',
              opciones: ['pendiente', 'pagada']),
        ],
        porDefecto: {'estado': 'pendiente', 'monto': 0},
        tituloFila: _t('persona'),
        notaFila: _n((f) => '${f['concepto'] ?? ''} · ${f['periodo'] ?? ''}'),
        cifraFila: _c((f) => pesos(f['monto'])),
        senalFila: _senal((f) =>
            f['estado'] == 'pagada' ? ('Pagada', 'bien') : ('Pendiente', 'cuidado')),
      );
}

// ───────────────────────── ayudas ───────────────────────────────────────────

String Function(Map<String, dynamic>) _t(String clave) =>
    (f) => '${f[clave] ?? 'Sin nombre'}';

String? Function(Map<String, dynamic>) _n(String Function(Map<String, dynamic>) q) =>
    (f) {
      final s = q(f);
      return s.trim().isEmpty ? null : s;
    };

String? Function(Map<String, dynamic>) _f(String clave) =>
    (f) => f[clave]?.toString();

String? Function(Map<String, dynamic>) _c(String Function(Map<String, dynamic>) q) =>
    (f) => q(f);

Widget? Function(BuildContext, Map<String, dynamic>) _senal(
        (String, String) Function(Map<String, dynamic>) q) =>
    (ctx, f) {
      final (texto, tipo) = q(f);
      return Senal(texto, tipo: tipo);
    };

/// Para los módulos que el rol no alcanza.
Widget noTeToca(String seccion) => NoTeToca(seccion);

/// Un recordatorio de que el panel niega del lado del servidor también.
bool puedeVer(String modulo) => Api.yo.veo(modulo);
