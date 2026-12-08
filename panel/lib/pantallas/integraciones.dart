import 'package:flutter/widgets.dart';
import 'package:web/web.dart' as web;

import '../casa/diales.dart';
import '../casa/piezas.dart';
import '../casa/tema.dart';
import '../datos/api.dart';
import '../marco/marco.dart';
import 'piezas_pantalla.dart';

/// NIVEL 2 — "Tus cuentas": el dueño conecta SUS PROPIAS cuentas (Drive, Gmail,
/// Calendar, Notion) como fuentes de conocimiento. Nunca las de la casa.
/// Si el servicio no puede, se dice con su respuesta real, sin adornar.
class Integraciones extends StatefulWidget {
  const Integraciones({super.key});
  @override
  State<Integraciones> createState() => _IntegracionesState();
}

class _IntegracionesState extends State<Integraciones> {
  List<Map<String, dynamic>> _cuentas = [];
  bool _cargando = true;
  String? _error;
  String? _servicio;
  String? _servicioDetalle;
  String? _trabajando;
  String? _detalleReal;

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
      final r = await Api.yo.get('/integraciones');
      if (!mounted) return;
      setState(() {
        _cuentas = ((r['integraciones'] ?? []) as List)
            .map((e) => (e as Map).cast<String, dynamic>())
            .toList();
        _servicio = '${r['servicio']}';
        _servicioDetalle = r['servicio_detalle']?.toString();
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

  Future<void> _conecta(Map<String, dynamic> c) async {
    final ctrl = MarcoCtrl.de(context);
    setState(() {
      _trabajando = '${c['app']}';
      _detalleReal = null;
    });
    try {
      final r = await Api.yo.post('/integraciones/conectar', {'app': c['app']});
      final liga = r['liga_autorizacion']?.toString();
      if (!mounted) return;
      setState(() => _trabajando = null);
      if (liga != null && liga.isNotEmpty) {
        web.window.open(liga, '_blank');
        ctrl.avisa('Se abrió la autorización de ${c['nombre']} en otra pestaña. '
            'Autoriza con tu cuenta y regresa.');
      } else {
        ctrl.avisa('${c['nombre']} no regresó liga de autorización.', tipo: 'cuidado');
      }
      await _trae();
    } on ErrorDeCasa catch (e) {
      if (!mounted) return;
      setState(() {
        _trabajando = null;
        // la respuesta REAL del servicio, para no fingir que funcionó
        _detalleReal = e.extra['detalle_real']?.toString();
      });
      ctrl.avisa(e.mensaje, tipo: 'mal');
    }
  }

  Future<void> _desconecta(Map<String, dynamic> c) async {
    final ctrl = MarcoCtrl.de(context);
    setState(() => _trabajando = '${c['app']}');
    try {
      await Api.yo.post('/integraciones/desconectar', {'app': c['app']});
      ctrl.avisa('Se desconectó ${c['nombre']}.', tipo: 'cuidado');
      await _trae();
    } on ErrorDeCasa catch (e) {
      ctrl.avisa(e.mensaje, tipo: 'mal');
    } finally {
      if (mounted) setState(() => _trabajando = null);
    }
  }

  @override
  Widget build(BuildContext context) {
    final p = Casa.de(context).paleta;
    final puedeEditar = Api.yo.puedo('integraciones', 'editar');

    return Cuerpo(
      children: [
        TituloSeccion(
          'Tus cuentas',
          icono: 'integraciones',
          nota: 'Conecta tus propias cuentas como fuentes de información',
          acciones: [
            BotonIcono('refrescar', paraLectores: 'Volver a revisar', alTocar: _trae),
          ],
        ),
        const SizedBox(height: Diales.aire),

        const Recado(
            'Son TUS cuentas, no las nuestras. Lo que conectes aquí lo puedes '
            'desconectar cuando quieras.',
            tipo: 'cuidado'),
        const SizedBox(height: Diales.aire),

        if (_error != null) ...[
          Recado(_error!, tipo: 'mal'),
          const SizedBox(height: Diales.aire),
        ],

        if (_servicio == 'no responde') ...[
          Recado(
              'El servicio de conexiones no está contestando'
              '${_servicioDetalle != null ? ': $_servicioDetalle' : ''}. '
              'Inténtalo más tarde.',
              tipo: 'mal'),
          const SizedBox(height: Diales.aire),
        ],

        if (_detalleReal != null) ...[
          Bloque(
            titulo: 'Lo que contestó el servicio',
            nota: 'Tal cual, sin adornar',
            icono: 'alerta',
            children: [
              Text(_detalleReal!, style: Letra.nota(p), maxLines: 8),
            ],
          ),
          const SizedBox(height: Diales.aire),
        ],

        if (_cargando)
          const SiluetaLista(cuantos: 4)
        else
          Tarjeta(
            relleno: EdgeInsets.zero,
            hijo: Column(
              children: [
                for (final (i, c) in _cuentas.indexed) ...[
                  if (i > 0) const Linea(),
                  Padding(
                    padding: const EdgeInsets.symmetric(
                        horizontal: Diales.aire, vertical: 12),
                    child: Row(
                      children: [
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text('${c['nombre']}',
                                  style: Letra.subtitulo(p),
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis),
                              Text(
                                switch ('${c['estado']}') {
                                  'conectada' =>
                                    'Conectada · revisada ${hace(c['actualizado'])}',
                                  'pendiente' =>
                                    'Falta que autorices en la otra pestaña',
                                  _ => 'Sin conectar',
                                },
                                style: Letra.nota(p),
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                              ),
                            ],
                          ),
                        ),
                        const SizedBox(width: 10),
                        Senal(
                          switch ('${c['estado']}') {
                            'conectada' => 'Conectada',
                            'pendiente' => 'A medias',
                            _ => 'Apagada',
                          },
                          tipo: switch ('${c['estado']}') {
                            'conectada' => 'bien',
                            'pendiente' => 'cuidado',
                            _ => 'callado',
                          },
                        ),
                        if (puedeEditar) ...[
                          const SizedBox(width: 8),
                          if (c['estado'] == 'desconectada')
                            Boton('Conectar',
                                icono: 'enlace',
                                secundario: true,
                                cargando: _trabajando == '${c['app']}',
                                alTocar: _trabajando != null ? null : () => _conecta(c))
                          else
                            Boton('Desconectar',
                                secundario: true,
                                tono: Tono.callado,
                                cargando: _trabajando == '${c['app']}',
                                alTocar:
                                    _trabajando != null ? null : () => _desconecta(c)),
                        ],
                      ],
                    ),
                  ),
                ],
              ],
            ),
          ),
      ],
    );
  }
}
