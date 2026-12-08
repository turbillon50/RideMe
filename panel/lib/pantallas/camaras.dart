import 'dart:async';
import 'dart:js_interop';
import 'dart:js_interop_unsafe';
import 'dart:ui_web' as ui_web;

import 'package:flutter/widgets.dart';
import 'package:web/web.dart' as web;

import '../casa/diales.dart';
import '../casa/piezas.dart';
import '../casa/tema.dart';
import '../datos/api.dart';
import '../marco/marco.dart';
import 'piezas_pantalla.dart';
import 'subir.dart';

/// Lo que el navegador de verdad trae. Nada se finge: si no está, se dice.
@JS('navigator.mediaDevices')
external JSObject? get _mediaDevices;

@JS('window.BarcodeDetector')
external JSFunction? get _barcodeDetector;

@JS('navigator.nfc')
external JSObject? get _nfc;

@JS('window.NDEFReader')
external JSFunction? get _ndefReader;

@JS('navigator.usb')
external JSObject? get _usb;

@JS('navigator.serial')
external JSObject? get _serial;

bool get hayCamara => _mediaDevices != null;
bool get hayLectorDeCodigos => _barcodeDetector != null;
bool get hayNfc => _ndefReader != null || _nfc != null;
bool get hayWebUsb => _usb != null;
bool get hayWebSerial => _serial != null;

/// NIVEL 4 — Cámaras y escáner.
/// · Tomar foto desde el panel y adjuntarla (funciona en todo navegador).
/// · Escanear QR y código de barras con la cámara (necesita que el navegador
///   traiga el lector; si no, se dice y se deja capturar a mano).
/// · Ver una cámara del negocio por su enlace HLS.
class Camaras extends StatefulWidget {
  const Camaras({super.key});
  @override
  State<Camaras> createState() => _CamarasState();
}

class _CamarasState extends State<Camaras> {
  List<Map<String, dynamic>> _camaras = [];
  bool _cargando = true;
  String? _error;
  String? _fotoTomada;
  String? _codigoLeido;
  Map<String, dynamic>? _encontrado;
  bool _buscando = false;
  final _aMano = TextEditingController();

  @override
  void initState() {
    super.initState();
    _trae();
  }

  @override
  void dispose() {
    _aMano.dispose();
    super.dispose();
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
        _camaras = ((r['filas'] ?? []) as List)
            .map((e) => (e as Map).cast<String, dynamic>())
            .where((d) =>
                d['tipo'] == 'camara' && '${d['enlace_hls'] ?? ''}'.isNotEmpty)
            .toList();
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

  /// Busca el registro al que corresponde el código escaneado.
  Future<void> _buscaCodigo(String codigo) async {
    setState(() {
      _codigoLeido = codigo;
      _buscando = true;
      _encontrado = null;
    });
    try {
      final r = await Api.yo.get('/buscar', {'q': codigo});
      final res = ((r['resultados'] ?? []) as List)
          .map((e) => (e as Map).cast<String, dynamic>())
          .toList();
      if (!mounted) return;
      setState(() {
        _buscando = false;
        _encontrado = res.isEmpty ? null : res.first;
      });
      if (res.isNotEmpty) {
        MarcoCtrl.de(context)
            .avisa('Encontré "${res.first['titulo']}" con ese código.');
      }
    } on ErrorDeCasa catch (e) {
      if (!mounted) return;
      setState(() {
        _buscando = false;
        _error = e.mensaje;
      });
    }
  }

  void _abreEscaner() {
    final ctrl = MarcoCtrl.de(context);
    ctrl.abreInspector(
      'Escanear',
      _Escaner(alLeer: (codigo) {
        ctrl.cierraInspector();
        _buscaCodigo(codigo);
      }),
    );
  }

  @override
  Widget build(BuildContext context) {
    final p = Casa.de(context).paleta;

    return Cuerpo(
      children: [
        const TituloSeccion(
          'Cámaras y escáner',
          icono: 'camaras',
          nota: 'Toma fotos, escanea códigos y ve tus cámaras',
        ),
        const SizedBox(height: Diales.aire),

        if (_error != null) ...[
          Recado(_error!, tipo: 'mal'),
          const SizedBox(height: Diales.aire),
        ],

        // ── tomar foto ──
        Bloque(
          titulo: 'Tomar una foto',
          nota: 'Con la cámara de este aparato, y se guarda en tus archivos',
          icono: 'foto',
          children: [
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                SizedBox(
                    width: 130,
                    child: Foto(url: _fotoTomada, relacion: 4 / 3, alt: 'La foto tomada')),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      if (Api.yo.puedo('archivos', 'subir'))
                        Wrap(
                          spacing: 8,
                          runSpacing: 8,
                          children: [
                            BotonSubirFoto(
                              texto: 'Tomar foto',
                              carpeta: 'camara',
                              camara: true,
                              alSubir: (url) => setState(() => _fotoTomada = url),
                              alFallar: (m) => setState(() => _error = m),
                            ),
                            BotonSubirFoto(
                              texto: 'Subir video',
                              carpeta: 'camara',
                              acepta: 'video/*',
                              camara: true,
                              alSubir: (url) =>
                                  MarcoCtrl.de(context).avisa('Video guardado.'),
                              alFallar: (m) => setState(() => _error = m),
                            ),
                          ],
                        )
                      else
                        Text('Tu acceso no te deja subir archivos.',
                            style: Letra.nota(p)),
                      if (_fotoTomada != null) ...[
                        const SizedBox(height: 8),
                        const Recado('Listo: la foto quedó en Fotos y archivos.',
                            tipo: 'bien'),
                      ],
                    ],
                  ),
                ),
              ],
            ),
          ],
        ),
        const SizedBox(height: Diales.aireChico),

        // ── escanear ──
        Bloque(
          titulo: 'Escanear un código',
          nota: 'QR o código de barras: abre el registro que le toca',
          icono: 'escanear',
          children: [
            if (!hayCamara)
              const Recado(
                  'Este navegador no da acceso a la cámara. Captura el código a mano.',
                  tipo: 'cuidado')
            else if (!hayLectorDeCodigos)
              const Recado(
                  'Este navegador no trae el lector de códigos. En Chrome o Edge de '
                  'Android y en computadora sí funciona; aquí captura el código a mano.',
                  tipo: 'cuidado'),
            const SizedBox(height: Diales.aireChico),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                if (hayCamara && hayLectorDeCodigos)
                  Boton('Escanear con la cámara',
                      icono: 'escanear', alTocar: _abreEscaner),
                SizedBox(
                  width: 220,
                  child: Campo(
                    etiqueta: 'O captúralo a mano',
                    control: _aMano,
                    pista: 'CAF-01',
                    alEnviar: (v) {
                      if (v.trim().isNotEmpty) _buscaCodigo(v.trim());
                    },
                  ),
                ),
                Padding(
                  padding: const EdgeInsets.only(top: 18),
                  child: Boton('Buscar',
                      icono: 'buscar',
                      secundario: true,
                      cargando: _buscando,
                      alTocar: () {
                        if (_aMano.text.trim().isNotEmpty) {
                          _buscaCodigo(_aMano.text.trim());
                        }
                      }),
                ),
              ],
            ),
            if (_codigoLeido != null) ...[
              const SizedBox(height: Diales.aire),
              const Linea(),
              const SizedBox(height: Diales.aireChico),
              Dato('Código leído', _codigoLeido!),
              if (_buscando)
                const Silueta(alto: 40, radio: 10)
              else if (_encontrado != null)
                Hundible(
                  haptico: HapticoTipo.seleccion,
                  paraLectores: 'Abrir ${_encontrado!['titulo']}',
                  alTocar: () => MarcoCtrl.de(context)
                      .vaA('${_encontrado!['modulo']}'),
                  construye: (_, __) => Container(
                    padding: const EdgeInsets.all(11),
                    decoration: BoxDecoration(
                      color: p.acento.withValues(alpha: 0.10),
                      borderRadius: BorderRadius.circular(Diales.radio),
                      border: Border.all(
                          color: p.acento.withValues(alpha: 0.4), width: Diales.linea),
                    ),
                    child: Row(
                      children: [
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text('${_encontrado!['titulo']}',
                                  style: Letra.subtitulo(p)),
                              Text('${_encontrado!['tipo']} · toca para abrirlo',
                                  style: Letra.nota(p)),
                            ],
                          ),
                        ),
                        const Senal('Encontrado', tipo: 'bien'),
                      ],
                    ),
                  ),
                )
              else
                const Recado('No encontré nada con ese código.', tipo: 'cuidado'),
            ],
          ],
        ),
        const SizedBox(height: Diales.aireChico),

        // ── cámaras del negocio ──
        Bloque(
          titulo: 'Tus cámaras',
          nota: 'Las que tengan enlace se ven aquí',
          icono: 'camaras',
          children: [
            if (_cargando)
              const SiluetaLista(cuantos: 2)
            else if (_camaras.isEmpty)
              Text(
                  'No tienes cámaras con enlace. Agrégalas en Dispositivos '
                  'con su enlace HLS.',
                  style: Letra.chico(p))
            else
              for (final c in _camaras) ...[
                Text('${c['nombre']}',
                    style: Letra.chico(p).copyWith(color: p.texto)),
                Text('${c['ubicacion'] ?? ''}', style: Letra.nota(p)),
                const SizedBox(height: 7),
                _Camara(enlace: '${c['enlace_hls']}'),
                const SizedBox(height: Diales.aire),
              ],
          ],
        ),
      ],
    );
  }
}

/// Escáner real con la cámara: getUserMedia + BarcodeDetector del navegador.
class _Escaner extends StatefulWidget {
  final void Function(String) alLeer;
  const _Escaner({required this.alLeer});

  @override
  State<_Escaner> createState() => _EscanerState();
}

class _EscanerState extends State<_Escaner> {
  static int _n = 0;
  late final String _id = 'escaner-${_n++}';
  web.MediaStream? _flujo;
  Timer? _reloj;
  String? _error;
  bool _listo = false;

  @override
  void initState() {
    super.initState();
    _arranca();
  }

  Future<void> _arranca() async {
    try {
      final v = web.HTMLVideoElement()
        ..autoplay = true
        ..muted = true
        ..style.width = '100%'
        ..style.height = '100%'
        ..style.objectFit = 'cover';
      v.setAttribute('playsinline', 'true');

      registraVista(_id, v);

      final flujo = await web.window.navigator.mediaDevices
          .getUserMedia(web.MediaStreamConstraints(
            video: {'facingMode': 'environment'}.jsify()!,
            audio: false.toJS,
          ))
          .toDart;
      _flujo = flujo;
      v.srcObject = flujo;
      if (!mounted) return;
      setState(() => _listo = true);

      final detector = _crearDetector();
      if (detector == null) {
        setState(() => _error = 'Este navegador no trae el lector de códigos.');
        return;
      }
      _reloj = Timer.periodic(const Duration(milliseconds: 600), (_) async {
        try {
          final codigos = await _detecta(detector, v).toDart;
          final lista = codigos as JSArray;
          if (lista.length > 0) {
            final primero = lista.toDart.first as JSObject;
            final valor = (primero.getProperty('rawValue'.toJS) as JSString?)?.toDart;
            if (valor != null && valor.isNotEmpty) {
              _detente();
              widget.alLeer(valor);
            }
          }
        } catch (_) {
          // un cuadro que no se pudo leer no es un error que valga contar
        }
      });
    } catch (e) {
      if (!mounted) return;
      setState(() => _error =
          'No se pudo abrir la cámara. Dale permiso al navegador y vuelve a intentar.');
    }
  }

  void _detente() {
    _reloj?.cancel();
    final f = _flujo;
    if (f != null) {
      for (final t in f.getTracks().toDart) {
        t.stop();
      }
    }
  }

  @override
  void dispose() {
    _detente();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final p = Casa.de(context).paleta;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text('Apunta la cámara al código.', style: Letra.chico(p)),
        const SizedBox(height: Diales.aireChico),
        ClipRRect(
          borderRadius: BorderRadius.circular(Diales.radio),
          child: AspectRatio(
            aspectRatio: 3 / 4,
            child: Container(
              color: const Color(0xFF000814),
              child: _listo
                  ? HtmlElementView(viewType: _id)
                  : const Center(child: Silueta(alto: 40, ancho: 120)),
            ),
          ),
        ),
        if (_error != null) ...[
          const SizedBox(height: Diales.aireChico),
          Recado(_error!, tipo: 'cuidado'),
        ],
      ],
    );
  }
}

/// Ve una cámara del negocio por su enlace HLS.
/// Safari y iOS lo tocan solo; en Chrome hace falta hls.js, y eso se dice.
class _Camara extends StatefulWidget {
  final String enlace;
  const _Camara({required this.enlace});

  @override
  State<_Camara> createState() => _CamaraState();
}

class _CamaraState extends State<_Camara> {
  static int _n = 0;
  late final String _id = 'camara-${_n++}';
  bool _listo = false;
  bool _nativo = false;

  @override
  void initState() {
    super.initState();
    final v = web.HTMLVideoElement()
      ..autoplay = true
      ..muted = true
      ..controls = true
      ..style.width = '100%'
      ..style.height = '100%'
      ..style.objectFit = 'cover';
    v.setAttribute('playsinline', 'true');
    _nativo = v.canPlayType('application/vnd.apple.mpegurl').isNotEmpty;
    if (_nativo) v.src = widget.enlace;
    registraVista(_id, v);
    _listo = true;
  }

  @override
  Widget build(BuildContext context) {
    final p = Casa.de(context).paleta;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        ClipRRect(
          borderRadius: BorderRadius.circular(Diales.radio),
          child: AspectRatio(
            aspectRatio: 16 / 9,
            child: Container(
              color: const Color(0xFF000814),
              child: _listo && _nativo
                  ? HtmlElementView(viewType: _id)
                  : Center(
                      child: Padding(
                        padding: const EdgeInsets.all(Diales.aire),
                        child: Text(
                          'Este navegador no toca este tipo de enlace de cámara. '
                          'En Safari y en iPhone sí se ve.',
                          textAlign: TextAlign.center,
                          style: Letra.nota(p).copyWith(
                              color: const Color(0xFFF4F1EA).withValues(alpha: 0.75)),
                        ),
                      ),
                    ),
            ),
          ),
        ),
      ],
    );
  }
}

// ───────────────────────── interop de apoyo ─────────────────────────────────

JSObject? _crearDetector() {
  final ctor = _barcodeDetector;
  if (ctor == null) return null;
  try {
    return ctor.callAsConstructor<JSObject>();
  } catch (_) {
    return null;
  }
}

JSPromise _detecta(JSObject detector, web.HTMLVideoElement v) =>
    detector.callMethod<JSPromise>('detect'.toJS, v);

/// Registra un elemento HTML para poder meterlo en el árbol de Flutter.
void registraVista(String id, web.HTMLElement elemento) {
  ui_web.platformViewRegistry
      .registerViewFactory(id, (int _) => elemento);
}
