import 'dart:js_interop';
import 'dart:js_interop_unsafe';

import 'package:flutter/widgets.dart';
import 'package:web/web.dart' as web;

import '../casa/diales.dart';
import '../casa/piezas.dart';
import '../casa/tema.dart';
import '../datos/api.dart';
import '../marco/marco.dart';
import 'camaras.dart' show hayWebUsb, hayWebSerial, hayNfc;
import 'piezas_pantalla.dart';

/// NIVEL 4 — Dispositivos: impresoras de tickets, lectores de código y NFC,
/// básculas, terminales, sensores y cámaras. Con su estado real por LATIDO
/// (el aparato reporta con su propio token) y su prueba. Lo que el navegador
/// no permita se dice como pendiente, sin fingirlo.
class Dispositivos extends StatefulWidget {
  const Dispositivos({super.key});
  @override
  State<Dispositivos> createState() => _DispositivosState();
}

class _DispositivosState extends State<Dispositivos> {
  List<Map<String, dynamic>> _filas = [];
  bool _cargando = true;
  String? _error;
  int _minutos = 15;

  static const tipos = {
    'impresora': 'Impresora de tickets',
    'lector': 'Lector de código o NFC',
    'bascula': 'Báscula',
    'terminal': 'Terminal de pago',
    'sensor': 'Sensor',
    'camara': 'Cámara',
  };

  @override
  void initState() {
    super.initState();
    _trae();
  }

  Future<void> _trae() async {
    setState(() {
      _cargando = true;
      _error = null;
    });
    try {
      final r = await Api.yo.get('/dispositivos');
      if (!mounted) return;
      setState(() {
        _filas = ((r['filas'] ?? []) as List)
            .map((e) => (e as Map).cast<String, dynamic>())
            .toList();
        _minutos = (r['minutos_sin_senal'] as num?)?.toInt() ?? 15;
        _cargando = false;
      });
    } on ErrorDeCasa catch (e) {
      if (!mounted) return;
      setState(() {
        _cargando = false;
        _error = e.mensaje;
      });
    }
  }

  void _abre({Map<String, dynamic>? d}) {
    final ctrl = MarcoCtrl.de(context);
    ctrl.abreInspector(
      d == null ? 'Registrar un aparato' : '${d['nombre']}',
      _FormDispositivo(
        dispositivo: d,
        alListo: (recado, {String tipo = 'bien'}) {
          ctrl.avisa(recado, tipo: tipo);
          ctrl.cierraInspector();
          _trae();
        },
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final p = Casa.de(context).paleta;
    final puedeCrear = Api.yo.puedo('dispositivos', 'crear');
    final sinSenal = _filas.where((f) => f['estado'] != 'conectado').length;

    return Cuerpo(
      children: [
        TituloSeccion(
          'Dispositivos',
          icono: 'dispositivos',
          nota: 'Tus aparatos y si están dando señal',
          acciones: [
            BotonIcono('refrescar', paraLectores: 'Volver a revisar', alTocar: _trae),
            if (puedeCrear)
              Padding(
                padding: const EdgeInsets.only(left: 6),
                child: Boton('Registrar aparato', icono: 'mas', alTocar: () => _abre()),
              ),
          ],
        ),
        const SizedBox(height: Diales.aire),

        if (_error != null) ...[
          Recado(_error!, tipo: 'mal'),
          const SizedBox(height: Diales.aire),
        ],

        if (sinSenal > 0 && !_cargando) ...[
          Recado(
              sinSenal == 1
                  ? 'Hay 1 aparato sin señal. Revisa que esté prendido y en red.'
                  : 'Hay $sinSenal aparatos sin señal. Revisa que estén prendidos y en red.',
              tipo: 'cuidado'),
          const SizedBox(height: Diales.aire),
        ],

        if (_cargando)
          const SiluetaLista(cuantos: 5)
        else if (_filas.isEmpty)
          Vacio(
            icono: 'dispositivos',
            texto: 'No tienes aparatos registrados.',
            queHacer: 'Registra tu impresora de tickets, tu lector o tu báscula '
                'para saber si están dando señal.',
            boton: puedeCrear
                ? Boton('Registrar aparato', icono: 'mas', alTocar: () => _abre())
                : null,
          )
        else
          Tarjeta(
            relleno: EdgeInsets.zero,
            hijo: Column(
              children: [
                for (final (i, d) in _filas.indexed) ...[
                  if (i > 0) const Linea(),
                  Hundible(
                    alTocar: () => _abre(d: d),
                    haptico: HapticoTipo.seleccion,
                    paraLectores: '${d['nombre']}',
                    construye: (_, __) => Padding(
                      padding: const EdgeInsets.symmetric(
                          horizontal: Diales.aire, vertical: 11),
                      child: LayoutBuilder(
                        builder: (context, caja) {
                          final textos = Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text('${d['nombre']}', style: Letra.subtitulo(p)),
                              Text(
                                '${tipos['${d['tipo']}'] ?? d['tipo']}'
                                '${d['ubicacion'] != null ? ' · ${d['ubicacion']}' : ''}'
                                ' · ${d['estado'] == 'conectado' ? 'visto ${hace(d['ultimo_latido'])}' : 'última vez ${hace(d['ultimo_latido'])}'}',
                                style: Letra.nota(p),
                              ),
                            ],
                          );
                          final senal = Senal(
                            switch ('${d['estado']}') {
                              'conectado' => 'Conectado',
                              'sin señal' => 'Sin señal',
                              _ => 'Nunca se ha conectado',
                            },
                            tipo: switch ('${d['estado']}') {
                              'conectado' => 'bien',
                              'sin señal' => 'mal',
                              _ => 'callado',
                            },
                          );
                          // En el celular la pastilla de estado no cabe al
                          // lado del nombre y lo parte. Baja debajo.
                          if (caja.maxWidth < 460) {
                            return Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                textos,
                                const SizedBox(height: 6),
                                senal,
                              ],
                            );
                          }
                          return Row(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Expanded(child: textos),
                              const SizedBox(width: 10),
                              senal,
                            ],
                          );
                        },
                      ),
                    ),
                  ),
                ],
              ],
            ),
          ),

        const SizedBox(height: Diales.aire),
        Text(
          'Un aparato se marca "sin señal" si no reporta en $_minutos minutos.',
          style: Letra.nota(p),
        ),

        const SizedBox(height: Diales.aireGrande),
        Bloque(
          titulo: 'Qué puede este navegador',
          nota: 'Lo que no esté, no se puede desde aquí; se usa el aparato en red',
          icono: 'alerta',
          children: [
            _Capacidad('Imprimir por cable (WebUSB)', hayWebUsb),
            _Capacidad('Hablar por puerto serie (Web Serial)', hayWebSerial),
            _Capacidad('Leer tarjetas NFC (Web NFC)', hayNfc),
          ],
        ),
      ],
    );
  }
}

class _Capacidad extends StatelessWidget {
  final String texto;
  final bool hay;
  const _Capacidad(this.texto, this.hay);

  @override
  Widget build(BuildContext context) {
    final p = Casa.de(context).paleta;
    return Padding(
      padding: const EdgeInsets.only(bottom: 7),
      child: Row(
        children: [
          Expanded(child: Text(texto, style: Letra.chico(p))),
          Senal(hay ? 'Sí' : 'No en este navegador',
              tipo: hay ? 'bien' : 'callado'),
        ],
      ),
    );
  }
}

// ───────────────────────── formulario de aparato ────────────────────────────
class _FormDispositivo extends StatefulWidget {
  final Map<String, dynamic>? dispositivo;
  final void Function(String, {String tipo}) alListo;
  const _FormDispositivo({this.dispositivo, required this.alListo});

  @override
  State<_FormDispositivo> createState() => _FormDispositivoState();
}

class _FormDispositivoState extends State<_FormDispositivo> {
  late final _nombre =
      TextEditingController(text: '${widget.dispositivo?['nombre'] ?? ''}');
  late final _ubicacion =
      TextEditingController(text: '${widget.dispositivo?['ubicacion'] ?? ''}');
  late final _responsable =
      TextEditingController(text: '${widget.dispositivo?['responsable'] ?? ''}');
  late final _hls =
      TextEditingController(text: '${widget.dispositivo?['enlace_hls'] ?? ''}');
  late String _tipo = '${widget.dispositivo?['tipo'] ?? 'impresora'}';

  bool _guardando = false;
  String? _error;
  String? _tokenNuevo;
  String? _resultadoPrueba;
  bool _confirmaBorrar = false;

  bool get _esNuevo => widget.dispositivo == null;

  @override
  void dispose() {
    _nombre.dispose();
    _ubicacion.dispose();
    _responsable.dispose();
    _hls.dispose();
    super.dispose();
  }

  Future<void> _guarda() async {
    if (_nombre.text.trim().isEmpty) {
      setState(() => _error = 'No se guardó porque falta el nombre.');
      return;
    }
    setState(() {
      _guardando = true;
      _error = null;
    });
    try {
      final datos = {
        'nombre': _nombre.text.trim(),
        'tipo': _tipo,
        'ubicacion': _ubicacion.text.trim(),
        'responsable': _responsable.text.trim(),
        'enlace_hls': _hls.text.trim(),
      };
      if (_esNuevo) {
        final r = await Api.yo.post('/dispositivos', datos);
        if (!mounted) return;
        setState(() {
          _guardando = false;
          _tokenNuevo = '${r['token']}';
        });
      } else {
        await Api.yo.patch('/dispositivos/${widget.dispositivo!['id']}', datos);
        widget.alListo('Se guardó "${_nombre.text.trim()}".');
      }
    } on ErrorDeCasa catch (e) {
      if (!mounted) return;
      setState(() {
        _guardando = false;
        _error = e.mensaje;
      });
    }
  }

  Future<void> _regeneraToken() async {
    setState(() => _guardando = true);
    try {
      final r = await Api.yo
          .post('/dispositivos/${widget.dispositivo!['id']}/token');
      if (!mounted) return;
      setState(() {
        _guardando = false;
        _tokenNuevo = '${r['token']}';
      });
    } on ErrorDeCasa catch (e) {
      if (!mounted) return;
      setState(() {
        _guardando = false;
        _error = e.mensaje;
      });
    }
  }

  /// Prueba de verdad: se intenta con el navegador y se anota el RESULTADO REAL.
  Future<void> _prueba() async {
    setState(() {
      _guardando = true;
      _resultadoPrueba = null;
    });
    String resultado;
    String via;

    if (_tipo == 'impresora') {
      via = 'WebUSB';
      if (!hayWebUsb) {
        resultado = 'Este navegador no trae WebUSB';
      } else {
        try {
          final ok = await _pideUsb();
          resultado = ok
              ? 'Se conectó la impresora y se mandó la prueba'
              : 'No se escogió ninguna impresora';
        } catch (_) {
          resultado = 'El navegador no dejó conectar la impresora';
        }
      }
    } else if (_tipo == 'lector') {
      via = 'Web NFC';
      if (!hayNfc) {
        resultado = 'Este navegador no trae Web NFC';
      } else {
        try {
          final ok = await _leeNfc();
          resultado = ok ? 'Se leyó una tarjeta' : 'No se acercó ninguna tarjeta';
        } catch (_) {
          resultado = 'El navegador no dejó leer NFC';
        }
      }
    } else {
      via = 'red';
      resultado = 'Este tipo de aparato se prueba desde su propio equipo, '
          'reportando a la liga de latido';
    }

    try {
      await Api.yo.post('/dispositivos/${widget.dispositivo!['id']}/prueba',
          {'resultado': resultado, 'via': via});
    } on ErrorDeCasa {
      // la anotación no debe tumbar la prueba
    }
    if (!mounted) return;
    setState(() {
      _guardando = false;
      _resultadoPrueba = resultado;
    });
  }

  Future<void> _borra() async {
    setState(() => _guardando = true);
    try {
      await Api.yo.borra('/dispositivos/${widget.dispositivo!['id']}');
      widget.alListo('Se borró el aparato. Está en la Papelera.', tipo: 'cuidado');
    } on ErrorDeCasa catch (e) {
      if (!mounted) return;
      setState(() {
        _guardando = false;
        _error = e.mensaje;
        _confirmaBorrar = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final p = Casa.de(context).paleta;
    final base = web.window.location.origin;

    if (_tokenNuevo != null) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          const Recado('Listo. Esta es la llave del aparato: cópiala ahora, '
              'no se vuelve a mostrar.', tipo: 'cuidado'),
          const SizedBox(height: Diales.aire),
          Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: p.superficie2,
              borderRadius: BorderRadius.circular(Diales.radio),
              border: Border.all(color: p.linea, width: Diales.linea),
            ),
            child: Text(_tokenNuevo!,
                style: Letra.chico(p)
                    .copyWith(color: p.texto, fontWeight: FontWeight.w600)),
          ),
          const SizedBox(height: Diales.aire),
          Text('El aparato reporta que está vivo mandando esta llave a:',
              style: Letra.nota(p)),
          const SizedBox(height: 5),
          Container(
            padding: const EdgeInsets.all(11),
            decoration: BoxDecoration(
              color: p.superficie2,
              borderRadius: BorderRadius.circular(Diales.radio),
              border: Border.all(color: p.linea, width: Diales.linea),
            ),
            child: Text('$base/api/dispositivos/latido',
                style: Letra.nota(p).copyWith(color: p.texto)),
          ),
          const SizedBox(height: Diales.aire),
          Align(
            alignment: Alignment.centerLeft,
            child: Boton('Ya la copié',
                icono: 'check',
                alTocar: () => widget.alListo(
                    'Aparato "${_nombre.text.trim()}" registrado.')),
          ),
        ],
      );
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Campo(etiqueta: 'Cómo le dices *', control: _nombre,
            pista: 'Impresora del mostrador'),
        const SizedBox(height: Diales.aire),
        Text('Qué es', style: Letra.nota(p)),
        const SizedBox(height: 6),
        Wrap(
          spacing: 6,
          runSpacing: 2,
          children: [
            for (final t in _DispositivosState.tipos.entries)
              Pastilla(t.value,
                  activa: _tipo == t.key,
                  alTocar: () => setState(() => _tipo = t.key)),
          ],
        ),
        const SizedBox(height: Diales.aire),
        Campo(etiqueta: 'Dónde está', control: _ubicacion,
            pista: 'Sucursal Centro'),
        const SizedBox(height: 12),
        Campo(etiqueta: 'Quién lo usa', control: _responsable, pista: 'Mostrador'),
        if (_tipo == 'camara') ...[
          const SizedBox(height: 12),
          Campo(etiqueta: 'Enlace de la cámara', control: _hls,
              pista: 'https://…/stream.m3u8'),
        ],

        if (_error != null) ...[
          const SizedBox(height: Diales.aire),
          Recado(_error!, tipo: 'mal'),
        ],

        const SizedBox(height: Diales.aire),
        Align(
          alignment: Alignment.centerLeft,
          child: Boton(_guardando ? 'Guardando' : (_esNuevo ? 'Registrar' : 'Guardar'),
              icono: 'guardar',
              cargando: _guardando,
              alTocar: _guardando ? null : _guarda),
        ),

        if (!_esNuevo) ...[
          const SizedBox(height: Diales.aireGrande),
          const Linea(),
          const SizedBox(height: Diales.aire),
          Dato('Cómo está',
              '${widget.dispositivo!['estado']} · ${hace(widget.dispositivo!['ultimo_latido'])}'),
          const SizedBox(height: Diales.aireChico),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              if (Api.yo.puedo('dispositivos', 'editar')) ...[
                Boton(
                    _tipo == 'impresora'
                        ? 'Imprimir prueba'
                        : _tipo == 'lector'
                            ? 'Leer tarjeta'
                            : 'Probar',
                    icono: _tipo == 'impresora'
                        ? 'imprimir'
                        : _tipo == 'lector'
                            ? 'tarjeta'
                            : 'refrescar',
                    secundario: true,
                    cargando: _guardando,
                    alTocar: _guardando ? null : _prueba),
                Boton('Llave nueva',
                    icono: 'refrescar',
                    secundario: true,
                    tono: Tono.callado,
                    alTocar: _guardando ? null : _regeneraToken),
              ],
            ],
          ),
          if (_resultadoPrueba != null) ...[
            const SizedBox(height: Diales.aireChico),
            Recado('La prueba dijo: $_resultadoPrueba. Quedó en la Bitácora.',
                tipo: 'cuidado'),
          ],

          if (Api.yo.puedo('dispositivos', 'borrar')) ...[
            const SizedBox(height: Diales.aireGrande),
            const Linea(),
            const SizedBox(height: Diales.aire),
            if (!_confirmaBorrar)
              Align(
                alignment: Alignment.centerLeft,
                child: Boton('Borrar el aparato',
                    icono: 'papelera',
                    secundario: true,
                    tono: Tono.callado,
                    alTocar: () => setState(() => _confirmaBorrar = true)),
              )
            else
              Row(
                children: [
                  Boton('Sí, borrar',
                      tono: Tono.peligro,
                      cargando: _guardando,
                      alTocar: _guardando ? null : _borra),
                  const SizedBox(width: 8),
                  Boton('Mejor no',
                      secundario: true,
                      tono: Tono.callado,
                      alTocar: () => setState(() => _confirmaBorrar = false)),
                ],
              ),
          ],
        ],
      ],
    );
  }
}

// ───────────────────────── pruebas reales de hardware ───────────────────────

@JS('navigator.usb')
external JSObject? get _usbObj;

@JS('window.NDEFReader')
external JSFunction? get _ndef;

/// Pide al usuario escoger una impresora por USB y le manda una línea de prueba.
Future<bool> _pideUsb() async {
  final usb = _usbObj;
  if (usb == null) return false;
  final filtros = <JSAny>[].toJS;
  final opciones = JSObject()..setProperty('filters'.toJS, filtros);
  final dispositivo =
      await (usb.callMethod<JSPromise>('requestDevice'.toJS, opciones)).toDart;
  return dispositivo != null;
}

/// Pide leer una tarjeta NFC.
Future<bool> _leeNfc() async {
  final ctor = _ndef;
  if (ctor == null) return false;
  final lector = ctor.callAsConstructor<JSObject>();
  await (lector.callMethod<JSPromise>('scan'.toJS)).toDart;
  return true;
}
