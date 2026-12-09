import 'dart:async';

import 'package:flutter/widgets.dart';

import '../casa/diales.dart';
import '../casa/piezas.dart';
import '../casa/tema.dart';
import '../datos/api.dart';
import '../marco/marco.dart';
import 'piezas_pantalla.dart';

/// Soporte en vivo de RideMe (Luis, 8-dic-2026: "lígale una IA para soporte en tiempo real").
/// La IA contesta al momento y se presenta como IA; cuando hace falta pasa la conversación
/// a una persona. En cuanto el dueño contesta aquí, la conversación queda en sus manos.
class Soporte extends StatefulWidget {
  const Soporte({super.key});
  @override
  State<Soporte> createState() => _SoporteState();
}

class _SoporteState extends State<Soporte> {
  List<Map<String, dynamic>> _mensajes = [];
  bool _cargando = true;
  String? _error;
  String? _hilo;
  final _respuesta = TextEditingController();
  bool _mandando = false;
  Map<String, Map<String, dynamic>> _modos = {};
  Timer? _vivo;

  @override
  void initState() {
    super.initState();
    _trae();
    // En vivo: se refresca solo mientras la pantalla está abierta.
    _vivo = Timer.periodic(const Duration(seconds: 5), (_) => _trae(callado: true));
  }

  Future<void> _modo(String modo) async {
    if (_hilo == null) return;
    final ctrl = MarcoCtrl.de(context);
    try {
      await Api.yo.post('/rideme/soporte-modo', {'hilo': _hilo, 'modo': modo});
      ctrl.avisa(modo == 'ia' ? 'La IA sigue con esta conversación.' : 'Conversación cerrada.', tipo: 'bien');
      ctrl.recargaContadores();
      if (modo == 'cerrado') setState(() => _hilo = null);
      await _trae();
    } on ErrorDeCasa catch (e) {
      ctrl.avisa(e.mensaje, tipo: 'mal');
    }
  }

  @override
  void dispose() {
    _vivo?.cancel();
    _respuesta.dispose();
    super.dispose();
  }

  Future<void> _trae({bool callado = false}) async {
    if (!callado) {
      setState(() {
        _cargando = true;
        _error = null;
      });
    }
    try {
      final m = await Api.yo.lista('mensajes', limite: 500);
      Map<String, Map<String, dynamic>> modos = _modos;
      try {
        final h = await Api.yo.get('/rideme/soporte-hilos');
        modos = {
          for (final x in ((h['hilos'] ?? []) as List).cast<Map>())
            '${x['hilo']}': x.cast<String, dynamic>()
        };
      } on ErrorDeCasa catch (_) {}
      if (!mounted) return;
      setState(() {
        _mensajes = m;
        _modos = modos;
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

  /// Un renglón por conversación, con su último mensaje.
  List<({String hilo, String cliente, String ultimo, bool sinLeer, Object? cuando})>
      get _hilos {
    final mapa = <String, List<Map<String, dynamic>>>{};
    for (final m in _mensajes) {
      (mapa['${m['hilo']}'] ??= []).add(m);
    }
    final lista = mapa.entries.map((e) {
      final ordenados = [...e.value]..sort((a, b) =>
          '${a['cuando']}'.compareTo('${b['cuando']}'));
      final ultimo = ordenados.last;
      final sinLeer = ordenados
          .any((m) => m['leido'] != true && m['por_persona'] != true);
      return (
        hilo: e.key,
        cliente: '${ultimo['cliente_nombre'] ?? 'Alguien'}',
        ultimo: '${ultimo['texto']}',
        sinLeer: sinLeer,
        cuando: ultimo['cuando'],
      );
    }).toList();
    lista.sort((a, b) => '${b.cuando}'.compareTo('${a.cuando}'));
    return lista;
  }

  List<Map<String, dynamic>> _delHilo(String hilo) {
    final l = _mensajes.where((m) => '${m['hilo']}' == hilo).toList();
    l.sort((a, b) => '${a['cuando']}'.compareTo('${b['cuando']}'));
    return l;
  }

  Future<void> _contesta() async {
    if (_respuesta.text.trim().isEmpty || _hilo == null) return;
    final ctrl = MarcoCtrl.de(context);
    final nombre = (Api.yo.quienSoy?['nombre'] ?? 'El negocio').toString();
    setState(() => _mandando = true);
    try {
      await Api.yo.agrega('mensajes', {
        'hilo': _hilo,
        'cliente_nombre': nombre,
        'texto': _respuesta.text.trim(),
        'por_persona': true,
        'leido': true,
      });
      // lo que llegó del cliente queda marcado como leído
      for (final m in _delHilo(_hilo!)) {
        if (m['leido'] != true && m['por_persona'] != true) {
          await Api.yo.cambia('mensajes', '${m['id']}', {'leido': true});
        }
      }
      _respuesta.clear();
      ctrl.recargaContadores();
      await _trae();
    } on ErrorDeCasa catch (e) {
      ctrl.avisa(e.mensaje, tipo: 'mal');
    } finally {
      if (mounted) setState(() => _mandando = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final casa = Casa.de(context);
    final p = casa.paleta;
    final puedeContestar = Api.yo.puedo('soporte', 'crear');

    if (_hilo != null) {
      final conv = _delHilo(_hilo!);
      final cliente = conv.isEmpty
          ? 'Conversación'
          : '${conv.firstWhere((m) => m['por_persona'] != true,
              orElse: () => conv.first)['cliente_nombre']}';
      return Cuerpo(
        children: [
          Row(
            children: [
              BotonIcono('izquierda',
                  paraLectores: 'Volver a los mensajes',
                  alTocar: () => setState(() => _hilo = null)),
              Expanded(
                child: TituloSeccion(cliente,
                    nota: _modos[_hilo]?['modo'] == 'persona'
                        ? 'La llevas tú: la IA ya no contesta${_modos[_hilo]?['motivo'] != null ? ' · ${_modos[_hilo]!['motivo']}' : ''}'
                        : 'La IA contesta al momento. Si escribes tú, la conversación queda en tus manos.'),
              ),
              if (puedeContestar && _modos[_hilo]?['modo'] == 'persona')
                Boton('Que la IA siga', secundario: true, tono: Tono.callado, alTocar: () => _modo('ia')),
              if (puedeContestar) ...[
                const SizedBox(width: 8),
                Boton('Cerrar', secundario: true, tono: Tono.callado, alTocar: () => _modo('cerrado')),
              ],
            ],
          ),
          const SizedBox(height: Diales.aire),

          for (final m in conv)
            Align(
              alignment: m['por_persona'] == true
                  ? Alignment.centerRight
                  : Alignment.centerLeft,
              child: ConstrainedBox(
                constraints: BoxConstraints(maxWidth: casa.ancho * 0.72),
                child: Container(
                  margin: const EdgeInsets.only(bottom: 9),
                  padding: const EdgeInsets.symmetric(horizontal: 13, vertical: 10),
                  decoration: BoxDecoration(
                    color: m['autor'] == 'ia'
                        ? p.acento2.withValues(alpha: p.esOscuro ? 0.09 : 0.07)
                        : m['por_persona'] == true
                            ? p.acento.withValues(alpha: p.esOscuro ? 0.17 : 0.11)
                            : p.superficie,
                    borderRadius: BorderRadius.circular(14),
                    border: Border.all(
                        color: m['por_persona'] == true
                            ? p.acento.withValues(alpha: 0.35)
                            : p.linea,
                        width: Diales.linea),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text('${m['texto']}',
                          style: Letra.chico(p).copyWith(color: p.texto)),
                      const SizedBox(height: 3),
                      Text(
                          '${m['autor'] == 'ia' ? 'Asistente (IA)' : m['por_persona'] == true ? m['cliente_nombre'] : 'Cliente'}'
                          ' · ${cuando(m['cuando'])}',
                          style: Letra.nota(p)),
                    ],
                  ),
                ),
              ),
            ),

          const SizedBox(height: Diales.aire),
          if (!puedeContestar)
            const Recado('Tu acceso te deja leer los mensajes, pero no contestar.',
                tipo: 'cuidado')
          else
            Row(
              crossAxisAlignment: CrossAxisAlignment.end,
              children: [
                Expanded(
                  child: Campo(
                    etiqueta: 'Tu respuesta',
                    control: _respuesta,
                    lineas: 2,
                    pista: 'Escríbele con tus palabras',
                    alEnviar: (_) => _contesta(),
                  ),
                ),
                const SizedBox(width: 8),
                Padding(
                  padding: const EdgeInsets.only(bottom: 3),
                  child: Boton('Contestar',
                      icono: 'soporte',
                      cargando: _mandando,
                      alTocar: _mandando ? null : _contesta),
                ),
              ],
            ),
        ],
      );
    }

    return Cuerpo(
      children: [
        TituloSeccion(
          'Soporte en vivo',
          icono: 'soporte',
          nota: 'Lo que te escriben pasajeros y conductores desde la app',
          acciones: [
            BotonIcono('refrescar', paraLectores: 'Volver a cargar', alTocar: _trae),
          ],
        ),
        const SizedBox(height: Diales.aire),

        const Recado('La IA contesta al momento con los datos reales de cada quien y dice que es IA. '
            'Cuando alguien necesita a una persona (dinero, objetos olvidados, quejas, seguridad) '
            'aquí te sale "Sin contestar" y te llega un correo. Lo que tú escribes le aparece al momento en la app.',
            tipo: 'cuidado'),
        const SizedBox(height: Diales.aire),

        if (_error != null)
          Recado(_error!, tipo: 'mal')
        else if (_cargando)
          const SiluetaLista(cuantos: 4)
        else if (_hilos.isEmpty)
          const Vacio(
            icono: 'soporte',
            texto: 'Nadie te ha escrito.',
            queHacer: 'Cuando alguien te mande un mensaje desde la app, aparece aquí.',
          )
        else
          Tarjeta(
            relleno: EdgeInsets.zero,
            hijo: Column(
              children: [
                for (final (i, h) in _hilos.indexed) ...[
                  if (i > 0) const Linea(),
                  Hundible(
                    alTocar: () => setState(() => _hilo = h.hilo),
                    haptico: HapticoTipo.seleccion,
                    paraLectores: 'Conversación con ${h.cliente}',
                    construye: (_, __) => Padding(
                      padding: const EdgeInsets.symmetric(
                          horizontal: Diales.aire, vertical: 11),
                      child: Row(
                        children: [
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(h.cliente,
                                    style: Letra.subtitulo(p),
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis),
                                Text(h.ultimo,
                                    style: Letra.nota(p),
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis),
                              ],
                            ),
                          ),
                          const SizedBox(width: 10),
                          Text(hace(h.cuando), style: Letra.nota(p), softWrap: false),
                          if (h.sinLeer) ...[
                            const SizedBox(width: 8),
                            const Senal('Sin contestar', tipo: 'mal'),
                          ],
                        ],
                      ),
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
