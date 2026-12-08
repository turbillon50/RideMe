import 'package:flutter/widgets.dart';

import '../casa/diales.dart';
import '../casa/iconos.dart';
import '../casa/piezas.dart';
import '../casa/tema.dart';
import '../config/app_config.dart';
import '../datos/api.dart';
import '../marco/marco.dart';
import 'piezas_pantalla.dart';
import 'subir.dart';

/// NIVEL 1 — CANVAS (de Ssante y Mitcan): "Página".
/// Ver cada pantalla de la app TAL COMO LA VE EL USUARIO, en celular y en
/// escritorio, y editarla ahí mismo: textos, imágenes, botones, su orden y
/// lo que se muestra u oculta. Pestañas Marca, Portada, Carrusel, Video y
/// Secciones, con vista previa y RESTAURAR LO ORIGINAL.
class Pagina extends StatefulWidget {
  const Pagina({super.key});
  @override
  State<Pagina> createState() => _PaginaState();
}

enum _Vista { celular, escritorio }

class _PaginaState extends State<Pagina> {
  List<Map<String, dynamic>> _pantallas = [];
  Map<String, dynamic> _marca = {};
  Map<String, dynamic> _marcaDefecto = {};
  bool _cargando = true;
  String? _error;
  String _pantallaId = 'portada';
  _Vista _vista = _Vista.celular;
  String _pestana = 'pantalla'; // pantalla | marca | secciones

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
      final r = await Api.yo.get('/canvas/pantallas');
      final m = await Api.yo.get('/canvas/marca');
      if (!mounted) return;
      setState(() {
        _pantallas = ((r['pantallas'] ?? []) as List)
            .map((e) => (e as Map).cast<String, dynamic>())
            .toList();
        _marca = ((m['marca'] ?? {}) as Map).cast<String, dynamic>();
        _marcaDefecto = ((m['defecto'] ?? {}) as Map).cast<String, dynamic>();
        _cargando = false;
        if (!_pantallas.any((p) => p['id'] == _pantallaId) && _pantallas.isNotEmpty) {
          _pantallaId = '${_pantallas.first['id']}';
        }
      });
    } on ErrorDeCasa catch (e) {
      if (!mounted) return;
      setState(() {
        _cargando = false;
        _error = e.mensaje;
      });
    }
  }

  Map<String, dynamic>? get _pantalla {
    for (final p in _pantallas) {
      if (p['id'] == _pantallaId) return p;
    }
    return null;
  }

  List<Map<String, dynamic>> get _bloques {
    final b = (_pantalla?['bloques'] as List?) ?? [];
    return b.map((e) => (e as Map).cast<String, dynamic>()).toList();
  }

  // ───────────────────────── editar un bloque ──────────────────────────────
  void _editaBloque(Map<String, dynamic> bloque) {
    final ctrl = MarcoCtrl.de(context);
    ctrl.abreInspector(
      'Bloque de ${_comoSeLlama('${bloque['tipo']}')}',
      _FormBloque(
        bloque: bloque,
        alListo: (recado, {String tipo = 'bien'}) {
          ctrl.avisa(recado, tipo: tipo);
          ctrl.cierraInspector();
          _trae();
        },
      ),
    );
  }

  Future<void> _prendeApagaPantalla(bool visible) async {
    final ctrl = MarcoCtrl.de(context);
    try {
      await Api.yo.patch('/canvas/pantallas/$_pantallaId', {'visible': visible});
      ctrl.avisa(visible
          ? 'La pantalla ya se ve en la app.'
          : 'La pantalla quedó escondida en la app.');
      await _trae();
    } on ErrorDeCasa catch (e) {
      ctrl.avisa(e.mensaje, tipo: 'mal');
    }
  }

  Future<void> _restaura() async {
    final ctrl = MarcoCtrl.de(context);
    try {
      await Api.yo.post('/canvas/restaurar', {'pantalla_id': _pantallaId});
      ctrl.avisa('La pantalla volvió a como estaba de origen.');
      await _trae();
    } on ErrorDeCasa catch (e) {
      ctrl.avisa(e.mensaje, tipo: 'mal');
    }
  }

  static String _comoSeLlama(String tipo) => switch (tipo) {
        'texto' => 'texto',
        'imagen' => 'imagen',
        'boton' => 'botón',
        'carrusel' => 'carrusel',
        'video' => 'video',
        'seccion' => 'sección',
        _ => tipo,
      };

  @override
  Widget build(BuildContext context) {
    final casa = Casa.de(context);
    final p = casa.paleta;
    final puedePublicar = Api.yo.puedo('pagina', 'publicar');

    if (_cargando) {
      return const Cuerpo(children: [
        TituloSeccion('Página', icono: 'pagina'),
        SizedBox(height: Diales.aire),
        SiluetaLista(cuantos: 5),
      ]);
    }

    return Cuerpo(
      anchoMaximo: 1320,
      children: [
        TituloSeccion(
          'Página',
          icono: 'pagina',
          nota: 'Así se ve tu app. Lo que cambies aquí lo ven tus clientes.',
          acciones: [
            if (puedePublicar)
              Padding(
                padding: const EdgeInsets.only(left: 6),
                child: Boton('Restaurar lo original',
                    icono: 'refrescar',
                    secundario: true,
                    tono: Tono.callado,
                    alTocar: _restaura),
              ),
          ],
        ),
        const SizedBox(height: Diales.aire),

        if (_error != null) ...[
          Recado(_error!, tipo: 'mal'),
          const SizedBox(height: Diales.aire),
        ],

        // pestañas: Marca · Pantalla · Secciones
        Wrap(
          spacing: 6,
          children: [
            Pastilla('Pantallas',
                icono: 'capas',
                activa: _pestana == 'pantalla',
                alTocar: () => setState(() => _pestana = 'pantalla')),
            Pastilla('Marca',
                icono: 'foto',
                activa: _pestana == 'marca',
                alTocar: () => setState(() => _pestana = 'marca')),
            Pastilla('Qué se ve en la app',
                icono: 'ojo',
                activa: _pestana == 'secciones',
                alTocar: () => setState(() => _pestana = 'secciones')),
          ],
        ),
        const SizedBox(height: Diales.aire),

        if (_pestana == 'marca')
          _Marca(
            marca: _marca,
            defecto: _marcaDefecto,
            puedePublicar: puedePublicar,
            alGuardar: _trae,
          )
        else if (_pestana == 'secciones')
          _Secciones(
            marca: _marca,
            puedePublicar: puedePublicar,
            alGuardar: _trae,
          )
        else ...[
          // escoger pantalla + celular/escritorio
          Row(
            children: [
              Expanded(
                child: Wrap(
                  spacing: 6,
                  runSpacing: 2,
                  children: [
                    for (final pa in _pantallas)
                      Pastilla('${pa['nombre']}',
                          activa: pa['id'] == _pantallaId,
                          icono: pa['visible'] == false ? 'ojo-cerrado' : null,
                          alTocar: () => setState(() => _pantallaId = '${pa['id']}')),
                  ],
                ),
              ),
              const SizedBox(width: 8),
              Pastilla('Celular',
                  activa: _vista == _Vista.celular,
                  alTocar: () => setState(() => _vista = _Vista.celular)),
              const SizedBox(width: 4),
              Pastilla('Escritorio',
                  activa: _vista == _Vista.escritorio,
                  alTocar: () => setState(() => _vista = _Vista.escritorio)),
            ],
          ),
          const SizedBox(height: Diales.aire),

          if (_pantalla != null) ...[
            // de qué módulo se controla esta pantalla
            Tarjeta(
              hijo: Row(
                children: [
                  Ico('capas', color: p.acento, tam: Diales.icono),
                  const SizedBox(width: 9),
                  Expanded(
                    child: Text(
                      'Esta pantalla se controla desde '
                      '"${AppConfig.nombreDe('${_pantalla!['modulo_control']}')}".',
                      style: Letra.chico(p),
                    ),
                  ),
                  if (puedePublicar) ...[
                    Text(
                        _pantalla!['visible'] == false
                            ? 'Escondida'
                            : 'Se ve en la app',
                        style: Letra.nota(p)),
                    Interruptor(
                      prendido: _pantalla!['visible'] != false,
                      paraLectores: 'Mostrar esta pantalla en la app',
                      alCambiar: _prendeApagaPantalla,
                    ),
                  ],
                ],
              ),
            ),
            const SizedBox(height: Diales.aire),

            // vista previa + lista de bloques
            if (casa.ancho >= 1000)
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  _VistaPrevia(
                    vista: _vista,
                    marca: _marca,
                    bloques: _bloques,
                    nombrePantalla: '${_pantalla!['nombre']}',
                  ),
                  const SizedBox(width: Diales.aire),
                  Expanded(child: _ListaBloques(
                    bloques: _bloques,
                    puedeEditar: Api.yo.puedo('pagina', 'editar'),
                    alEditar: _editaBloque,
                  )),
                ],
              )
            else
              Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Center(
                    child: _VistaPrevia(
                      vista: _vista,
                      marca: _marca,
                      bloques: _bloques,
                      nombrePantalla: '${_pantalla!['nombre']}',
                    ),
                  ),
                  const SizedBox(height: Diales.aire),
                  _ListaBloques(
                    bloques: _bloques,
                    puedeEditar: Api.yo.puedo('pagina', 'editar'),
                    alEditar: _editaBloque,
                  ),
                ],
              ),
          ],
        ],
      ],
    );
  }
}

// ───────────────────────── vista previa de la app ───────────────────────────
class _VistaPrevia extends StatelessWidget {
  final _Vista vista;
  final Map<String, dynamic> marca;
  final List<Map<String, dynamic>> bloques;
  final String nombrePantalla;

  const _VistaPrevia({
    required this.vista,
    required this.marca,
    required this.bloques,
    required this.nombrePantalla,
  });

  @override
  Widget build(BuildContext context) {
    final p = Casa.de(context).paleta;
    final esCelular = vista == _Vista.celular;
    final ancho = esCelular ? 300.0 : 460.0;

    Color color(String clave, Color pordefecto) {
      final v = marca[clave];
      if (v is! String) return pordefecto;
      final m = RegExp(r'^#?([0-9a-fA-F]{6})$').firstMatch(v.trim());
      if (m == null) return pordefecto;
      return Color(0xFF000000 | int.parse(m.group(1)!, radix: 16));
    }

    final acentoApp = color('acento', p.acento);
    final fondoApp = color('oscuro_fondo', const Color(0xFF0B1622));

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          children: [
            Ico(esCelular ? 'dispositivos' : 'pagina', color: p.texto3, tam: 14),
            const SizedBox(width: 6),
            Text(esCelular ? 'Como se ve en celular' : 'Como se ve en computadora',
                style: Letra.nota(p)),
          ],
        ),
        const SizedBox(height: 7),
        Container(
          width: ancho,
          padding: const EdgeInsets.all(7),
          decoration: BoxDecoration(
            color: p.superficie2,
            borderRadius: BorderRadius.circular(esCelular ? 26 : 14),
            border: Border.all(color: p.lineaFuerte, width: Diales.linea),
            boxShadow: p.sombra(fuerza: 0.9),
          ),
          child: ClipRRect(
            borderRadius: BorderRadius.circular(esCelular ? 20 : 9),
            child: Container(
              height: esCelular ? 540 : 420,
              color: fondoApp,
              child: SingleChildScrollView(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    // barra de la app
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                      child: Row(
                        children: [
                          Container(
                            width: 22,
                            height: 22,
                            decoration: BoxDecoration(
                              color: acentoApp,
                              borderRadius: BorderRadius.circular(7),
                            ),
                            child: Center(
                              child: Text('${marca['logo_texto'] ?? AppConfig.logoTexto}',
                                  style: const TextStyle(
                                      fontSize: 9,
                                      fontWeight: FontWeight.w800,
                                      color: Color(0xFF07231B))),
                            ),
                          ),
                          const SizedBox(width: 8),
                          Expanded(
                            child: Text(nombrePantalla,
                                style: const TextStyle(
                                    fontSize: 12,
                                    fontWeight: FontWeight.w600,
                                    color: Color(0xFFF4F1EA)),
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis),
                          ),
                        ],
                      ),
                    ),

                    if (bloques.isEmpty)
                      Padding(
                        padding: const EdgeInsets.all(26),
                        child: Text('Esta pantalla no tiene nada todavía.',
                            textAlign: TextAlign.center,
                            style: TextStyle(
                                fontSize: 12,
                                color: const Color(0xFFF4F1EA).withValues(alpha: 0.6))),
                      ),

                    for (final b in bloques)
                      Opacity(
                        opacity: b['visible'] == false ? 0.35 : 1,
                        child: _BloqueApp(
                          bloque: b,
                          acento: acentoApp,
                          esCelular: esCelular,
                        ),
                      ),
                    const SizedBox(height: 16),
                  ],
                ),
              ),
            ),
          ),
        ),
      ],
    );
  }
}

class _BloqueApp extends StatelessWidget {
  final Map<String, dynamic> bloque;
  final Color acento;
  final bool esCelular;
  const _BloqueApp(
      {required this.bloque, required this.acento, required this.esCelular});

  @override
  Widget build(BuildContext context) {
    final c = (bloque['contenido'] as Map?)?.cast<String, dynamic>() ?? {};
    const letra = Color(0xFFF4F1EA);

    switch ('${bloque['tipo']}') {
      case 'imagen':
        return Padding(
          padding: const EdgeInsets.fromLTRB(12, 4, 12, 10),
          child: Foto(
              url: c['url']?.toString(),
              relacion: c['alto'] == 'hero' ? 16 / 9 : 4 / 3,
              radio: 12,
              alt: c['texto_alt']?.toString()),
        );
      case 'texto':
        return Padding(
          padding: const EdgeInsets.fromLTRB(12, 4, 12, 10),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              if ((c['titulo'] ?? '').toString().isNotEmpty)
                Text('${c['titulo']}',
                    style: TextStyle(
                        fontSize: esCelular ? 15 : 17,
                        fontWeight: FontWeight.w700,
                        height: 1.25,
                        color: letra)),
              if ((c['cuerpo'] ?? '').toString().isNotEmpty)
                Padding(
                  padding: const EdgeInsets.only(top: 4),
                  child: Text('${c['cuerpo']}',
                      style: TextStyle(
                          fontSize: 12,
                          height: 1.45,
                          color: letra.withValues(alpha: 0.75))),
                ),
            ],
          ),
        );
      case 'boton':
        return Padding(
          padding: const EdgeInsets.fromLTRB(12, 2, 12, 12),
          child: Align(
            alignment: Alignment.centerLeft,
            child: Container(
              height: 34,
              padding: const EdgeInsets.symmetric(horizontal: 14),
              decoration: BoxDecoration(
                color: acento,
                borderRadius: BorderRadius.circular(10),
              ),
              child: Center(
                child: Text('${c['texto'] ?? 'Botón'}',
                    style: const TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w600,
                        color: Color(0xFF07231B))),
              ),
            ),
          ),
        );
      case 'carrusel':
        final fotos = ((c['fotos'] as List?) ?? []).map((e) => '$e').toList();
        return Padding(
          padding: const EdgeInsets.fromLTRB(12, 2, 0, 12),
          child: SizedBox(
            height: 78,
            child: ListView.separated(
              scrollDirection: Axis.horizontal,
              itemCount: fotos.isEmpty ? 1 : fotos.length,
              separatorBuilder: (_, __) => const SizedBox(width: 7),
              itemBuilder: (_, i) => SizedBox(
                width: 104,
                child: fotos.isEmpty
                    ? const Foto(relacion: 4 / 3, radio: 10)
                    : Foto(url: fotos[i], relacion: 4 / 3, radio: 10),
              ),
            ),
          ),
        );
      case 'video':
        final url = (c['url'] ?? '').toString();
        return Padding(
          padding: const EdgeInsets.fromLTRB(12, 2, 12, 12),
          child: AspectRatio(
            aspectRatio: 16 / 9,
            child: Container(
              decoration: BoxDecoration(
                color: const Color(0xFF000814).withValues(alpha: 0.5),
                borderRadius: BorderRadius.circular(12),
                border: Border.all(
                    color: letra.withValues(alpha: 0.12), width: Diales.linea),
              ),
              child: Center(
                child: url.isEmpty
                    ? Text('Sin video',
                        style: TextStyle(
                            fontSize: 11, color: letra.withValues(alpha: 0.6)))
                    : Ico('video', color: acento, tam: 22),
              ),
            ),
          ),
        );
      case 'seccion':
        return Padding(
          padding: const EdgeInsets.fromLTRB(12, 2, 12, 12),
          child: Container(
            padding: const EdgeInsets.all(11),
            decoration: BoxDecoration(
              color: letra.withValues(alpha: 0.05),
              borderRadius: BorderRadius.circular(12),
              border: Border.all(
                  color: letra.withValues(alpha: 0.10), width: Diales.linea),
            ),
            child: Row(
              children: [
                Ico('capas', color: acento, tam: 15),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    'Aquí sale "${c['fuente'] ?? 'contenido'}" '
                    '(${c['mostrar'] ?? 'lista'}), al día desde tu panel.',
                    style: TextStyle(
                        fontSize: 11, color: letra.withValues(alpha: 0.78)),
                  ),
                ),
              ],
            ),
          ),
        );
      default:
        return const SizedBox();
    }
  }
}

// ───────────────────────── lista de bloques editables ──────────────────────
class _ListaBloques extends StatelessWidget {
  final List<Map<String, dynamic>> bloques;
  final bool puedeEditar;
  final void Function(Map<String, dynamic>) alEditar;

  const _ListaBloques(
      {required this.bloques, required this.puedeEditar, required this.alEditar});

  @override
  Widget build(BuildContext context) {
    final p = Casa.de(context).paleta;
    if (bloques.isEmpty) {
      return const Vacio(
        icono: 'capas',
        texto: 'Esta pantalla no tiene bloques.',
        queHacer: 'Los bloques son los textos, fotos y botones que ve el cliente.',
      );
    }
    return Bloque(
      titulo: 'Lo que lleva esta pantalla',
      nota: 'Toca un bloque para cambiarlo',
      icono: 'capas',
      children: [
        for (final (i, b) in bloques.indexed) ...[
          if (i > 0) const Padding(padding: EdgeInsets.symmetric(vertical: 4), child: Linea()),
          Hundible(
            alTocar: puedeEditar ? () => alEditar(b) : null,
            haptico: HapticoTipo.seleccion,
            paraLectores: 'Bloque de ${b['tipo']}',
            construye: (_, __) => Padding(
              padding: const EdgeInsets.symmetric(vertical: 7),
              child: Row(
                children: [
                  Ico('arrastrar', color: p.texto3, tam: 15),
                  const SizedBox(width: 10),
                  Ico(_icono('${b['tipo']}'), color: p.acento, tam: Diales.icono),
                  const SizedBox(width: 9),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(_resumen(b),
                            style: Letra.chico(p).copyWith(color: p.texto),
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis),
                        Text(_PaginaState._comoSeLlama('${b['tipo']}'),
                            style: Letra.nota(p)),
                      ],
                    ),
                  ),
                  if (b['visible'] == false) const Senal('Escondido', tipo: 'callado'),
                  if (puedeEditar) ...[
                    const SizedBox(width: 6),
                    Ico('lapiz', color: p.texto3, tam: 15),
                  ],
                ],
              ),
            ),
          ),
        ],
      ],
    );
  }

  static String _icono(String tipo) => switch (tipo) {
        'texto' => 'pendientes',
        'imagen' => 'foto',
        'boton' => 'punto',
        'carrusel' => 'capas',
        'video' => 'video',
        'seccion' => 'capas',
        _ => 'punto',
      };

  static String _resumen(Map<String, dynamic> b) {
    final c = (b['contenido'] as Map?)?.cast<String, dynamic>() ?? {};
    for (final k in ['titulo', 'texto', 'fuente', 'texto_alt']) {
      final v = c[k];
      if (v != null && '$v'.trim().isNotEmpty) return '$v';
    }
    if (c['url'] != null && '${c['url']}'.isNotEmpty) return 'Imagen puesta';
    final fotos = (c['fotos'] as List?) ?? [];
    if (fotos.isNotEmpty) return '${fotos.length} fotos';
    return 'Sin contenido';
  }
}

// ───────────────────────── formulario de bloque ─────────────────────────────
class _FormBloque extends StatefulWidget {
  final Map<String, dynamic> bloque;
  final void Function(String, {String tipo}) alListo;
  const _FormBloque({required this.bloque, required this.alListo});

  @override
  State<_FormBloque> createState() => _FormBloqueState();
}

class _FormBloqueState extends State<_FormBloque> {
  late Map<String, dynamic> _c =
      ((widget.bloque['contenido'] as Map?)?.cast<String, dynamic>() ?? {});
  final Map<String, TextEditingController> _ctrl = {};
  late bool _visible = widget.bloque['visible'] != false;
  bool _guardando = false;
  String? _error;

  List<String> get _claves => switch ('${widget.bloque['tipo']}') {
        'texto' => ['titulo', 'cuerpo'],
        'boton' => ['texto', 'destino'],
        'imagen' => ['texto_alt'],
        'video' => ['url'],
        'seccion' => ['fuente', 'mostrar'],
        _ => [],
      };

  static String _etiqueta(String k) => switch (k) {
        'titulo' => 'Título',
        'cuerpo' => 'Texto',
        'texto' => 'Qué dice el botón',
        'destino' => 'A dónde lleva',
        'texto_alt' => 'Qué se ve en la foto',
        'url' => 'Liga del video',
        'fuente' => 'Qué contenido saca',
        'mostrar' => 'Cómo lo acomoda',
        _ => k,
      };

  @override
  void initState() {
    super.initState();
    for (final k in _claves) {
      _ctrl[k] = TextEditingController(text: '${_c[k] ?? ''}');
    }
  }

  @override
  void dispose() {
    for (final c in _ctrl.values) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _guarda() async {
    final nuevo = Map<String, dynamic>.from(_c);
    for (final k in _claves) {
      final t = _ctrl[k]!.text.trim();
      nuevo[k] = t.isEmpty ? null : t;
    }
    setState(() {
      _guardando = true;
      _error = null;
    });
    try {
      await Api.yo.patch('/canvas/bloques/${widget.bloque['id']}', {
        'contenido': nuevo,
        'visible': _visible,
      });
      widget.alListo('Se guardó el bloque. Ya se ve así en la app.');
    } on ErrorDeCasa catch (e) {
      if (!mounted) return;
      setState(() {
        _guardando = false;
        _error = e.mensaje;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final p = Casa.de(context).paleta;
    final tipo = '${widget.bloque['tipo']}';

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          children: [
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('Se ve en la app', style: Letra.subtitulo(p)),
                  Text('Apágalo para esconderlo sin borrarlo', style: Letra.nota(p)),
                ],
              ),
            ),
            Interruptor(
              prendido: _visible,
              paraLectores: 'Mostrar este bloque',
              alCambiar: (v) => setState(() => _visible = v),
            ),
          ],
        ),
        const SizedBox(height: Diales.aire),

        if (tipo == 'imagen') ...[
          Text('La foto', style: Letra.nota(p)),
          const SizedBox(height: 6),
          Foto(url: _c['url']?.toString(), relacion: 16 / 9, alt: 'Foto del bloque'),
          const SizedBox(height: 8),
          Row(
            children: [
              BotonSubirFoto(
                texto: 'Cambiar la foto',
                carpeta: 'pagina',
                alSubir: (url) => setState(() => _c = {..._c, 'url': url}),
                alFallar: (m) => setState(() => _error = m),
              ),
            ],
          ),
          const SizedBox(height: Diales.aire),
        ],

        if (tipo == 'carrusel') ...[
          Text('Las fotos del carrusel', style: Letra.nota(p)),
          const SizedBox(height: 6),
          Wrap(
            spacing: 7,
            runSpacing: 7,
            children: [
              for (final (i, f) in (((_c['fotos'] as List?) ?? []).indexed))
                SizedBox(
                  width: 92,
                  child: Column(
                    children: [
                      Foto(url: '$f', relacion: 1, radio: 10),
                      const SizedBox(height: 4),
                      Boton('Quitar',
                          secundario: true,
                          tono: Tono.callado,
                          alTocar: () => setState(() {
                                final l = [...((_c['fotos'] as List?) ?? [])]..removeAt(i);
                                _c = {..._c, 'fotos': l};
                              })),
                    ],
                  ),
                ),
            ],
          ),
          const SizedBox(height: 8),
          BotonSubirFoto(
            texto: 'Agregar foto',
            carpeta: 'pagina',
            alSubir: (url) => setState(() {
              final l = [...((_c['fotos'] as List?) ?? []), url];
              _c = {..._c, 'fotos': l};
            }),
            alFallar: (m) => setState(() => _error = m),
          ),
          const SizedBox(height: Diales.aire),
        ],

        for (final k in _claves) ...[
          Campo(
            etiqueta: _etiqueta(k),
            control: _ctrl[k]!,
            lineas: k == 'cuerpo' ? 3 : 1,
          ),
          const SizedBox(height: 12),
        ],

        if (_error != null) ...[
          Recado(_error!, tipo: 'mal'),
          const SizedBox(height: 12),
        ],

        Align(
          alignment: Alignment.centerLeft,
          child: Boton(_guardando ? 'Guardando' : 'Guardar',
              icono: 'guardar',
              cargando: _guardando,
              alTocar: _guardando ? null : _guarda),
        ),
      ],
    );
  }
}

// ───────────────────────── pestaña Marca ────────────────────────────────────
class _Marca extends StatefulWidget {
  final Map<String, dynamic> marca;
  final Map<String, dynamic> defecto;
  final bool puedePublicar;
  final Future<void> Function() alGuardar;

  const _Marca({
    required this.marca,
    required this.defecto,
    required this.puedePublicar,
    required this.alGuardar,
  });

  @override
  State<_Marca> createState() => _MarcaState();
}

class _MarcaState extends State<_Marca> {
  late final Map<String, TextEditingController> _ctrl = {
    for (final k in const [
      'logo_texto', 'acento', 'acento2', 'oscuro_fondo',
      'titulo_portada', 'bajada_portada'
    ])
      k: TextEditingController(text: '${widget.marca[k] ?? ''}'),
  };
  bool _guardando = false;
  String? _error;
  String? _bien;

  @override
  void dispose() {
    for (final c in _ctrl.values) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _guarda() async {
    setState(() {
      _guardando = true;
      _error = null;
      _bien = null;
    });
    try {
      await Api.yo.put('/canvas/marca', {
        for (final e in _ctrl.entries)
          e.key: e.value.text.trim().isEmpty ? null : e.value.text.trim(),
      });
      await widget.alGuardar();
      if (!mounted) return;
      setState(() {
        _guardando = false;
        _bien = 'Se publicó. Tus clientes ya lo ven así.';
      });
    } on ErrorDeCasa catch (e) {
      if (!mounted) return;
      setState(() {
        _guardando = false;
        _error = e.mensaje;
      });
    }
  }

  Future<void> _restaura() async {
    setState(() => _guardando = true);
    try {
      await Api.yo.post('/canvas/restaurar', {'que': 'marca'});
      await widget.alGuardar();
      if (!mounted) return;
      for (final k in _ctrl.keys) {
        _ctrl[k]!.text = '${widget.defecto[k] ?? ''}';
      }
      setState(() {
        _guardando = false;
        _bien = 'La marca volvió a como estaba de origen.';
      });
    } on ErrorDeCasa catch (e) {
      if (!mounted) return;
      setState(() {
        _guardando = false;
        _error = e.mensaje;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final p = Casa.de(context).paleta;
    return Bloque(
      titulo: 'Tu marca en la app',
      nota: 'Colores y textos de portada. El panel también se pinta con esto.',
      icono: 'foto',
      children: [
        if (!widget.puedePublicar)
          const Recado('Tu acceso te deja ver la marca, pero no publicarla.',
              tipo: 'cuidado')
        else ...[
          Campo(etiqueta: 'Letras del logo', control: _ctrl['logo_texto']!,
              pista: 'NE'),
          const SizedBox(height: 12),
          _CampoColor(
              etiqueta: 'Color principal',
              control: _ctrl['acento']!,
              ayuda: 'Vivo y luminoso. Nada lavado, nada dorado ni arena.'),
          const SizedBox(height: 12),
          _CampoColor(etiqueta: 'Segundo color', control: _ctrl['acento2']!),
          const SizedBox(height: 12),
          _CampoColor(
              etiqueta: 'Fondo oscuro',
              control: _ctrl['oscuro_fondo']!,
              ayuda: 'Oscuro con matiz: azul noche, bosque, vino o grafito. Nunca negro.'),
          const SizedBox(height: 12),
          Campo(etiqueta: 'Título de la portada', control: _ctrl['titulo_portada']!),
          const SizedBox(height: 12),
          Campo(
              etiqueta: 'Bajada de la portada',
              control: _ctrl['bajada_portada']!,
              lineas: 2),
          const SizedBox(height: Diales.aire),

          if (_error != null) ...[
            Recado(_error!, tipo: 'mal'),
            const SizedBox(height: 12),
          ],
          if (_bien != null) ...[
            Recado(_bien!, tipo: 'bien'),
            const SizedBox(height: 12),
          ],

          Row(
            children: [
              Boton(_guardando ? 'Publicando' : 'Publicar',
                  icono: 'guardar',
                  cargando: _guardando,
                  alTocar: _guardando ? null : _guarda),
              const SizedBox(width: 8),
              Boton('Restaurar lo original',
                  icono: 'refrescar',
                  secundario: true,
                  tono: Tono.callado,
                  alTocar: _guardando ? null : _restaura),
            ],
          ),
          const SizedBox(height: Diales.aireChico),
          Text(
            'La casa revisa los colores: si uno sale lavado, muy oscuro o entra '
            'en los dorados y arenas, no se publica y te dice por qué.',
            style: Letra.nota(p),
          ),
        ],
      ],
    );
  }
}

class _CampoColor extends StatefulWidget {
  final String etiqueta;
  final TextEditingController control;
  final String? ayuda;
  const _CampoColor({required this.etiqueta, required this.control, this.ayuda});

  @override
  State<_CampoColor> createState() => _CampoColorState();
}

class _CampoColorState extends State<_CampoColor> {
  @override
  void initState() {
    super.initState();
    widget.control.addListener(_cambio);
  }

  void _cambio() => setState(() {});

  @override
  void dispose() {
    widget.control.removeListener(_cambio);
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final p = Casa.de(context).paleta;
    final m = RegExp(r'^#?([0-9a-fA-F]{6})$').firstMatch(widget.control.text.trim());
    final c = m == null
        ? null
        : Color(0xFF000000 | int.parse(m.group(1)!, radix: 16));

    return Row(
      crossAxisAlignment: CrossAxisAlignment.end,
      children: [
        Expanded(
          child: Campo(
              etiqueta: widget.etiqueta,
              control: widget.control,
              pista: '#2EE0AE'),
        ),
        const SizedBox(width: 10),
        Padding(
          padding: const EdgeInsets.only(bottom: 3),
          child: Container(
            width: 40,
            height: 40,
            decoration: BoxDecoration(
              color: c ?? p.superficie2,
              borderRadius: BorderRadius.circular(Diales.radio),
              border: Border.all(color: p.lineaFuerte, width: Diales.linea),
            ),
            child: c == null
                ? Center(child: Ico('alerta', color: p.texto3, tam: 14))
                : null,
          ),
        ),
      ],
    );
  }
}

// ───────────────────────── pestaña Secciones públicas ───────────────────────
class _Secciones extends StatefulWidget {
  final Map<String, dynamic> marca;
  final bool puedePublicar;
  final Future<void> Function() alGuardar;
  const _Secciones(
      {required this.marca, required this.puedePublicar, required this.alGuardar});

  @override
  State<_Secciones> createState() => _SeccionesState();
}

class _SeccionesState extends State<_Secciones> {
  late Map<String, dynamic> _sec = {
    ...(((widget.marca['secciones_publicas'] as Map?) ?? {}).cast<String, dynamic>()),
  };
  bool _guardando = false;
  String? _error;
  String? _bien;

  static const _nombres = {
    'portada': 'Portada',
    'catalogo': 'Lo que vendes',
    'promociones': 'Promociones',
    'citas': 'Agendar cita',
    'contacto': 'Contacto y sucursales',
  };

  Future<void> _guarda() async {
    setState(() {
      _guardando = true;
      _error = null;
      _bien = null;
    });
    try {
      await Api.yo.put('/canvas/marca', {'secciones_publicas': _sec});
      await widget.alGuardar();
      if (!mounted) return;
      setState(() {
        _guardando = false;
        _bien = 'Se publicó lo que se ve en la app.';
      });
    } on ErrorDeCasa catch (e) {
      if (!mounted) return;
      setState(() {
        _guardando = false;
        _error = e.mensaje;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final p = Casa.de(context).paleta;
    return Bloque(
      titulo: 'Qué se ve en la app',
      nota: 'Prende o apaga cada sección pública',
      icono: 'ojo',
      children: [
        for (final e in _nombres.entries) ...[
          Row(
            children: [
              Expanded(
                child: Text(e.value,
                    style: Letra.chico(p).copyWith(color: p.texto)),
              ),
              Text(_sec[e.key] == false ? 'Apagada' : 'Prendida',
                  style: Letra.nota(p)),
              Interruptor(
                prendido: _sec[e.key] != false,
                paraLectores: e.value,
                alCambiar: widget.puedePublicar
                    ? (v) => setState(() => _sec = {..._sec, e.key: v})
                    : null,
              ),
            ],
          ),
          const Linea(),
        ],
        const SizedBox(height: Diales.aire),
        if (_error != null) ...[
          Recado(_error!, tipo: 'mal'),
          const SizedBox(height: 12),
        ],
        if (_bien != null) ...[
          Recado(_bien!, tipo: 'bien'),
          const SizedBox(height: 12),
        ],
        if (widget.puedePublicar)
          Align(
            alignment: Alignment.centerLeft,
            child: Boton(_guardando ? 'Publicando' : 'Publicar',
                icono: 'guardar',
                cargando: _guardando,
                alTocar: _guardando ? null : _guarda),
          ),
      ],
    );
  }
}
