import 'package:flutter/widgets.dart';

import '../casa/diales.dart';
import '../casa/iconos.dart';
import '../casa/piezas.dart';
import '../casa/tema.dart';
import '../config/app_config.dart';
import '../datos/api.dart';
import 'piezas_pantalla.dart';

/// NIVEL 7 — Mi perfil: cambiar mi clave yo mismo, cerrar sesión en todos mis
/// aparatos, y escoger tema claro u oscuro (los dos diseñados).
class Perfil extends StatefulWidget {
  final VoidCallback? alSalirDeTodo;
  const Perfil({super.key, this.alSalirDeTodo});

  @override
  State<Perfil> createState() => _PerfilState();
}

class _PerfilState extends State<Perfil> {
  final _actual = TextEditingController();
  final _nueva = TextEditingController();
  final _otraVez = TextEditingController();
  bool _cambiando = false;
  String? _error;
  String? _bien;
  bool _confirmaTodos = false;
  List<Map<String, dynamic>> _sesiones = [];

  @override
  void initState() {
    super.initState();
    _traeSesiones();
  }

  @override
  void dispose() {
    _actual.dispose();
    _nueva.dispose();
    _otraVez.dispose();
    super.dispose();
  }

  Future<void> _traeSesiones() async {
    try {
      final r = await Api.yo.get('/acceso/sesiones');
      if (!mounted) return;
      setState(() => _sesiones = ((r['sesiones'] ?? []) as List)
          .map((e) => (e as Map).cast<String, dynamic>())
          .toList());
    } on ErrorDeCasa {
      // no es crítico
    }
  }

  Future<void> _cambiaClave() async {
    if (_nueva.text != _otraVez.text) {
      setState(() => _error = 'Las dos claves nuevas no son iguales.');
      return;
    }
    if (_nueva.text.length < 8) {
      setState(() => _error = 'La clave nueva necesita al menos 8 caracteres.');
      return;
    }
    setState(() {
      _cambiando = true;
      _error = null;
      _bien = null;
    });
    try {
      await Api.yo.cambiaClave(_actual.text, _nueva.text);
      if (!mounted) return;
      _actual.clear();
      _nueva.clear();
      _otraVez.clear();
      setState(() {
        _cambiando = false;
        _bien = 'Listo, tu clave cambió. Se cerraron tus otras sesiones.';
      });
      await _traeSesiones();
    } on ErrorDeCasa catch (e) {
      if (!mounted) return;
      setState(() {
        _cambiando = false;
        _error = e.mensaje;
      });
    }
  }

  Future<void> _salirDeTodos() async {
    setState(() => _cambiando = true);
    try {
      await Api.yo.saleDeTodos();
      if (!mounted) return;
      widget.alSalirDeTodo?.call();
    } on ErrorDeCasa catch (e) {
      if (!mounted) return;
      setState(() {
        _cambiando = false;
        _error = e.mensaje;
        _confirmaTodos = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final casa = Casa.de(context);
    final p = casa.paleta;
    final yo = Api.yo.quienSoy ?? const {};
    final esDueno = yo['es_dueno'] == true;

    return Cuerpo(
      children: [
        const TituloSeccion('Mi perfil', icono: 'perfil'),
        const SizedBox(height: Diales.aire),

        // quién soy
        Tarjeta(
          hijo: Row(
            children: [
              Container(
                width: 44,
                height: 44,
                decoration: BoxDecoration(
                  gradient: p.relleno(p.acento),
                  borderRadius: BorderRadius.circular(14),
                  boxShadow: p.sombra(fuerza: 0.7),
                ),
                child: Center(
                  child: Text(
                    '${yo['nombre'] ?? '?'}'.trim().isEmpty
                        ? '?'
                        : '${yo['nombre']}'.trim()[0].toUpperCase(),
                    style: TextStyle(
                        fontSize: 18,
                        fontWeight: FontWeight.w800,
                        color: p.acentoTexto),
                  ),
                ),
              ),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('${yo['nombre'] ?? 'Tú'}',
                        style: Letra.titulo(p, Diales.tituloCelular),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis),
                    Text(
                        '${esDueno ? 'Dueño del negocio' : 'Colaborador'}'
                        ' · ${AppConfig.nombre}',
                        style: Letra.nota(p),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis),
                  ],
                ),
              ),
              if (esDueno) const Senal('Puede todo', tipo: 'bien'),
            ],
          ),
        ),
        const SizedBox(height: Diales.aireChico),

        // tema
        Bloque(
          titulo: 'Cómo se ve el panel',
          nota: 'Los dos están diseñados, escoge el que te acomode',
          icono: 'sol',
          children: [
            Row(
              children: [
                Pastilla('Oscuro',
                    icono: 'luna',
                    activa: casa.oscuro,
                    alTocar: () => casa.cambiaTema(true)),
                const SizedBox(width: 6),
                Pastilla('Claro',
                    icono: 'sol',
                    activa: !casa.oscuro,
                    alTocar: () => casa.cambiaTema(false)),
              ],
            ),
          ],
        ),
        const SizedBox(height: Diales.aireChico),

        // clave
        Bloque(
          titulo: 'Cambiar mi clave',
          nota: 'La cambias tú, cuando quieras, sin avisarle a nadie',
          icono: 'candado',
          children: [
            Campo(etiqueta: 'La clave que usas ahora', control: _actual, esClave: true),
            const SizedBox(height: 12),
            Campo(etiqueta: 'Tu clave nueva', control: _nueva, esClave: true,
                pista: 'Al menos 8 caracteres'),
            const SizedBox(height: 12),
            Campo(etiqueta: 'Escríbela otra vez', control: _otraVez, esClave: true),
            if (_error != null) ...[
              const SizedBox(height: 12),
              Recado(_error!, tipo: 'mal'),
            ],
            if (_bien != null) ...[
              const SizedBox(height: 12),
              Recado(_bien!, tipo: 'bien'),
            ],
            const SizedBox(height: Diales.aire),
            Align(
              alignment: Alignment.centerLeft,
              child: Boton(_cambiando ? 'Cambiando' : 'Cambiar la clave',
                  icono: 'candado',
                  cargando: _cambiando,
                  alTocar: _cambiando ? null : _cambiaClave),
            ),
          ],
        ),
        const SizedBox(height: Diales.aireChico),

        // sesiones
        Bloque(
          titulo: 'Dónde está abierta tu sesión',
          nota: _sesiones.isEmpty
              ? null
              : '${_sesiones.length} ${_sesiones.length == 1 ? 'aparato' : 'aparatos'}',
          icono: 'salir',
          children: [
            for (final s in _sesiones)
              Padding(
                padding: const EdgeInsets.only(bottom: 8),
                child: Row(
                  children: [
                    Ico('dispositivos', color: p.texto3, tam: Diales.icono),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(_comoSeLlama('${s['dispositivo']}'),
                              style: Letra.chico(p).copyWith(color: p.texto),
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis),
                          Text('Entró ${hace(s['creada'])}', style: Letra.nota(p)),
                        ],
                      ),
                    ),
                    if (s['esta'] == true) const Senal('Este', tipo: 'bien'),
                  ],
                ),
              ),
            const SizedBox(height: Diales.aireChico),
            if (!_confirmaTodos)
              Align(
                alignment: Alignment.centerLeft,
                child: Boton('Cerrar sesión en todos mis aparatos',
                    icono: 'salir',
                    secundario: true,
                    tono: Tono.callado,
                    alTocar: () => setState(() => _confirmaTodos = true)),
              )
            else
              Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('¿Cierras todo?', style: Letra.subtitulo(p)),
                  const SizedBox(height: 4),
                  Text(
                      'Se sale de todos tus aparatos, incluido este. '
                      'Vuelves a entrar con tu clave.',
                      style: Letra.chico(p)),
                  const SizedBox(height: 11),
                  Row(
                    children: [
                      Boton('Sí, cerrar todo',
                          icono: 'salir',
                          tono: Tono.peligro,
                          cargando: _cambiando,
                          alTocar: _cambiando ? null : _salirDeTodos),
                      const SizedBox(width: 8),
                      Boton('Mejor no',
                          secundario: true,
                          tono: Tono.callado,
                          alTocar: () => setState(() => _confirmaTodos = false)),
                    ],
                  ),
                ],
              ),
          ],
        ),

        if (!esDueno) ...[
          const SizedBox(height: Diales.aireChico),
          Bloque(
            titulo: 'Qué puedes hacer',
            nota: 'Lo que te dio el dueño del negocio',
            icono: 'candado',
            children: [
              for (final e in Api.yo.permisos.entries)
                Padding(
                  padding: const EdgeInsets.only(bottom: 6),
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      SizedBox(
                        width: 150,
                        child: Text(AppConfig.nombreDe(e.key),
                            style: Letra.chico(p).copyWith(
                                color: p.texto, fontWeight: FontWeight.w600),
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis),
                      ),
                      Expanded(
                        child: Text(
                            ((e.value['acciones'] as List?) ?? []).join(', '),
                            style: Letra.nota(p)),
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

  /// El user-agent, dicho en palabras.
  static String _comoSeLlama(String ua) {
    final u = ua.toLowerCase();
    final sistema = u.contains('iphone')
        ? 'iPhone'
        : u.contains('ipad')
            ? 'iPad'
            : u.contains('android')
                ? 'Android'
                : u.contains('mac')
                    ? 'Mac'
                    : u.contains('windows')
                        ? 'Windows'
                        : u.contains('linux')
                            ? 'Linux'
                            : 'Un aparato';
    final navegador = u.contains('edg')
        ? 'Edge'
        : u.contains('chrome')
            ? 'Chrome'
            : u.contains('firefox')
                ? 'Firefox'
                : u.contains('safari')
                    ? 'Safari'
                    : '';
    return navegador.isEmpty ? sistema : '$sistema · $navegador';
  }
}
