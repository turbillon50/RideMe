import 'package:flutter/widgets.dart';

import '../casa/diales.dart';
import '../casa/piezas.dart';
import '../casa/tema.dart';
import '../datos/api.dart';
import '../marco/marco.dart';
import 'piezas_pantalla.dart';

/// NIVEL 6 — Mensajes con los usuarios. LOS CONTESTA UNA PERSONA, NUNCA UN BOT
/// (Ley del Panel §9 Nivel 6). Aquí no hay respuestas automáticas.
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

  @override
  void initState() {
    super.initState();
    _trae();
  }

  @override
  void dispose() {
    _respuesta.dispose();
    super.dispose();
  }

  Future<void> _trae() async {
    setState(() {
      _cargando = true;
      _error = null;
    });
    try {
      final m = await Api.yo.lista('mensajes', limite: 500);
      if (!mounted) return;
      setState(() {
        _mensajes = m;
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
                child: TituloSeccion(cliente, nota: 'Lo contestas tú, no un robot'),
              ),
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
                    color: m['por_persona'] == true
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
                          '${m['por_persona'] == true ? m['cliente_nombre'] : 'Cliente'}'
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
          'Mensajes',
          icono: 'soporte',
          nota: 'Lo que te escriben desde la app',
          acciones: [
            BotonIcono('refrescar', paraLectores: 'Volver a cargar', alTocar: _trae),
          ],
        ),
        const SizedBox(height: Diales.aire),

        const Recado('Aquí contesta una persona. Nunca mandamos respuestas automáticas '
            'en tu nombre.', tipo: 'cuidado'),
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
