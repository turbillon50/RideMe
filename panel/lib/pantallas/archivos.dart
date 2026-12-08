import 'package:flutter/widgets.dart';
import 'package:web/web.dart' as web;

import '../casa/diales.dart';
import '../casa/piezas.dart';
import '../casa/tema.dart';
import '../datos/api.dart';
import '../marco/marco.dart';
import 'piezas_pantalla.dart';
import 'subir.dart';

/// NIVEL 1 — Fotos y archivos: subir directo, reemplazar, descargar y borrar.
/// Quién puede subir, quién puede descargar: lo decide el dueño en los roles.
class Archivos extends StatefulWidget {
  const Archivos({super.key});
  @override
  State<Archivos> createState() => _ArchivosState();
}

class _ArchivosState extends State<Archivos> {
  List<Map<String, dynamic>> _filas = [];
  bool _cargando = true;
  String? _error;
  String? _carpeta;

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
      final r = await Api.yo.get('/archivos');
      if (!mounted) return;
      setState(() {
        _filas = ((r['filas'] ?? []) as List)
            .map((e) => (e as Map).cast<String, dynamic>())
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

  List<String> get _carpetas =>
      {for (final f in _filas) '${f['carpeta']}'}.toList()..sort();

  List<Map<String, dynamic>> get _visibles =>
      _carpeta == null ? _filas : _filas.where((f) => f['carpeta'] == _carpeta).toList();

  Future<void> _borra(Map<String, dynamic> f) async {
    final ctrl = MarcoCtrl.de(context);
    try {
      await Api.yo.borra('/archivos/${f['id']}');
      ctrl.avisa('Se borró "${f['nombre']}". Está en la Papelera.', tipo: 'cuidado');
      ctrl.recargaContadores();
      await _trae();
    } on ErrorDeCasa catch (e) {
      ctrl.avisa(e.mensaje, tipo: 'mal');
    }
  }

  Future<void> _descarga(Map<String, dynamic> f) async {
    final ctrl = MarcoCtrl.de(context);
    if (!Api.yo.puedo('archivos', 'descargar')) {
      ctrl.avisa('Tu acceso no te deja descargar archivos.', tipo: 'mal');
      return;
    }
    try {
      // pasa por el panel para que quede en la bitácora quién descargó
      await Api.yo.get('/archivos/descargar/${f['id']}');
    } on ErrorDeCasa {
      // el 302 lo sigue el navegador; si truena, se abre directo
    }
    web.window.open('${f['url']}', '_blank');
  }

  static String _peso(Object? bytes) {
    // Neon manda bigint como texto. Un `as num` tumba toda la pantalla en release.
    final b = numero(bytes)?.toDouble() ?? 0;
    if (b < 1024) return '${b.toInt()} B';
    if (b < 1048576) return '${(b / 1024).toStringAsFixed(0)} KB';
    return '${(b / 1048576).toStringAsFixed(1)} MB';
  }

  static bool _esFoto(Object? tipo) => '${tipo ?? ''}'.startsWith('image/');

  @override
  Widget build(BuildContext context) {
    final casa = Casa.de(context);
    final p = casa.paleta;
    final puedeSubir = Api.yo.puedo('archivos', 'subir');
    final puedeBorrar = Api.yo.puedo('archivos', 'borrar');
    final puedeDescargar = Api.yo.puedo('archivos', 'descargar');

    return Cuerpo(
      children: [
        TituloSeccion(
          'Fotos y archivos',
          icono: 'archivos',
          nota: _cargando ? null : '${_visibles.length} en total',
          acciones: [
            if (puedeSubir)
              Padding(
                padding: const EdgeInsets.only(left: 6),
                child: BotonSubirFoto(
                  texto: 'Subir',
                  acepta: 'image/*,application/pdf,text/csv,video/mp4',
                  carpeta: _carpeta ?? 'general',
                  alSubir: (_) {
                    MarcoCtrl.de(context).avisa('Archivo subido.');
                    _trae();
                  },
                  alFallar: (m) => setState(() => _error = m),
                ),
              ),
          ],
        ),
        const SizedBox(height: Diales.aire),

        if (!puedeSubir && !puedeDescargar)
          const Padding(
            padding: EdgeInsets.only(bottom: Diales.aire),
            child: Recado(
                'Tu acceso te deja ver los archivos, pero no subir ni descargar.',
                tipo: 'cuidado'),
          ),

        if (_error != null) ...[
          Recado(_error!, tipo: 'mal'),
          const SizedBox(height: Diales.aire),
        ],

        if (_carpetas.length > 1) ...[
          Wrap(
            spacing: 6,
            runSpacing: 2,
            children: [
              Pastilla('Todas',
                  activa: _carpeta == null,
                  alTocar: () => setState(() => _carpeta = null)),
              for (final c in _carpetas)
                Pastilla(c,
                    activa: _carpeta == c,
                    alTocar: () => setState(() => _carpeta = c)),
            ],
          ),
          const SizedBox(height: Diales.aire),
        ],

        if (_cargando)
          const SiluetaLista(cuantos: 5)
        else if (_visibles.isEmpty)
          const Vacio(
            icono: 'archivos',
            texto: 'No hay archivos todavía.',
            queHacer: 'Sube la primera foto y la puedes usar en tu página.',
          )
        else
          Wrap(
            spacing: 12,
            runSpacing: 12,
            children: [
              for (final f in _visibles)
                SizedBox(
                  width: casa.ancho >= 700 ? 180 : (casa.ancho - 44) / 2,
                  child: Tarjeta(
                    relleno: const EdgeInsets.all(9),
                    hijo: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        if (_esFoto(f['tipo']))
                          Foto(url: '${f['url']}', relacion: 4 / 3, radio: 10,
                              alt: '${f['nombre']}')
                        else
                          AspectRatio(
                            aspectRatio: 4 / 3,
                            child: Container(
                              decoration: BoxDecoration(
                                color: p.superficie2,
                                borderRadius: BorderRadius.circular(10),
                              ),
                              child: Center(
                                child: Text(
                                  '${f['nombre']}'.split('.').last.toUpperCase(),
                                  style: Letra.chico(p).copyWith(
                                      fontWeight: FontWeight.w700, color: p.texto3),
                                ),
                              ),
                            ),
                          ),
                        const SizedBox(height: 8),
                        Text('${f['nombre']}',
                            style: Letra.chico(p).copyWith(color: p.texto),
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            softWrap: false),
                        Text('${_peso(f['bytes'])} · ${cuando(f['creado'], conHora: false)}',
                            style: Letra.nota(p), maxLines: 1),
                        const SizedBox(height: 6),
                        Row(
                          children: [
                            if (puedeDescargar)
                              BotonIcono('bajar',
                                  paraLectores: 'Descargar ${f['nombre']}',
                                  alTocar: () => _descarga(f)),
                            if (puedeBorrar)
                              BotonIcono('papelera',
                                  paraLectores: 'Borrar ${f['nombre']}',
                                  alTocar: () => _borra(f)),
                          ],
                        ),
                      ],
                    ),
                  ),
                ),
            ],
          ),
      ],
    );
  }
}
