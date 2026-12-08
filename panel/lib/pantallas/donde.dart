import 'dart:async';

import 'package:flutter/widgets.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:latlong2/latlong.dart';

import '../casa/diales.dart';
import '../casa/piezas.dart';
import '../casa/tema.dart';
import '../datos/api.dart';
import 'piezas_pantalla.dart';

/// NIVEL 4 — "Dónde andan": las posiciones que reporta la app, en vivo.
/// Se refresca solo cada 20 segundos (nada de que el dueño le pique).
class Donde extends StatefulWidget {
  const Donde({super.key});
  @override
  State<Donde> createState() => _DondeState();
}

class _DondeState extends State<Donde> {
  List<Map<String, dynamic>> _moviles = [];
  List<LatLng> _rastro = [];
  String? _siguiendo;
  bool _cargando = true;
  String? _error;
  Timer? _reloj;

  @override
  void initState() {
    super.initState();
    _trae();
    _reloj = Timer.periodic(const Duration(seconds: 20), (_) => _trae(callado: true));
  }

  @override
  void dispose() {
    _reloj?.cancel();
    super.dispose();
  }

  Future<void> _trae({bool callado = false}) async {
    if (!callado) setState(() => _cargando = true);
    try {
      final r = await Api.yo.get('/movil/donde');
      if (!mounted) return;
      setState(() {
        _moviles = ((r['moviles'] ?? []) as List)
            .map((e) => (e as Map).cast<String, dynamic>())
            .toList();
        _cargando = false;
        _error = null;
      });
      if (_siguiendo != null) await _traeRastro(_siguiendo!);
    } on ErrorDeCasa catch (e) {
      if (!mounted) return;
      setState(() {
        _cargando = false;
        _error = e.mensaje;
      });
    }
  }

  Future<void> _traeRastro(String movil) async {
    try {
      final r = await Api.yo.get('/movil/rastro', {'movil': movil});
      if (!mounted) return;
      setState(() {
        _rastro = ((r['rastro'] ?? []) as List)
            .map((e) => LatLng(((e as Map)['lat'] as num).toDouble(),
                (e['lng'] as num).toDouble()))
            .toList();
      });
    } on ErrorDeCasa {
      // el rastro no es crítico
    }
  }

  LatLng get _centro {
    if (_moviles.isNotEmpty) {
      final m = _moviles.first;
      return LatLng((m['lat'] as num).toDouble(), (m['lng'] as num).toDouble());
    }
    return const LatLng(20.6736, -103.344);
  }

  @override
  Widget build(BuildContext context) {
    final p = Casa.de(context).paleta;

    return Cuerpo(
      anchoMaximo: 1320,
      children: [
        TituloSeccion(
          'Dónde andan',
          icono: 'donde',
          nota: 'Se actualiza solo cada 20 segundos',
          acciones: [
            BotonIcono('refrescar', paraLectores: 'Ver ahora', alTocar: () => _trae()),
          ],
        ),
        const SizedBox(height: Diales.aire),

        if (_error != null) ...[
          Recado(_error!, tipo: 'mal'),
          const SizedBox(height: Diales.aire),
        ],

        if (_cargando)
          const Silueta(alto: 360, radio: Diales.radioTarjeta)
        else if (_moviles.isEmpty)
          const Vacio(
            icono: 'donde',
            texto: 'Nadie está reportando su posición.',
            queHacer: 'Cuando tu gente use la app con el permiso de ubicación prendido, '
                'aquí los ves moverse.',
          )
        else ...[
          ClipRRect(
            borderRadius: BorderRadius.circular(Diales.radioTarjeta),
            child: Container(
              height: 400,
              decoration: BoxDecoration(
                border: Border.all(color: p.linea, width: Diales.linea),
                borderRadius: BorderRadius.circular(Diales.radioTarjeta),
              ),
              child: FlutterMap(
                options: MapOptions(initialCenter: _centro, initialZoom: 12),
                children: [
                  TileLayer(
                    urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
                    userAgentPackageName: 'mx.vforge.panelmaestro',
                    maxZoom: 19,
                  ),
                  if (_rastro.length > 1)
                    PolylineLayer(
                      polylines: [
                        Polyline(points: _rastro, color: p.acento2, strokeWidth: 2.5),
                      ],
                    ),
                  MarkerLayer(
                    markers: [
                      for (final m in _moviles)
                        Marker(
                          point: LatLng((m['lat'] as num).toDouble(),
                              (m['lng'] as num).toDouble()),
                          width: 34,
                          height: 34,
                          child: Semantics(
                            label: '${m['movil']}',
                            child: Container(
                              decoration: BoxDecoration(
                                color: ((m['hace_minutos'] as num?)?.toInt() ?? 999) <= 10
                                    ? p.bien
                                    : p.cuidado,
                                shape: BoxShape.circle,
                                border: Border.all(
                                    color: const Color(0xFFFFFFFF), width: 2.5),
                                boxShadow: [
                                  BoxShadow(
                                      color: const Color(0xFF000814)
                                          .withValues(alpha: 0.45),
                                      blurRadius: 7,
                                      offset: const Offset(0, 2)),
                                ],
                              ),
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

          Bloque(
            titulo: 'Quién anda en la calle',
            nota: 'Toca a alguien para ver por dónde pasó hoy',
            icono: 'donde',
            children: [
              for (final (i, m) in _moviles.indexed) ...[
                if (i > 0) const Padding(
                    padding: EdgeInsets.symmetric(vertical: 3), child: Linea()),
                Hundible(
                  haptico: HapticoTipo.seleccion,
                  paraLectores: '${m['movil']}',
                  alTocar: () {
                    setState(() {
                      _siguiendo = _siguiendo == '${m['movil']}' ? null : '${m['movil']}';
                      if (_siguiendo == null) _rastro = [];
                    });
                    if (_siguiendo != null) _traeRastro(_siguiendo!);
                  },
                  construye: (_, __) => Padding(
                    padding: const EdgeInsets.symmetric(vertical: 7),
                    child: Row(
                      children: [
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text('${m['movil']}',
                                  style: Letra.chico(p).copyWith(
                                      color: p.texto,
                                      fontWeight: _siguiendo == '${m['movil']}'
                                          ? FontWeight.w700
                                          : FontWeight.w400)),
                              Text('Se reportó ${hace(m['cuando'])}',
                                  style: Letra.nota(p)),
                            ],
                          ),
                        ),
                        Senal(
                            ((m['hace_minutos'] as num?)?.toInt() ?? 999) <= 10
                                ? 'En movimiento'
                                : 'Sin reportar',
                            tipo: ((m['hace_minutos'] as num?)?.toInt() ?? 999) <= 10
                                ? 'bien'
                                : 'cuidado'),
                      ],
                    ),
                  ),
                ),
              ],
            ],
          ),
        ],
      ],
    );
  }
}
