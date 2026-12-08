import 'package:flutter/widgets.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:latlong2/latlong.dart';

import '../casa/diales.dart';
import '../casa/iconos.dart';
import '../casa/piezas.dart';
import '../casa/tema.dart';
import '../datos/api.dart';
import '../marco/marco.dart';
import 'piezas_pantalla.dart';

/// NIVEL 4 — Mapa y zonas, con OpenStreetMap (sin llaves de pago).
/// Ubicaciones, ZONAS DE COBERTURA QUE SE DIBUJAN y se guardan con su
/// regla y precio, rutas, y geocercas con aviso.
class Mapas extends StatefulWidget {
  const Mapas({super.key});
  @override
  State<Mapas> createState() => _MapasState();
}

class _MapasState extends State<Mapas> {
  List<Map<String, dynamic>> _ubicaciones = [];
  List<Map<String, dynamic>> _zonas = [];
  List<Map<String, dynamic>> _rutas = [];
  List<Map<String, dynamic>> _geocercas = [];
  bool _cargando = true;
  String? _error;

  /// Dibujando una zona nueva: los puntos que va tocando el dueño.
  bool _dibujando = false;
  final List<LatLng> _puntos = [];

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
      final u = await Api.yo.lista('ubicaciones');
      final z = await Api.yo.lista('zonas');
      final r = await Api.yo.lista('rutas');
      final g = await Api.yo.lista('geocercas');
      if (!mounted) return;
      setState(() {
        _ubicaciones = u;
        _zonas = z;
        _rutas = r;
        _geocercas = g;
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

  LatLng get _centro {
    if (_ubicaciones.isNotEmpty) {
      final u = _ubicaciones.first;
      return LatLng(
          (u['lat'] as num).toDouble(), (u['lng'] as num).toDouble());
    }
    return const LatLng(20.6736, -103.344);
  }

  static List<LatLng> _poli(Object? p) {
    final l = (p as List?) ?? [];
    return l
        .map((e) {
          final par = (e as List);
          return LatLng((par[0] as num).toDouble(), (par[1] as num).toDouble());
        })
        .toList();
  }

  static Color _color(Object? hex, Color pordefecto) {
    if (hex is! String) return pordefecto;
    final m = RegExp(r'^#?([0-9a-fA-F]{6})$').firstMatch(hex.trim());
    if (m == null) return pordefecto;
    return Color(0xFF000000 | int.parse(m.group(1)!, radix: 16));
  }

  void _guardaZona() {
    if (_puntos.length < 3) {
      MarcoCtrl.de(context).avisa(
          'Una zona necesita al menos 3 esquinas. Toca el mapa para marcarlas.',
          tipo: 'cuidado');
      return;
    }
    final ctrl = MarcoCtrl.de(context);
    ctrl.abreInspector(
      'Guardar la zona',
      _FormZona(
        puntos: _puntos.map((p) => [p.latitude, p.longitude]).toList(),
        alListo: (recado) {
          ctrl.avisa(recado);
          ctrl.cierraInspector();
          setState(() {
            _dibujando = false;
            _puntos.clear();
          });
          _trae();
        },
      ),
    );
  }

  void _abreZona(Map<String, dynamic> z) {
    final ctrl = MarcoCtrl.de(context);
    ctrl.abreInspector(
      '${z['nombre']}',
      _FormZona(
        zona: z,
        puntos: ((z['poligono'] as List?) ?? []).cast<dynamic>(),
        alListo: (recado) {
          ctrl.avisa(recado);
          ctrl.cierraInspector();
          _trae();
        },
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final p = Casa.de(context).paleta;
    final puedeCrear = Api.yo.puedo('mapas', 'crear');

    return Cuerpo(
      anchoMaximo: 1320,
      children: [
        TituloSeccion(
          'Mapa y zonas',
          icono: 'mapas',
          nota: 'Tus puntos, hasta dónde llegas y cuánto cobras por zona',
          acciones: [
            if (puedeCrear)
              Padding(
                padding: const EdgeInsets.only(left: 6),
                child: _dibujando
                    ? Boton('Guardar la zona',
                        icono: 'guardar', alTocar: _guardaZona)
                    : Boton('Dibujar una zona',
                        icono: 'mas',
                        alTocar: () => setState(() {
                              _dibujando = true;
                              _puntos.clear();
                            })),
              ),
            if (_dibujando)
              Padding(
                padding: const EdgeInsets.only(left: 6),
                child: Boton('Cancelar',
                    secundario: true,
                    tono: Tono.callado,
                    alTocar: () => setState(() {
                          _dibujando = false;
                          _puntos.clear();
                        })),
              ),
          ],
        ),
        const SizedBox(height: Diales.aire),

        if (_error != null) ...[
          Recado(_error!, tipo: 'mal'),
          const SizedBox(height: Diales.aire),
        ],

        if (_dibujando) ...[
          Recado(
              'Toca el mapa para marcar las esquinas de la zona '
              '(${_puntos.length} ${_puntos.length == 1 ? 'esquina' : 'esquinas'}). '
              'Con 3 o más ya la puedes guardar.',
              tipo: 'cuidado'),
          const SizedBox(height: Diales.aireChico),
        ],

        if (_cargando)
          const Silueta(alto: 380, radio: Diales.radioTarjeta)
        else
          ClipRRect(
            borderRadius: BorderRadius.circular(Diales.radioTarjeta),
            child: Container(
              height: 420,
              decoration: BoxDecoration(
                border: Border.all(color: p.linea, width: Diales.linea),
                borderRadius: BorderRadius.circular(Diales.radioTarjeta),
              ),
              child: FlutterMap(
                options: MapOptions(
                  initialCenter: _centro,
                  initialZoom: 12,
                  onTap: _dibujando
                      ? (_, punto) => setState(() => _puntos.add(punto))
                      : null,
                ),
                children: [
                  TileLayer(
                    urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
                    userAgentPackageName: 'mx.vforge.panelmaestro',
                    maxZoom: 19,
                  ),
                  // zonas guardadas
                  PolygonLayer(
                    polygons: [
                      for (final z in _zonas)
                        Polygon(
                          points: _poli(z['poligono']),
                          color: _color(z['color'], p.acento).withValues(alpha: 0.18),
                          borderColor: _color(z['color'], p.acento),
                          borderStrokeWidth: 1.5,
                        ),
                      if (_puntos.length >= 3)
                        Polygon(
                          points: _puntos,
                          color: p.acento2.withValues(alpha: 0.22),
                          borderColor: p.acento2,
                          borderStrokeWidth: 1.5,
                        ),
                    ],
                  ),
                  // rutas
                  PolylineLayer(
                    polylines: [
                      for (final r in _rutas)
                        Polyline(
                          points: _poli(r['puntos']),
                          color: p.acento2,
                          strokeWidth: 2.5,
                        ),
                    ],
                  ),
                  // puntos
                  MarkerLayer(
                    markers: [
                      for (final u in _ubicaciones)
                        Marker(
                          point: LatLng((u['lat'] as num).toDouble(),
                              (u['lng'] as num).toDouble()),
                          width: 30,
                          height: 30,
                          child: _Punto(etiqueta: '${u['nombre']}', color: p.acento),
                        ),
                      for (final pt in _puntos)
                        Marker(
                          point: pt,
                          width: 14,
                          height: 14,
                          child: Container(
                            decoration: BoxDecoration(
                              color: p.acento2,
                              shape: BoxShape.circle,
                              border: Border.all(
                                  color: const Color(0xFFFFFFFF), width: 1.5),
                            ),
                          ),
                        ),
                    ],
                  ),
                ],
              ),
            ),
          ),

        const SizedBox(height: Diales.aire),
        Text('Mapas de OpenStreetMap, sin costo por uso.', style: Letra.nota(p)),
        const SizedBox(height: Diales.aire),

        // zonas
        Bloque(
          titulo: 'Tus zonas',
          nota: 'Hasta dónde llegas y con qué regla',
          icono: 'mapas',
          children: [
            if (_zonas.isEmpty)
              Text('No has dibujado zonas. Usa "Dibujar una zona".',
                  style: Letra.chico(p))
            else
              for (final (i, z) in _zonas.indexed) ...[
                if (i > 0) const Padding(
                    padding: EdgeInsets.symmetric(vertical: 3), child: Linea()),
                Hundible(
                  alTocar: Api.yo.puedo('mapas', 'editar') ? () => _abreZona(z) : null,
                  haptico: HapticoTipo.seleccion,
                  paraLectores: '${z['nombre']}',
                  construye: (_, __) => Padding(
                    padding: const EdgeInsets.symmetric(vertical: 7),
                    child: Row(
                      children: [
                        Container(
                          width: 12,
                          height: 12,
                          decoration: BoxDecoration(
                            color: _color(z['color'], p.acento),
                            borderRadius: BorderRadius.circular(3),
                          ),
                        ),
                        const SizedBox(width: 10),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text('${z['nombre']}',
                                  style: Letra.chico(p).copyWith(color: p.texto)),
                              Text(_lineaZona(z), style: Letra.nota(p)),
                            ],
                          ),
                        ),
                        Ico('derecha', color: p.texto3, tam: 14),
                      ],
                    ),
                  ),
                ),
              ],
          ],
        ),
        const SizedBox(height: Diales.aireChico),

        // geocercas
        Bloque(
          titulo: 'Avísame cuando entren o salgan',
          nota: 'Sobre las zonas que dibujaste',
          icono: 'campana',
          children: [
            if (_geocercas.isEmpty)
              Text('No tienes avisos de entrada ni salida.', style: Letra.chico(p))
            else
              for (final g in _geocercas)
                Padding(
                  padding: const EdgeInsets.only(bottom: 7),
                  child: Row(
                    children: [
                      Expanded(
                        child: Text('${g['nombre']}',
                            style: Letra.chico(p).copyWith(color: p.texto)),
                      ),
                      Senal(
                          switch ('${g['aviso_al']}') {
                            'entrar' => 'Al entrar',
                            'salir' => 'Al salir',
                            _ => 'Al entrar y salir',
                          },
                          tipo: g['activa'] == true ? 'bien' : 'callado'),
                    ],
                  ),
                ),
          ],
        ),
        const SizedBox(height: Diales.aireChico),

        // rutas
        Bloque(
          titulo: 'Rutas',
          icono: 'donde',
          children: [
            if (_rutas.isEmpty)
              Text('No hay rutas trazadas.', style: Letra.chico(p))
            else
              for (final r in _rutas)
                Padding(
                  padding: const EdgeInsets.only(bottom: 7),
                  child: Row(
                    children: [
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text('${r['nombre']}',
                                style: Letra.chico(p).copyWith(color: p.texto)),
                            Text(
                                '${r['responsable'] ?? 'Sin responsable'} · '
                                '${((r['puntos'] as List?) ?? []).length} paradas',
                                style: Letra.nota(p)),
                          ],
                        ),
                      ),
                      Senal(_estadoRuta(r['estado']),
                          tipo: r['estado'] == 'en curso' ? 'cuidado' : 'callado'),
                    ],
                  ),
                ),
          ],
        ),
      ],
    );
  }
}

String _lineaZona(Map<String, dynamic> z) {
  final regla = '${z['regla'] ?? ''}'.trim();
  final precio = numero(z['precio']) ?? 0;
  if (regla.isEmpty) return precio == 0 ? 'Sin costo' : pesos(z['precio']);
  if (precio == 0) return regla;
  return '$regla · ${pesos(z['precio'])}';
}

String _estadoRuta(Object? estado) {
  return switch ('$estado') {
    'en curso' => 'En curso',
    'planeada' => 'Planeada',
    'hecha' || 'terminada' => 'Terminada',
    _ => (estado == null || '$estado'.isEmpty) ? 'Sin estado' : '$estado',
  };
}

class _Punto extends StatelessWidget {
  final String etiqueta;
  final Color color;
  const _Punto({required this.etiqueta, required this.color});

  @override
  Widget build(BuildContext context) {
    return Semantics(
      label: etiqueta,
      child: Container(
        decoration: BoxDecoration(
          color: color,
          shape: BoxShape.circle,
          border: Border.all(color: const Color(0xFFFFFFFF), width: 2),
          boxShadow: [
            BoxShadow(
                color: const Color(0xFF000814).withValues(alpha: 0.4),
                blurRadius: 6,
                offset: const Offset(0, 2)),
          ],
        ),
      ),
    );
  }
}

// ───────────────────────── guardar / editar una zona ────────────────────────
class _FormZona extends StatefulWidget {
  final Map<String, dynamic>? zona;
  final List<dynamic> puntos;
  final void Function(String) alListo;
  const _FormZona({this.zona, required this.puntos, required this.alListo});

  @override
  State<_FormZona> createState() => _FormZonaState();
}

class _FormZonaState extends State<_FormZona> {
  late final _nombre = TextEditingController(text: '${widget.zona?['nombre'] ?? ''}');
  late final _regla = TextEditingController(text: '${widget.zona?['regla'] ?? ''}');
  late final _precio =
      TextEditingController(text: '${widget.zona?['precio'] ?? '0'}');
  late String _color = '${widget.zona?['color'] ?? '#2EE0AE'}';
  bool _guardando = false;
  bool _confirmaBorrar = false;
  String? _error;

  static const _colores = ['#2EE0AE', '#4A8CFF', '#FF6B6B', '#FFC24A', '#B98CFF'];

  @override
  void dispose() {
    _nombre.dispose();
    _regla.dispose();
    _precio.dispose();
    super.dispose();
  }

  Future<void> _guarda() async {
    if (_nombre.text.trim().isEmpty) {
      setState(() => _error = 'No se guardó porque falta el nombre de la zona.');
      return;
    }
    final precio = double.tryParse(_precio.text.trim());
    if (precio == null) {
      setState(() => _error = 'El precio tiene que ser un número.');
      return;
    }
    setState(() {
      _guardando = true;
      _error = null;
    });
    try {
      final datos = {
        'nombre': _nombre.text.trim(),
        'poligono': widget.puntos,
        'regla': _regla.text.trim(),
        'precio': precio,
        'color': _color,
      };
      if (widget.zona == null) {
        await Api.yo.agrega('zonas', datos);
        widget.alListo('Se guardó la zona "${_nombre.text.trim()}".');
      } else {
        await Api.yo.cambia('zonas', '${widget.zona!['id']}', datos);
        widget.alListo('Se guardó la zona "${_nombre.text.trim()}".');
      }
    } on ErrorDeCasa catch (e) {
      if (!mounted) return;
      setState(() {
        _guardando = false;
        _error = e.mensaje;
      });
    }
  }

  Future<void> _borra() async {
    setState(() => _guardando = true);
    try {
      await Api.yo.quita('zonas', '${widget.zona!['id']}');
      widget.alListo('Se borró la zona. Está en la Papelera.');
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
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Dato('Esquinas marcadas', '${widget.puntos.length}'),
        const SizedBox(height: Diales.aireChico),
        Campo(etiqueta: 'Cómo se llama la zona *', control: _nombre,
            pista: 'Zona centro'),
        const SizedBox(height: 12),
        Campo(etiqueta: 'La regla de esta zona', control: _regla,
            pista: 'Entrega sin costo'),
        const SizedBox(height: 12),
        Campo(etiqueta: 'Cuánto cobras aquí', control: _precio,
            pista: '0', tipo: TextInputType.number),
        const SizedBox(height: Diales.aire),
        Text('Con qué color se ve', style: Letra.nota(p)),
        const SizedBox(height: 6),
        Row(
          children: [
            for (final c in _colores)
              Padding(
                padding: const EdgeInsets.only(right: 7),
                child: Hundible(
                  haptico: HapticoTipo.seleccion,
                  paraLectores: 'Color $c',
                  alTocar: () => setState(() => _color = c),
                  construye: (_, __) => Container(
                    width: 30,
                    height: 30,
                    decoration: BoxDecoration(
                      color: Color(0xFF000000 | int.parse(c.substring(1), radix: 16)),
                      borderRadius: BorderRadius.circular(9),
                      border: Border.all(
                          color: _color == c ? p.texto : p.linea,
                          width: _color == c ? 2 : Diales.linea),
                    ),
                  ),
                ),
              ),
          ],
        ),
        if (_error != null) ...[
          const SizedBox(height: Diales.aire),
          Recado(_error!, tipo: 'mal'),
        ],
        const SizedBox(height: Diales.aire),
        Align(
          alignment: Alignment.centerLeft,
          child: Boton(_guardando ? 'Guardando' : 'Guardar la zona',
              icono: 'guardar',
              cargando: _guardando,
              alTocar: _guardando ? null : _guarda),
        ),
        if (widget.zona != null && Api.yo.puedo('mapas', 'borrar')) ...[
          const SizedBox(height: Diales.aireGrande),
          const Linea(),
          const SizedBox(height: Diales.aire),
          if (!_confirmaBorrar)
            Align(
              alignment: Alignment.centerLeft,
              child: Boton('Borrar la zona',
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
    );
  }
}
