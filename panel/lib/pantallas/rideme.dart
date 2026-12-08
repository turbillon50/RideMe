import 'package:flutter/widgets.dart';

import '../casa/diales.dart';
import '../casa/piezas.dart';
import '../casa/tema.dart';
import '../datos/api.dart';
import 'lista.dart';
import 'piezas_pantalla.dart';

// RideMe sobre el Panel Maestro.
// El dueño: Conductores, Viajes, Pasajeros, Cuotas y cobranza.
// El chofer (su conductor ligado): Mi negocio, Calculadora, Gastos, Mi auto, Mantenimiento.

String _txt(Object? v, [String si = '']) =>
    v == null || '$v'.trim().isEmpty ? si : '$v';

Widget? Function(BuildContext, Map<String, dynamic>) _senal(
        (String, String) Function(Map<String, dynamic>) q) =>
    (ctx, f) {
      final (texto, tipo) = q(f);
      return Senal(texto, tipo: tipo);
    };

double _d(Object? v) => (numero(v) ?? 0).toDouble();

// ═════════════════════════ EL DUEÑO ═════════════════════════

class Conductores extends StatelessWidget {
  const Conductores({super.key});
  @override
  Widget build(BuildContext context) => ListaDatos(
        modulo: 'conductores',
        tabla: 'conductores',
        titulo: 'Conductores',
        icono: 'clientes',
        nombreSingular: 'conductor',
        nota: 'Aprueba, suspende y ve cómo le va a cada uno. Se dan de alta solos en "Quiero manejar".',
        vacioTexto: 'Todavía no hay conductores.',
        vacioQueHacer: 'Cuando alguien entre a "Quiero manejar" en la app, aparece aquí para que lo revises.',
        campos: const [
          CampoDef('nombre', 'Nombre', obligatorio: true),
          CampoDef('telefono', 'Teléfono'),
          CampoDef('estado', 'Puede manejar', tipo: 'opciones',
              opciones: ['por revisar', 'aprobado', 'rechazado', 'suspendido']),
          CampoDef('licencia', 'Número de licencia'),
          CampoDef('licencia_vence', 'La licencia vence', tipo: 'fecha'),
          CampoDef('notas', 'Notas de la revisión', tipo: 'largo',
              pista: 'Qué le falta o por qué se suspendió'),
        ],
        tituloFila: (f) => _txt(f['nombre'], 'Sin nombre'),
        notaFila: (f) {
          final partes = [
            _txt(f['vehiculo']),
            _txt(f['placas']),
            if ((numero(f['viajes']) ?? 0) > 0) '${f['viajes']} viajes',
            if (f['en_linea'] == true) 'en línea',
          ].where((e) => e.isNotEmpty).toList();
          return partes.isEmpty ? null : partes.join(' · ');
        },
        cifraFila: (f) => _d(f['debe']) > 0 ? 'Debe ${pesos(f['debe'])}' : null,
        senalFila: _senal((f) => switch ('${f['estado']}') {
              'aprobado' => ('Aprobado', 'bien'),
              'por revisar' => ('Por revisar', 'cuidado'),
              'rechazado' => ('Rechazado', 'mal'),
              'suspendido' => ('Suspendido', 'mal'),
              _ => ('${f['estado']}', 'callado'),
            }),
        filtros: {
          'Por revisar': (f) => f['estado'] == 'por revisar',
          'Aprobados': (f) => f['estado'] == 'aprobado',
          'En línea': (f) => f['en_linea'] == true,
          'Deben': (f) => _d(f['debe']) > 0,
          'Suspendidos': (f) => f['estado'] == 'suspendido',
        },
        accionesFila: (ctx, f, refresca) => [
          _NegocioDe(conductorId: '${f['id']}'),
          if (Api.yo.puedo('accesos', 'crear')) _AccesoChofer(conductorId: '${f['id']}'),
        ],
      );
}

class Viajes extends StatelessWidget {
  const Viajes({super.key});
  @override
  Widget build(BuildContext context) => ListaDatos(
        modulo: 'viajes',
        tabla: 'viajes',
        titulo: Api.yo.quienSoy?['conductor'] == true ? 'Mis viajes' : 'Viajes',
        icono: 'pedidos',
        nombreSingular: 'viaje',
        nota: 'Los viajes nacen en la app. Desde aquí solo se cancela uno que se quedó atorado.',
        vacioTexto: 'Todavía no hay viajes.',
        vacioQueHacer: 'En cuanto alguien pida un viaje en la app, aparece aquí.',
        campos: const [
          CampoDef('estado', 'Cómo va', tipo: 'opciones', opciones: [
            'buscando', 'negociando', 'aceptado', 'en camino', 'llegó', 'en viaje',
            'terminado', 'cancelado'
          ]),
          CampoDef('motivo_cancelacion', 'Por qué se canceló', tipo: 'largo'),
        ],
        tituloFila: (f) => '${_txt(f['origen'], 'Origen')}  →  ${_txt(f['destino'], 'Destino')}',
        notaFila: (f) => [
          _txt(f['pasajero']),
          if (_txt(f['conductor']).isNotEmpty) 'con ${f['conductor']}',
          cuando(f['creado']),
        ].where((e) => e.isNotEmpty).join(' · '),
        cifraFila: (f) => pesos(f['precio']),
        senalFila: _senal((f) => switch ('${f['estado']}') {
              'terminado' => ('Terminado', 'bien'),
              'cancelado' => ('Cancelado', 'mal'),
              'buscando' || 'negociando' => ('${f['estado']}', 'cuidado'),
              _ => ('${f['estado']}', 'callado'),
            }),
        filtros: {
          'En curso': (f) => const ['aceptado', 'en camino', 'llegó', 'en viaje'].contains(f['estado']),
          'Sin conductor': (f) => const ['buscando', 'negociando'].contains(f['estado']),
          'Terminados': (f) => f['estado'] == 'terminado',
          'Cancelados': (f) => f['estado'] == 'cancelado',
        },
      );
}

class Pasajeros extends StatelessWidget {
  const Pasajeros({super.key});
  @override
  Widget build(BuildContext context) => ListaDatos(
        modulo: 'pasajeros',
        tabla: 'pasajeros',
        titulo: 'Pasajeros',
        icono: 'perfil',
        nombreSingular: 'pasajero',
        nota: 'Quién usa la app. Se registran solos al pedir su primer viaje.',
        vacioTexto: 'Todavía no hay pasajeros.',
        vacioQueHacer: 'En cuanto alguien se registre en la app, aparece aquí.',
        campos: const [
          CampoDef('nombre', 'Nombre', obligatorio: true),
          CampoDef('telefono', 'Teléfono'),
          CampoDef('estado', 'Puede pedir viajes', tipo: 'opciones',
              opciones: ['activo', 'suspendido']),
        ],
        tituloFila: (f) => _txt(f['nombre'], 'Sin nombre'),
        notaFila: (f) => [
          _txt(f['telefono']),
          '${f['viajes'] ?? 0} viajes',
          if ((numero(f['cancelados']) ?? 0) > 0) '${f['cancelados']} cancelados',
          if (f['ultimo_viaje'] != null) 'último ${hace(f['ultimo_viaje'])}',
        ].where((e) => e.isNotEmpty).join(' · '),
        senalFila: _senal((f) => f['estado'] == 'suspendido'
            ? ('Suspendido', 'mal')
            : ('Activo', 'bien')),
        filtros: {
          'Activos': (f) => f['estado'] == 'activo',
          'Cancelan mucho': (f) => (numero(f['cancelados']) ?? 0) >= 3,
          'Suspendidos': (f) => f['estado'] == 'suspendido',
        },
      );
}

class Cuotas extends StatelessWidget {
  const Cuotas({super.key});
  @override
  Widget build(BuildContext context) {
    final chofer = Api.yo.quienSoy?['conductor'] == true;
    return ListaDatos(
      modulo: 'cuotas',
      tabla: 'cuotas',
      titulo: chofer ? 'Mi cuenta con RideMe' : 'Cuotas y cobranza',
      icono: 'caja',
      nombreSingular: 'cargo',
      nota: chofer
          ? 'Tu cuota semanal y lo de cada servicio. Se paga desde la app en "Mi cuenta".'
          : 'La cuota semanal y la de cada servicio de cada conductor. Marca pagado lo que te pagan en efectivo o transferencia.',
      vacioTexto: chofer ? 'No tienes cargos.' : 'Todavía no hay cargos.',
      vacioQueHacer: 'Los cargos se generan solos: la cuota de cada semana y la de cada viaje terminado.',
      campos: const [
        CampoDef('estado', 'Cómo está', tipo: 'opciones',
            opciones: ['pendiente', 'pagado', 'condonado']),
        CampoDef('referencia', 'Referencia del pago',
            pista: 'Transferencia 1234, efectivo con Jorge…'),
      ],
      tituloFila: (f) => _txt(f['concepto'], 'Cargo'),
      notaFila: (f) => [
        if (!chofer) _txt(f['conductor']),
        cuando(f['creado'], conHora: false),
        _txt(f['referencia']),
      ].where((e) => e.isNotEmpty).join(' · '),
      cifraFila: (f) => pesos(f['monto']),
      senalFila: _senal((f) => switch ('${f['estado']}') {
            'pagado' => ('Pagado', 'bien'),
            'condonado' => ('Condonado', 'callado'),
            _ => ('Pendiente', 'cuidado'),
          }),
      filtros: {
        'Pendientes': (f) => f['estado'] == 'pendiente',
        'Pagados': (f) => f['estado'] == 'pagado',
        'Semanales': (f) => f['tipo'] == 'semanal',
        'Por servicio': (f) => f['tipo'] != 'semanal',
      },
    );
  }
}

/// El negocio de un chofer, visto por el dueño (entrelazado).
class _NegocioDe extends StatefulWidget {
  final String conductorId;
  const _NegocioDe({required this.conductorId});
  @override
  State<_NegocioDe> createState() => _NegocioDeState();
}

class _NegocioDeState extends State<_NegocioDe> {
  Map<String, dynamic>? _n;
  bool _cargando = false;
  String? _error;

  Future<void> _trae() async {
    setState(() => _cargando = true);
    try {
      final r = await Api.yo.get('/rideme/negocio-de', {'conductor': widget.conductorId});
      if (mounted) setState(() { _n = r; _cargando = false; });
    } on ErrorDeCasa catch (e) {
      if (mounted) setState(() { _error = e.mensaje; _cargando = false; });
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_error != null) return Recado(_error!, tipo: 'mal');
    if (_n == null) {
      return Boton('Ver cómo le va', icono: 'reportes', secundario: true,
          tono: Tono.callado, cargando: _cargando, alTocar: _trae);
    }
    final s = (_n!['semana'] as Map).cast<String, dynamic>();
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Dato('Esta semana', '${s['viajes']} viajes · cobró ${pesos(s['cobrado'])}'),
      Dato('A RideMe', pesos(s['rideme'])),
      Dato('Sus gastos', pesos(_d(s['gastos']) + _d(s['auto']))),
      Dato('Le queda', pesos(s['neto'])),
      Dato('Debe en total', pesos((_n!['debe'] as Map)['monto'])),
    ]);
  }
}

/// Le da al chofer su propio panel de negocio con una clave temporal.
class _AccesoChofer extends StatefulWidget {
  final String conductorId;
  const _AccesoChofer({required this.conductorId});
  @override
  State<_AccesoChofer> createState() => _AccesoChoferState();
}

class _AccesoChoferState extends State<_AccesoChofer> {
  Map<String, dynamic>? _r;
  bool _cargando = false;
  String? _error;

  Future<void> _da() async {
    setState(() { _cargando = true; _error = null; });
    try {
      final r = await Api.yo.post('/rideme/acceso-chofer', {'conductor_id': widget.conductorId});
      if (mounted) setState(() { _r = r; _cargando = false; });
    } on ErrorDeCasa catch (e) {
      if (mounted) setState(() { _error = e.mensaje; _cargando = false; });
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_r != null) {
      return Recado(
          'Pásale esto a ${_r!['nombre']}: entra con su correo ${_r!['correo']} y la clave ${_r!['clave']}. La cambia en Mi perfil.',
          tipo: 'bien');
    }
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      if (_error != null) Recado(_error!, tipo: 'mal'),
      Boton('Darle su panel de negocio', icono: 'candado', secundario: true,
          tono: Tono.callado, cargando: _cargando, alTocar: _da),
    ]);
  }
}

// ═════════════════════════ EL CHOFER ═════════════════════════

class Gastos extends StatelessWidget {
  const Gastos({super.key});
  @override
  Widget build(BuildContext context) => ListaDatos(
        modulo: 'gastos',
        tabla: 'chofer_gastos',
        titulo: 'Mis gastos',
        icono: 'tarjeta',
        nombreSingular: 'gasto',
        nota: 'Gasolina, lavado, comida, casetas. Sube la foto del ticket si quieres.',
        vacioTexto: 'No has anotado gastos.',
        vacioQueHacer: 'Anota la gasolina de hoy y tus números de la semana salen completos.',
        campos: const [
          CampoDef('fecha', 'Cuándo', tipo: 'fecha', obligatorio: true),
          CampoDef('categoria', 'De qué', tipo: 'opciones', opciones: [
            'gasolina', 'lavado', 'comida', 'casetas', 'estacionamiento', 'celular', 'multas', 'otro'
          ]),
          CampoDef('concepto', 'Qué fue', obligatorio: true, pista: 'Gasolina Pemex Altabrisa'),
          CampoDef('monto', 'Cuánto', tipo: 'dinero', obligatorio: true),
          CampoDef('foto', 'Foto del ticket', tipo: 'foto'),
          CampoDef('notas', 'Notas', tipo: 'largo'),
        ],
        porDefecto: {'categoria': 'gasolina', 'fecha': _hoy()},
        tituloFila: (f) => _txt(f['concepto'], 'Gasto'),
        notaFila: (f) => '${_txt(f['categoria'])} · ${cuando(f['fecha'], conHora: false)}',
        cifraFila: (f) => pesos(f['monto']),
        fotoFila: (f) => f['foto']?.toString(),
        filtros: {
          'Gasolina': (f) => f['categoria'] == 'gasolina',
          'Esta semana': (f) => _estaSemana(f['fecha']),
        },
      );
}

class MiAuto extends StatelessWidget {
  const MiAuto({super.key});
  @override
  Widget build(BuildContext context) => ListaDatos(
        modulo: 'mi_auto',
        tabla: 'chofer_autos',
        titulo: 'Mi auto',
        icono: 'donde',
        nombreSingular: 'auto',
        nota: 'Si es tuyo, lo rentas o lo estás pagando. Con esto salen tus números reales.',
        vacioTexto: 'No has registrado tu auto.',
        vacioQueHacer: 'Regístralo: lo que pagas de renta o crédito, el seguro y cuánto rinde.',
        campos: const [
          CampoDef('vehiculo', 'Auto', obligatorio: true, pista: 'Nissan Versa 2022'),
          CampoDef('tenencia', 'Es', tipo: 'opciones', opciones: ['propio', 'credito', 'renta'],
              ayuda: 'propio, lo estás pagando a crédito, o lo rentas'),
          CampoDef('pago_monto', 'Pago de renta o crédito', tipo: 'dinero'),
          CampoDef('pago_frecuencia', 'Cada cuándo pagas', tipo: 'opciones',
              opciones: ['semanal', 'quincenal', 'mensual']),
          CampoDef('proximo_pago', 'Próximo pago', tipo: 'fecha'),
          CampoDef('pagos_restantes', 'Pagos que faltan', tipo: 'entero'),
          CampoDef('aseguradora', 'Aseguradora'),
          CampoDef('seguro_costo', 'Costo del seguro al año', tipo: 'dinero'),
          CampoDef('seguro_vence', 'El seguro vence', tipo: 'fecha'),
          CampoDef('verificacion_vence', 'Toca verificación', tipo: 'fecha'),
          CampoDef('tenencia_vence', 'Tenencia o refrendo', tipo: 'fecha'),
          CampoDef('km_actual', 'Kilometraje de hoy', tipo: 'entero'),
          CampoDef('rendimiento_km_l', 'Cuántos km hace por litro', tipo: 'numero'),
          CampoDef('precio_gasolina', 'Precio del litro', tipo: 'dinero'),
          CampoDef('foto', 'Foto', tipo: 'foto'),
          CampoDef('notas', 'Notas', tipo: 'largo'),
        ],
        porDefecto: {'tenencia': 'propio', 'pago_frecuencia': 'semanal',
            'rendimiento_km_l': 14, 'precio_gasolina': 24.5},
        tituloFila: (f) => _txt(f['vehiculo'], 'Mi auto'),
        notaFila: (f) => [
          switch ('${f['tenencia']}') { 'renta' => 'Rentado', 'credito' => 'A crédito', _ => 'Propio' },
          if (f['proximo_pago'] != null) 'paga el ${cuando(f['proximo_pago'], conHora: false)}',
          if (f['km_actual'] != null) '${f['km_actual']} km',
        ].join(' · '),
        cifraFila: (f) => f['tenencia'] == 'propio' ? null : pesos(f['pago_monto']),
        fotoFila: (f) => f['foto']?.toString(),
      );
}

class Mantenimiento extends StatelessWidget {
  const Mantenimiento({super.key});
  @override
  Widget build(BuildContext context) => ListaDatos(
        modulo: 'mantenimiento',
        tabla: 'chofer_mantenimientos',
        titulo: 'Mantenimiento',
        icono: 'lapiz',
        nombreSingular: 'servicio',
        nota: 'Afinación, aceite, llantas, frenos. Anota cuándo toca el siguiente y te lo recordamos.',
        vacioTexto: 'No has anotado servicios.',
        vacioQueHacer: 'Anota el último cambio de aceite y a qué kilometraje toca el siguiente.',
        campos: const [
          CampoDef('fecha', 'Cuándo', tipo: 'fecha', obligatorio: true),
          CampoDef('servicio', 'Qué se le hizo', obligatorio: true, pista: 'Cambio de aceite'),
          CampoDef('km', 'Kilometraje', tipo: 'entero'),
          CampoDef('costo', 'Cuánto costó', tipo: 'dinero'),
          CampoDef('taller', 'Taller'),
          CampoDef('proximo_km', 'El siguiente a los km', tipo: 'entero'),
          CampoDef('proxima_fecha', 'El siguiente en la fecha', tipo: 'fecha'),
          CampoDef('foto', 'Foto de la nota', tipo: 'foto'),
          CampoDef('notas', 'Notas', tipo: 'largo'),
        ],
        porDefecto: {'fecha': _hoy()},
        tituloFila: (f) => _txt(f['servicio'], 'Servicio'),
        notaFila: (f) => [
          cuando(f['fecha'], conHora: false),
          if (f['km'] != null) '${f['km']} km',
          _txt(f['taller']),
        ].where((e) => e.isNotEmpty).join(' · '),
        cifraFila: (f) => pesos(f['costo']),
        fotoFila: (f) => f['foto']?.toString(),
      );
}

/// Mi negocio: cuánto entró, cuánto se fue y cuánto me queda.
class MiNegocio extends StatefulWidget {
  const MiNegocio({super.key});
  @override
  State<MiNegocio> createState() => _MiNegocioState();
}

class _MiNegocioState extends State<MiNegocio> {
  Map<String, dynamic>? _n;
  String? _error;
  bool _mes = false;

  @override
  void initState() {
    super.initState();
    _trae();
  }

  Future<void> _trae() async {
    setState(() => _error = null);
    try {
      final r = await Api.yo.get('/rideme/mi-negocio');
      if (mounted) setState(() => _n = r);
    } on ErrorDeCasa catch (e) {
      if (mounted) setState(() => _error = e.mensaje);
    }
  }

  @override
  Widget build(BuildContext context) {
    final p = Casa.de(context).paleta;
    final n = _n;
    final per = n == null ? null : (n[_mes ? 'mes' : 'semana'] as Map).cast<String, dynamic>();
    return Cuerpo(children: [
      TituloSeccion('Mi negocio', icono: 'reportes',
          nota: 'Lo que entra, lo que se va y lo que te queda de verdad',
          acciones: [BotonIcono('refrescar', paraLectores: 'Volver a cargar', alTocar: _trae)]),
      const SizedBox(height: Diales.aire),
      if (_error != null)
        Recado(_error!, tipo: 'mal')
      else if (n == null || per == null)
        const SiluetaLista(cuantos: 5)
      else ...[
        Wrap(spacing: 8, children: [
          Pastilla('Esta semana', activa: !_mes, alTocar: () => setState(() => _mes = false)),
          Pastilla('Este mes', activa: _mes, alTocar: () => setState(() => _mes = true)),
        ]),
        const SizedBox(height: Diales.aireChico),
        Bloque(titulo: 'Te queda', icono: 'caja', children: [
          Text(pesos(per['neto']), style: Letra.cifra(p).copyWith(
              color: _d(per['neto']) < 0 ? p.mal : p.texto)),
          const SizedBox(height: 4),
          Text(
              per['viajes'] == 0
                  ? 'Todavía no tienes viajes terminados en este periodo.'
                  : '${per['viajes']} viajes · ${per['km']} km · ${per['horas']} h manejando · ${pesos(per['por_viaje'])} limpios por viaje',
              style: Letra.nota(p)),
          const SizedBox(height: Diales.aire),
          _Barra('Cobraste', _d(per['cobrado']), _d(per['cobrado']), p.bien),
          _Barra('RideMe', _d(per['rideme']), _d(per['cobrado']), p.acento2),
          _Barra('Gasolina', _d(per['gasolina']), _d(per['cobrado']), p.cuidado),
          _Barra('Otros gastos', _d(per['gastos']) - _d(per['gasolina']), _d(per['cobrado']), p.cuidado),
          _Barra('Auto y seguro', _d(per['auto']), _d(per['cobrado']), p.mal),
        ]),
        const SizedBox(height: Diales.aireChico),
        Bloque(titulo: 'Tu cuenta con RideMe', icono: 'tarjeta', children: [
          Dato('Debes', pesos((n['debe'] as Map)['monto'])),
          Dato('Cuota', '${pesos((n['cuotas'] as Map)['semanal'])} por semana y ${pesos((n['cuotas'] as Map)['servicio'])} por servicio'),
        ]),
        const SizedBox(height: Diales.aireChico),
        Bloque(titulo: 'Lo que viene', icono: 'reloj', children: [
          if (n['auto'] == null)
            Text('Registra tu auto en "Mi auto" para ver pagos, seguro y verificación.', style: Letra.chico(p))
          else if ((n['proximos'] as List).isEmpty)
            Text('Nada pendiente. Anota fechas en "Mi auto" y "Mantenimiento" para que te avisemos.', style: Letra.chico(p))
          else
            for (final x in (n['proximos'] as List).cast<Map>())
              Dato(
                x['cuando'] != null ? cuando(x['cuando'], conHora: false) : 'a los ${x['km']} km',
                [
                  '${x['que']}',
                  if (x['monto'] != null) pesos(x['monto']),
                  if (x['faltan_km'] != null) 'faltan ${x['faltan_km']} km',
                ].join(' · '),
              ),
        ]),
      ],
    ]);
  }
}

class _Barra extends StatelessWidget {
  final String etiqueta;
  final double valor;
  final double maximo;
  final Color color;
  const _Barra(this.etiqueta, this.valor, this.maximo, this.color);
  @override
  Widget build(BuildContext context) {
    final p = Casa.de(context).paleta;
    final f = maximo <= 0 ? 0.0 : (valor / maximo).clamp(0.0, 1.0);
    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: Row(children: [
        SizedBox(width: 108, child: Text(etiqueta, style: Letra.nota(p))),
        Expanded(
          child: LayoutBuilder(builder: (c, k) => Stack(children: [
                Container(height: 6, decoration: BoxDecoration(
                    color: p.linea, borderRadius: BorderRadius.circular(3))),
                AnimatedContainer(
                    duration: const Duration(milliseconds: 420),
                    curve: Curves.easeOutCubic,
                    height: 6,
                    width: k.maxWidth * f,
                    decoration: BoxDecoration(color: color, borderRadius: BorderRadius.circular(3))),
              ])),
        ),
        const SizedBox(width: 10),
        SizedBox(width: 86, child: Text(pesos(valor), textAlign: TextAlign.right,
            style: Letra.chico(p).copyWith(color: p.texto, fontWeight: FontWeight.w700))),
      ]),
    );
  }
}

/// Calculadora: ¿cuánto me queda de un viaje? ¿cuánto tengo que manejar para mi meta?
class Calculadora extends StatefulWidget {
  const Calculadora({super.key});
  @override
  State<Calculadora> createState() => _CalculadoraState();
}

class _CalculadoraState extends State<Calculadora> {
  final _tarifa = TextEditingController(text: '90');
  final _km = TextEditingController(text: '8');
  final _rinde = TextEditingController(text: '14');
  final _litro = TextEditingController(text: '24.5');
  final _auto = TextEditingController(text: '0');
  final _otros = TextEditingController(text: '300');
  final _meta = TextEditingController(text: '5000');
  final _viajesDia = TextEditingController(text: '12');
  double _cuotaSemanal = 200, _cuotaServicio = 10;

  @override
  void initState() {
    super.initState();
    Api.yo.get('/rideme/mi-negocio').then((n) {
      if (!mounted) return;
      final a = n['auto'] as Map?;
      final c = n['cuotas'] as Map?;
      setState(() {
        if (c != null) {
          _cuotaSemanal = _d(c['semanal']);
          _cuotaServicio = _d(c['servicio']);
        }
        if (a != null) {
          _rinde.text = '${a['rendimiento']}';
          _litro.text = '${a['gasolina']}';
          _auto.text = '${_d(a['pago_semana']) + _d(a['seguro_semana'])}';
        }
        final s = (n['semana'] as Map?)?.cast<String, dynamic>();
        if (s != null && (numero(s['viajes']) ?? 0) > 0) {
          _tarifa.text = (_d(s['cobrado']) / _d(s['viajes'])).toStringAsFixed(0);
          if (_d(s['km']) > 0) _km.text = (_d(s['km']) / _d(s['viajes'])).toStringAsFixed(1);
        }
      });
    }).catchError((_) {});
  }

  double _v(TextEditingController c) => double.tryParse(c.text.replaceAll(',', '').trim()) ?? 0;

  @override
  Widget build(BuildContext context) {
    final p = Casa.de(context).paleta;
    final tarifa = _v(_tarifa), km = _v(_km), rinde = _v(_rinde) <= 0 ? 1 : _v(_rinde);
    final gasViaje = km / rinde * _v(_litro);
    final limpioViaje = tarifa - _cuotaServicio - gasViaje;
    final fijosSemana = _cuotaSemanal + _v(_auto) + _v(_otros);
    final viajesMeta = limpioViaje <= 0 ? null : ((_v(_meta) + fijosSemana) / limpioViaje).ceil();
    final semanaNormal = _v(_viajesDia) * 6 * limpioViaje - fijosSemana;
    void re(String _) => setState(() {});

    Widget campo(String e, TextEditingController c, [String? pista]) => SizedBox(
        width: 170,
        child: Campo(etiqueta: e, control: c, pista: pista,
            tipo: const TextInputType.numberWithOptions(decimal: true), alCambiar: re));

    return Cuerpo(anchoMaximo: 920, children: [
      const TituloSeccion('Calculadora', icono: 'caja',
          nota: 'Cuánto te queda de cada viaje y cuánto tienes que manejar para tu meta'),
      const SizedBox(height: Diales.aire),
      Bloque(titulo: 'Un viaje', icono: 'pedidos', children: [
        Wrap(spacing: 12, runSpacing: 12, children: [
          campo('Lo que cobras', _tarifa, '90'),
          campo('Kilómetros', _km, '8'),
          campo('Km por litro', _rinde, '14'),
          campo('Precio del litro', _litro, '24.5'),
        ]),
        const SizedBox(height: Diales.aire),
        Dato('Gasolina', pesos(gasViaje)),
        Dato('A RideMe', pesos(_cuotaServicio)),
        Dato('Te queda', pesos(limpioViaje),
            extra: Text(pesos(limpioViaje), style: Letra.cifra(p).copyWith(
                color: limpioViaje < 0 ? p.mal : p.texto))),
        if (tarifa > 0)
          Text('De cada peso que cobras te quedan ${(limpioViaje / tarifa * 100).clamp(-999, 100).toStringAsFixed(0)} centavos, antes de tus fijos.',
              style: Letra.nota(p)),
      ]),
      const SizedBox(height: Diales.aireChico),
      Bloque(titulo: 'Tu semana', icono: 'reportes', children: [
        Wrap(spacing: 12, runSpacing: 12, children: [
          campo('Auto y seguro por semana', _auto, '1500'),
          campo('Otros fijos por semana', _otros, 'celular, lavado'),
          campo('Quieres ganar limpio', _meta, '5000'),
          campo('Viajes por día', _viajesDia, '12'),
        ]),
        const SizedBox(height: Diales.aire),
        Dato('Fijos', '${pesos(fijosSemana)} (incluye ${pesos(_cuotaSemanal)} de cuota semanal)'),
        Dato('Para tu meta',
            viajesMeta == null ? 'Con esta tarifa no sale: cada viaje te cuesta.' : '$viajesMeta viajes a la semana, unos ${(viajesMeta / 6).ceil()} por día en 6 días'),
        Dato('Con tu ritmo', '${_v(_viajesDia).toStringAsFixed(0)} viajes al día te dejan ${pesos(semanaNormal)} limpios a la semana'),
      ]),
    ]);
  }
}

String _hoy() {
  final d = DateTime.now();
  return '${d.year}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';
}

bool _estaSemana(Object? v) {
  final d = DateTime.tryParse('$v');
  if (d == null) return false;
  final hoy = DateTime.now();
  final lunes = DateTime(hoy.year, hoy.month, hoy.day).subtract(Duration(days: hoy.weekday - 1));
  return !d.isBefore(lunes);
}
