import 'package:flutter/widgets.dart';

import '../casa/diales.dart';
import '../casa/piezas.dart';
import '../casa/tema.dart';
import '../datos/api.dart';
import '../marco/marco.dart';
import 'piezas_pantalla.dart';
import 'subir.dart';

/// NIVEL 3 — "Avisos al celular" (Web Push con llaves VAPID propias).
/// A todos, a un grupo o a una persona; ahora o programados. Con imagen y liga.
/// El dueño ve cuántos llegaron y cuántos se abrieron. Plantillas guardadas.
/// DOBLE CONFIRMACIÓN antes de mandar a todos.
class Avisos extends StatefulWidget {
  const Avisos({super.key});
  @override
  State<Avisos> createState() => _AvisosState();
}

class _AvisosState extends State<Avisos> {
  List<Map<String, dynamic>> _avisos = [];
  List<Map<String, dynamic>> _plantillas = [];
  Map<String, dynamic> _suscritos = {};
  bool _cargando = true;
  String? _error;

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
      final r = await Api.yo.get('/avisos');
      final pl = await Api.yo.get('/avisos/plantillas');
      final s = await Api.yo.get('/avisos/suscritos');
      if (!mounted) return;
      setState(() {
        _avisos = ((r['filas'] ?? []) as List)
            .map((e) => (e as Map).cast<String, dynamic>())
            .toList();
        _plantillas = ((pl['plantillas'] ?? []) as List)
            .map((e) => (e as Map).cast<String, dynamic>())
            .toList();
        _suscritos = s;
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

  void _nuevo({Map<String, dynamic>? desdePlantilla, Map<String, dynamic>? aviso}) {
    final ctrl = MarcoCtrl.de(context);
    ctrl.abreInspector(
      aviso == null ? 'Nuevo aviso' : '${aviso['titulo']}',
      _FormAviso(
        aviso: aviso,
        plantilla: desdePlantilla,
        grupos: ((_suscritos['por_grupo'] as List?) ?? [])
            .map((e) => '${(e as Map)['grupo']}')
            .toList(),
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
    final puedeCrear = Api.yo.puedo('avisos', 'crear');
    final total = (_suscritos['total'] as num?)?.toInt() ?? 0;
    final apagados = (_suscritos['apagados'] as num?)?.toInt() ?? 0;

    return Cuerpo(
      children: [
        TituloSeccion(
          'Avisos al celular',
          icono: 'avisos',
          nota: 'Mándale un aviso a quien usa tu app',
          acciones: [
            if (puedeCrear)
              Padding(
                padding: const EdgeInsets.only(left: 6),
                child: Boton('Nuevo aviso', icono: 'mas', alTocar: () => _nuevo()),
              ),
          ],
        ),
        const SizedBox(height: Diales.aire),

        if (_error != null) ...[
          Recado(_error!, tipo: 'mal'),
          const SizedBox(height: Diales.aire),
        ],

        if (_cargando)
          const SiluetaLista(cuantos: 5)
        else ...[
          // a cuántos les llega
          Bloque(
            titulo: 'A quién le llega',
            icono: 'clientes',
            children: [
              Dato('Con avisos prendidos', '${total - apagados}'),
              Dato('Con avisos apagados', '$apagados'),
              for (final g in ((_suscritos['por_grupo'] as List?) ?? []))
                Padding(
                  padding: const EdgeInsets.only(bottom: 9),
                  child: Row(
                    children: [
                      Expanded(
                        child: Text('Grupo "${(g as Map)['grupo']}"',
                            style: Letra.nota(p)),
                      ),
                      const SizedBox(width: 8),
                      Text('${g['c']}',
                          style: Letra.chico(p).copyWith(color: p.texto)),
                    ],
                  ),
                ),
              if (total == 0)
                Text(
                  'Todavía nadie ha prendido los avisos en la app. '
                  'Cuando alguien los prenda, aparece aquí.',
                  style: Letra.nota(p),
                ),
            ],
          ),
          const SizedBox(height: Diales.aireChico),

          if (_plantillas.isNotEmpty) ...[
            Bloque(
              titulo: 'Tus plantillas',
              nota: 'Toca una para mandarla sin volver a escribirla',
              icono: 'guardar',
              children: [
                Wrap(
                  spacing: 6,
                  runSpacing: 4,
                  children: [
                    for (final t in _plantillas)
                      Pastilla('${t['nombre']}',
                          icono: 'avisos',
                          alTocar: puedeCrear ? () => _nuevo(desdePlantilla: t) : null),
                  ],
                ),
              ],
            ),
            const SizedBox(height: Diales.aireChico),
          ],

          Text('Lo que has mandado', style: Letra.subtitulo(p)),
          const SizedBox(height: Diales.aireChico),

          if (_avisos.isEmpty)
            Vacio(
              icono: 'avisos',
              texto: 'No has mandado avisos.',
              queHacer: 'Manda el primero: "Tu pedido ya está listo", por ejemplo.',
              boton: puedeCrear
                  ? Boton('Nuevo aviso', icono: 'mas', alTocar: () => _nuevo())
                  : null,
            )
          else
            Tarjeta(
              relleno: EdgeInsets.zero,
              hijo: Column(
                children: [
                  for (final (i, a) in _avisos.indexed) ...[
                    if (i > 0) const Linea(),
                    Hundible(
                      alTocar: () => _nuevo(aviso: a),
                      haptico: HapticoTipo.seleccion,
                      paraLectores: '${a['titulo']}',
                      construye: (_, __) => Padding(
                        padding: const EdgeInsets.symmetric(
                            horizontal: Diales.aire, vertical: 11),
                        child: Row(
                          children: [
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text('${a['titulo']}',
                                      style: Letra.subtitulo(p),
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis),
                                  Text(_resumen(a),
                                      style: Letra.nota(p),
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis),
                                ],
                              ),
                            ),
                            const SizedBox(width: 10),
                            Senal(
                              switch ('${a['estado']}') {
                                'enviado' => 'Enviado',
                                'programado' => 'Programado',
                                'fallo' => 'Falló',
                                _ => 'Borrador',
                              },
                              tipo: switch ('${a['estado']}') {
                                'enviado' => 'bien',
                                'programado' => 'cuidado',
                                'fallo' => 'mal',
                                _ => 'callado',
                              },
                            ),
                          ],
                        ),
                      ),
                    ),
                  ],
                ],
              ),
            ),
        ],
      ],
    );
  }

  static String _resumen(Map<String, dynamic> a) {
    final destino = (a['destino'] as Map?) ?? {};
    final aQuien = switch ('${destino['tipo']}') {
      'grupo' => 'al grupo "${destino['valor']}"',
      'persona' => 'a una persona',
      _ => 'a todos',
    };
    if (a['estado'] == 'enviado') {
      return '$aQuien · llegó a ${a['entregados'] ?? 0}, '
          'lo abrieron ${a['abiertos'] ?? 0}'
          '${(a['fallidos'] ?? 0) != 0 ? ', falló en ${a['fallidos']}' : ''} · '
          '${cuando(a['enviado_en'])}';
    }
    if (a['estado'] == 'programado') {
      return '$aQuien · sale ${cuando(a['programado_para'])}';
    }
    return '$aQuien · sin mandar';
  }
}

// ───────────────────────── formulario de aviso ──────────────────────────────
class _FormAviso extends StatefulWidget {
  final Map<String, dynamic>? aviso;
  final Map<String, dynamic>? plantilla;
  final List<String> grupos;
  final void Function(String, {String tipo}) alListo;

  const _FormAviso({
    this.aviso,
    this.plantilla,
    required this.grupos,
    required this.alListo,
  });

  @override
  State<_FormAviso> createState() => _FormAvisoState();
}

class _FormAvisoState extends State<_FormAviso> {
  late final _titulo = TextEditingController(
      text: '${widget.aviso?['titulo'] ?? widget.plantilla?['titulo'] ?? ''}');
  late final _cuerpo = TextEditingController(
      text: '${widget.aviso?['cuerpo'] ?? widget.plantilla?['cuerpo'] ?? ''}');
  late final _liga = TextEditingController(
      text: '${widget.aviso?['liga'] ?? widget.plantilla?['liga'] ?? ''}');
  late final _cuando = TextEditingController(
      text: widget.aviso?['programado_para'] == null
          ? ''
          : '${widget.aviso!['programado_para']}'.substring(0, 16).replaceFirst('T', ' '));
  late final _nombrePlantilla = TextEditingController();

  late String? _imagen =
      widget.aviso?['imagen']?.toString() ?? widget.plantilla?['imagen']?.toString();
  late String _tipoDestino =
      '${((widget.aviso?['destino'] as Map?) ?? {})['tipo'] ?? 'todos'}';
  late String? _grupo =
      ((widget.aviso?['destino'] as Map?) ?? {})['valor']?.toString();
  late final _persona = TextEditingController(
      text: '${((widget.aviso?['destino'] as Map?) ?? {})['valor'] ?? ''}');

  bool _guardando = false;
  String? _error;
  String? _confirmaTexto;
  String? _idGuardado;
  bool _guardarPlantilla = false;

  bool get _yaEnviado => widget.aviso?['estado'] == 'enviado';

  @override
  void initState() {
    super.initState();
    _idGuardado = widget.aviso?['id']?.toString();
  }

  @override
  void dispose() {
    _titulo.dispose();
    _cuerpo.dispose();
    _liga.dispose();
    _cuando.dispose();
    _persona.dispose();
    _nombrePlantilla.dispose();
    super.dispose();
  }

  Map<String, dynamic> get _destino => switch (_tipoDestino) {
        'grupo' => {'tipo': 'grupo', 'valor': _grupo},
        'persona' => {'tipo': 'persona', 'valor': _persona.text.trim()},
        _ => {'tipo': 'todos'},
      };

  Future<String?> _guarda({bool programado = false}) async {
    if (_titulo.text.trim().isEmpty) {
      setState(() => _error = 'No se guardó porque falta el título del aviso.');
      return null;
    }
    if (_tipoDestino == 'grupo' && (_grupo == null || _grupo!.isEmpty)) {
      setState(() => _error = 'Escoge a qué grupo le va.');
      return null;
    }
    if (programado && _cuando.text.trim().isEmpty) {
      setState(() => _error = 'Dime a qué hora sale.');
      return null;
    }
    setState(() {
      _guardando = true;
      _error = null;
    });
    try {
      final r = await Api.yo.post('/avisos', {
        'titulo': _titulo.text.trim(),
        'cuerpo': _cuerpo.text.trim(),
        'imagen': _imagen,
        'liga': _liga.text.trim(),
        'destino': _destino,
        if (programado)
          'programado_para':
              DateTime.parse(_cuando.text.trim().replaceFirst(' ', 'T')).toUtc().toIso8601String(),
      });
      final id = (r['aviso'] as Map)['id'].toString();
      if (_guardarPlantilla && _nombrePlantilla.text.trim().isNotEmpty) {
        await Api.yo.post('/avisos/plantillas', {
          'nombre': _nombrePlantilla.text.trim(),
          'titulo': _titulo.text.trim(),
          'cuerpo': _cuerpo.text.trim(),
          'imagen': _imagen,
          'liga': _liga.text.trim(),
        });
      }
      if (!mounted) return null;
      setState(() {
        _guardando = false;
        _idGuardado = id;
      });
      return id;
    } on ErrorDeCasa catch (e) {
      if (!mounted) return null;
      setState(() {
        _guardando = false;
        _error = e.mensaje;
      });
      return null;
    }
  }

  Future<void> _manda({bool confirmado = false}) async {
    var id = _idGuardado;
    if (id == null || widget.aviso == null) {
      id = await _guarda();
      if (id == null) return;
    }
    setState(() {
      _guardando = true;
      _error = null;
    });
    try {
      final r = await Api.yo
          .post('/avisos/$id/enviar', {if (confirmado) 'confirmo': true});
      final entregados = (r['entregados'] as num?)?.toInt() ?? 0;
      final fallidos = (r['fallidos'] as num?)?.toInt() ?? 0;
      widget.alListo(
          'Aviso mandado: llegó a $entregados'
          '${fallidos > 0 ? ' y falló en $fallidos' : ''}.',
          tipo: entregados > 0 ? 'bien' : 'cuidado');
    } on ErrorDeCasa catch (e) {
      if (!mounted) return;
      if (e.pideConfirmar) {
        // doble confirmación antes de mandar a todos
        setState(() {
          _guardando = false;
          _confirmaTexto = e.mensaje;
        });
        return;
      }
      setState(() {
        _guardando = false;
        _error = e.mensaje;
      });
    }
  }

  Future<void> _programa() async {
    final id = await _guarda(programado: true);
    if (id == null) return;
    widget.alListo('Aviso programado para ${cuando(_cuando.text.replaceFirst(' ', 'T'))}.');
  }

  @override
  Widget build(BuildContext context) {
    final p = Casa.de(context).paleta;
    final puedePublicar = Api.yo.puedo('avisos', 'publicar');

    if (_yaEnviado) {
      final a = widget.aviso!;
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Bloque(
            titulo: 'Cómo le fue',
            icono: 'avisos',
            children: [
              Dato('Llegó a', '${a['entregados'] ?? 0} ${(a['entregados'] ?? 0) == 1 ? 'celular' : 'celulares'}'),
              Dato('Lo abrieron', '${a['abiertos'] ?? 0}'),
              Dato('Falló en', '${a['fallidos'] ?? 0}'),
              Dato('Cuándo salió', cuando(a['enviado_en'])),
              Dato('Lo mandó', '${a['creado_por'] ?? '—'}'),
            ],
          ),
          const SizedBox(height: Diales.aire),
          Text('${a['titulo']}', style: Letra.subtitulo(p)),
          if ((a['cuerpo'] ?? '').toString().isNotEmpty) ...[
            const SizedBox(height: 4),
            Text('${a['cuerpo']}', style: Letra.chico(p)),
          ],
          if ((a['imagen'] ?? '').toString().isNotEmpty) ...[
            const SizedBox(height: Diales.aireChico),
            Foto(url: '${a['imagen']}', relacion: 16 / 9),
          ],
        ],
      );
    }

    if (_confirmaTexto != null) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Recado(_confirmaTexto!, tipo: 'cuidado'),
          const SizedBox(height: Diales.aire),
          Text('"${_titulo.text.trim()}"', style: Letra.subtitulo(p)),
          if (_cuerpo.text.trim().isNotEmpty)
            Padding(
              padding: const EdgeInsets.only(top: 4),
              child: Text(_cuerpo.text.trim(), style: Letra.chico(p)),
            ),
          const SizedBox(height: Diales.aire),
          Row(
            children: [
              Boton('Sí, mandarlo a todos',
                  icono: 'avisos',
                  cargando: _guardando,
                  alTocar: _guardando ? null : () => _manda(confirmado: true)),
              const SizedBox(width: 8),
              Boton('Mejor no',
                  secundario: true,
                  tono: Tono.callado,
                  alTocar: () => setState(() => _confirmaTexto = null)),
            ],
          ),
        ],
      );
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Campo(
            etiqueta: 'Título *',
            control: _titulo,
            pista: 'Tu pedido ya está listo'),
        const SizedBox(height: 12),
        Campo(
            etiqueta: 'Qué dice',
            control: _cuerpo,
            lineas: 3,
            pista: 'Pásale por él cuando quieras.'),
        const SizedBox(height: 12),
        Campo(
            etiqueta: 'A qué pantalla lleva',
            control: _liga,
            pista: '/pedidos'),
        const SizedBox(height: Diales.aire),

        Text('Imagen (si quieres)', style: Letra.nota(p)),
        const SizedBox(height: 6),
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            SizedBox(
                width: 100,
                child: Foto(url: _imagen, relacion: 16 / 9, alt: 'Imagen del aviso')),
            const SizedBox(width: 10),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  BotonSubirFoto(
                    texto: _imagen == null ? 'Subir imagen' : 'Cambiarla',
                    carpeta: 'avisos',
                    alSubir: (url) => setState(() => _imagen = url),
                    alFallar: (m) => setState(() => _error = m),
                  ),
                  if (_imagen != null) ...[
                    const SizedBox(height: 6),
                    Boton('Quitarla',
                        secundario: true,
                        tono: Tono.callado,
                        alTocar: () => setState(() => _imagen = null)),
                  ],
                ],
              ),
            ),
          ],
        ),
        const SizedBox(height: Diales.aire),

        Text('A quién le llega', style: Letra.nota(p)),
        const SizedBox(height: 6),
        Wrap(
          spacing: 6,
          children: [
            Pastilla('A todos',
                activa: _tipoDestino == 'todos',
                alTocar: () => setState(() => _tipoDestino = 'todos')),
            if (widget.grupos.isNotEmpty)
              Pastilla('A un grupo',
                  activa: _tipoDestino == 'grupo',
                  alTocar: () => setState(() => _tipoDestino = 'grupo')),
            Pastilla('A una persona',
                activa: _tipoDestino == 'persona',
                alTocar: () => setState(() => _tipoDestino = 'persona')),
          ],
        ),
        if (_tipoDestino == 'grupo') ...[
          const SizedBox(height: 8),
          Wrap(
            spacing: 6,
            children: [
              for (final g in widget.grupos)
                Pastilla(g,
                    activa: _grupo == g, alTocar: () => setState(() => _grupo = g)),
            ],
          ),
        ],
        if (_tipoDestino == 'persona') ...[
          const SizedBox(height: 10),
          Campo(
              etiqueta: 'Quién',
              control: _persona,
              pista: 'Su identificador en la app'),
        ],

        const SizedBox(height: Diales.aire),
        Campo(
            etiqueta: 'Para después (si lo quieres programado)',
            control: _cuando,
            pista: '2026-12-05 09:00'),
        const SizedBox(height: Diales.aireChico),

        Row(
          children: [
            Expanded(
              child: Text('Guardarlo también como plantilla', style: Letra.chico(p)),
            ),
            Interruptor(
              prendido: _guardarPlantilla,
              paraLectores: 'Guardar como plantilla',
              alCambiar: (v) => setState(() => _guardarPlantilla = v),
            ),
          ],
        ),
        if (_guardarPlantilla) ...[
          const SizedBox(height: 6),
          Campo(
              etiqueta: 'Cómo le pones a la plantilla',
              control: _nombrePlantilla,
              pista: 'Pedido listo'),
        ],

        if (_error != null) ...[
          const SizedBox(height: Diales.aire),
          Recado(_error!, tipo: 'mal'),
        ],

        const SizedBox(height: Diales.aire),
        if (!puedePublicar)
          const Recado('Tu acceso te deja escribir avisos, pero no mandarlos.',
              tipo: 'cuidado')
        else
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              Boton('Mandar ahora',
                  icono: 'avisos',
                  cargando: _guardando,
                  alTocar: _guardando ? null : () => _manda()),
              if (_cuando.text.trim().isNotEmpty)
                Boton('Programarlo',
                    icono: 'reloj',
                    secundario: true,
                    alTocar: _guardando ? null : _programa),
              Boton('Solo guardarlo',
                  icono: 'guardar',
                  secundario: true,
                  tono: Tono.callado,
                  alTocar: _guardando
                      ? null
                      : () async {
                          final id = await _guarda();
                          if (id != null) widget.alListo('Aviso guardado sin mandar.');
                        }),
            ],
          ),
      ],
    );
  }
}
