import 'package:flutter/widgets.dart';
import 'package:web/web.dart' as web;

import '../casa/diales.dart';
import '../casa/piezas.dart';
import '../casa/tema.dart';
import '../datos/api.dart';
import '../marco/marco.dart';
import 'piezas_pantalla.dart';

/// NIVEL 2 — "Conexión con tus IAs": el dueño ve la liga de SU MCP y su llave,
/// la conecta a su ChatGPT o Claude, y la REGENERA desde aquí si se le filtra.
/// Nada de jerga: aquí no se dice "token", se dice "llave".
class Conexion extends StatefulWidget {
  const Conexion({super.key});
  @override
  State<Conexion> createState() => _ConexionState();
}

class _ConexionState extends State<Conexion> {
  List<Map<String, dynamic>> _llaves = [];
  List<Map<String, dynamic>> _herramientas = [];
  String _liga = '';
  bool _cargando = true;
  String? _error;
  String? _llaveNueva;
  bool _generando = false;
  bool _confirma = false;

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
      final base = web.window.location.origin;
      final r = await Api.yo.get('/mcp/tokens', {'base': base});
      if (!mounted) return;
      setState(() {
        _llaves = ((r['tokens'] ?? []) as List)
            .map((e) => (e as Map).cast<String, dynamic>())
            .toList();
        _herramientas = ((r['herramientas'] ?? []) as List)
            .map((e) => (e as Map).cast<String, dynamic>())
            .toList();
        _liga = '${r['liga'] ?? ''}';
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

  Future<void> _genera() async {
    setState(() {
      _generando = true;
      _error = null;
      _confirma = false;
    });
    try {
      final r = await Api.yo.post('/mcp/tokens', {'nombre': 'Llave del dueño'});
      if (!mounted) return;
      setState(() {
        _generando = false;
        _llaveNueva = '${r['token']}';
      });
      MarcoCtrl.de(context).avisa('Llave nueva lista. La anterior ya no sirve.');
      await _trae();
    } on ErrorDeCasa catch (e) {
      if (!mounted) return;
      setState(() {
        _generando = false;
        _error = e.mensaje;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final p = Casa.de(context).paleta;
    final puedeEditar = Api.yo.puedo('conexion', 'editar');
    final hayLlave = _llaves.isNotEmpty;

    return Cuerpo(
      children: [
        const TituloSeccion(
          'Conexión con tus IAs',
          icono: 'conexion',
          nota: 'Conecta tu negocio a tu ChatGPT o Claude',
        ),
        const SizedBox(height: Diales.aire),

        if (_error != null) ...[
          Recado(_error!, tipo: 'mal'),
          const SizedBox(height: Diales.aire),
        ],

        if (_cargando)
          const SiluetaLista(cuantos: 3)
        else ...[
          Bloque(
            titulo: 'Tu liga',
            nota: 'Pégala en tu ChatGPT o Claude cuando te pida un servidor',
            icono: 'enlace',
            children: [
              _Copiable(texto: _liga, etiqueta: 'Liga de tu negocio'),
            ],
          ),
          const SizedBox(height: Diales.aireChico),

          if (_llaveNueva != null) ...[
            Bloque(
              titulo: 'Tu llave nueva',
              nota: 'Cópiala ahora: no se vuelve a mostrar',
              icono: 'candado',
              children: [
                const Recado(
                    'Guárdala en un lugar seguro. Si la pierdes, generas otra y listo.',
                    tipo: 'cuidado'),
                const SizedBox(height: Diales.aireChico),
                _Copiable(texto: _llaveNueva!, etiqueta: 'Llave', esSecreto: true),
                const SizedBox(height: Diales.aireChico),
                Align(
                  alignment: Alignment.centerLeft,
                  child: Boton('Ya la copié',
                      icono: 'check',
                      alTocar: () => setState(() => _llaveNueva = null)),
                ),
              ],
            ),
            const SizedBox(height: Diales.aireChico),
          ],

          Bloque(
            titulo: 'Tu llave',
            nota: hayLlave
                ? 'Activa desde ${cuando(_llaves.first['creado'], conHora: false)}'
                : 'Todavía no has generado ninguna',
            icono: 'candado',
            children: [
              if (hayLlave) ...[
                Dato('Empieza con', '${_llaves.first['prefijo']}…'),
                Dato('Último uso', hace(_llaves.first['ultimo_uso'])),
                const SizedBox(height: Diales.aireChico),
              ] else
                Padding(
                  padding: const EdgeInsets.only(bottom: Diales.aireChico),
                  child: Text(
                      'Genera una llave para poder conectar tu negocio a una IA.',
                      style: Letra.chico(p)),
                ),

              if (!puedeEditar)
                const Recado('Tu acceso no te deja cambiar la llave.', tipo: 'cuidado')
              else if (!_confirma)
                Align(
                  alignment: Alignment.centerLeft,
                  child: Boton(hayLlave ? 'Generar una llave nueva' : 'Generar mi llave',
                      icono: 'refrescar',
                      cargando: _generando,
                      alTocar: _generando
                          ? null
                          : () => hayLlave
                              ? setState(() => _confirma = true)
                              : _genera()),
                )
              else
                Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('¿Generas una llave nueva?', style: Letra.subtitulo(p)),
                    const SizedBox(height: 4),
                    Text(
                        'La llave de ahora deja de servir de inmediato. Tendrás que '
                        'pegar la nueva en tu IA.',
                        style: Letra.chico(p)),
                    const SizedBox(height: 10),
                    Row(
                      children: [
                        Boton('Sí, generar',
                            icono: 'refrescar',
                            cargando: _generando,
                            alTocar: _generando ? null : _genera),
                        const SizedBox(width: 8),
                        Boton('Mejor no',
                            secundario: true,
                            tono: Tono.callado,
                            alTocar: () => setState(() => _confirma = false)),
                      ],
                    ),
                  ],
                ),
            ],
          ),
          const SizedBox(height: Diales.aireChico),

          Bloque(
            titulo: 'Qué puede hacer tu IA',
            nota: 'Respeta tus permisos: si un rol no puede algo, la IA tampoco',
            icono: 'conexion',
            children: [
              for (final h in _herramientas)
                Padding(
                  padding: const EdgeInsets.only(bottom: 9),
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Container(
                        width: 6,
                        height: 6,
                        margin: const EdgeInsets.only(top: 6, right: 10),
                        decoration: BoxDecoration(color: p.acento, shape: BoxShape.circle),
                      ),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text('${h['title'] ?? h['name']}',
                                style: Letra.chico(p)
                                    .copyWith(fontWeight: FontWeight.w600, color: p.texto)),
                            Text('${h['description'] ?? ''}', style: Letra.nota(p)),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
            ],
          ),
        ],
      ],
    );
  }
}

/// Un valor que el dueño copia con un toque. Los secretos se tapan.
class _Copiable extends StatefulWidget {
  final String texto;
  final String etiqueta;
  final bool esSecreto;
  const _Copiable({required this.texto, required this.etiqueta, this.esSecreto = false});

  @override
  State<_Copiable> createState() => _CopiableState();
}

class _CopiableState extends State<_Copiable> {
  bool _visible = false;
  bool _copiado = false;

  void _copia() {
    web.window.navigator.clipboard.writeText(widget.texto);
    setState(() => _copiado = true);
    Future.delayed(const Duration(seconds: 2), () {
      if (mounted) setState(() => _copiado = false);
    });
  }

  @override
  Widget build(BuildContext context) {
    final p = Casa.de(context).paleta;
    final tapado = widget.esSecreto && !_visible;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(widget.etiqueta, style: Letra.nota(p)),
        const SizedBox(height: 5),
        Container(
          padding: const EdgeInsets.fromLTRB(11, 9, 4, 9),
          decoration: BoxDecoration(
            color: p.superficie2,
            borderRadius: BorderRadius.circular(Diales.radio),
            border: Border.all(color: p.linea, width: Diales.linea),
          ),
          child: Row(
            children: [
              Expanded(
                child: Text(
                  tapado ? '•' * 28 : widget.texto,
                  style: Letra.chico(p).copyWith(color: p.texto, letterSpacing: 0.2),
                  maxLines: 2,
                ),
              ),
              if (widget.esSecreto)
                BotonIcono(_visible ? 'ojo-cerrado' : 'ojo',
                    paraLectores: _visible ? 'Tapar' : 'Ver',
                    alTocar: () => setState(() => _visible = !_visible)),
              BotonIcono(_copiado ? 'check' : 'guardar',
                  paraLectores: 'Copiar',
                  color: _copiado ? p.bien : null,
                  alTocar: _copia),
            ],
          ),
        ),
      ],
    );
  }
}
