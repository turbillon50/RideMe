import 'dart:async';
import 'dart:js_interop';
import 'dart:typed_data';

import 'package:flutter/widgets.dart';
import 'package:web/web.dart' as web;

import '../casa/piezas.dart';
import '../datos/api.dart';

/// Abre el escogedor de archivos del navegador y devuelve los bytes.
/// [camara] pide la cámara de atrás en celular.
Future<({Uint8List bytes, String nombre, String tipo})?> escogeArchivo({
  String acepta = 'image/*',
  bool camara = false,
}) {
  final listo = Completer<({Uint8List bytes, String nombre, String tipo})?>();

  final input = web.document.createElement('input') as web.HTMLInputElement
    ..type = 'file'
    ..accept = acepta;
  if (camara) input.setAttribute('capture', 'environment');
  input.style.display = 'none';
  web.document.body!.appendChild(input);

  void termina(({Uint8List bytes, String nombre, String tipo})? r) {
    if (!listo.isCompleted) listo.complete(r);
    input.remove();
  }

  input.addEventListener(
      'change',
      (web.Event _) {
        final archivos = input.files;
        if (archivos == null || archivos.length == 0) {
          termina(null);
          return;
        }
        final f = archivos.item(0)!;
        final lector = web.FileReader();
        lector.addEventListener(
            'load',
            (web.Event _) {
              final res = lector.result;
              if (res == null) {
                termina(null);
                return;
              }
              final buffer = (res as JSArrayBuffer).toDart;
              termina((
                bytes: buffer.asUint8List(),
                nombre: f.name,
                tipo: f.type.isEmpty ? 'application/octet-stream' : f.type,
              ));
            }.toJS);
        lector.addEventListener('error', (web.Event _) {
          termina(null);
        }.toJS);
        lector.readAsArrayBuffer(f);
      }.toJS);

  // si el usuario cancela, el evento 'change' no llega: se suelta a los 2 min
  Timer(const Duration(minutes: 2), () => termina(null));

  input.click();
  return listo.future;
}

/// Botón que sube una foto de verdad al Blob del proyecto y devuelve su liga.
class BotonSubirFoto extends StatefulWidget {
  final void Function(String url) alSubir;
  final void Function(String mensaje) alFallar;
  final String carpeta;
  final String texto;
  final bool camara;
  final String acepta;

  const BotonSubirFoto({
    super.key,
    required this.alSubir,
    required this.alFallar,
    this.carpeta = 'general',
    this.texto = 'Subir foto',
    this.camara = false,
    this.acepta = 'image/*',
  });

  @override
  State<BotonSubirFoto> createState() => _BotonSubirFotoState();
}

class _BotonSubirFotoState extends State<BotonSubirFoto> {
  bool _subiendo = false;

  Future<void> _sube() async {
    setState(() => _subiendo = true);
    try {
      final a = await escogeArchivo(acepta: widget.acepta, camara: widget.camara);
      if (a == null) {
        if (mounted) setState(() => _subiendo = false);
        return;
      }
      final r = await Api.yo
          .sube(a.bytes, a.nombre, a.tipo, carpeta: widget.carpeta);
      if (!mounted) return;
      setState(() => _subiendo = false);
      widget.alSubir(r['url'].toString());
    } on ErrorDeCasa catch (e) {
      if (!mounted) return;
      setState(() => _subiendo = false);
      widget.alFallar(e.mensaje);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Boton(
      _subiendo ? 'Subiendo' : widget.texto,
      icono: widget.camara ? 'camaras' : 'subir',
      secundario: true,
      cargando: _subiendo,
      alTocar: _subiendo ? null : _sube,
    );
  }
}
