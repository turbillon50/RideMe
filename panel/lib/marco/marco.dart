import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'dart:js_interop';

import 'package:web/web.dart' as web;

import '../casa/diales.dart';
import '../casa/iconos.dart';
import '../casa/piezas.dart';
import '../casa/tema.dart';
import '../config/app_config.dart';
import '../datos/api.dart';
import 'buscador.dart';
import 'menu.dart';
import 'pantallas.dart';

/// Deja que cualquier pantalla abra el inspector de la derecha, cambie de
/// módulo o pida que se recarguen los contadores del menú.
class MarcoCtrl extends InheritedWidget {
  final void Function(String modulo, {Map<String, String>? conFiltro}) vaA;
  final void Function(String titulo, Widget contenido) abreInspector;
  final VoidCallback cierraInspector;
  final VoidCallback recargaContadores;
  final void Function(String texto, {String tipo}) avisa;
  final Map<String, String> filtro;

  const MarcoCtrl({
    super.key,
    required this.vaA,
    required this.abreInspector,
    required this.cierraInspector,
    required this.recargaContadores,
    required this.avisa,
    required this.filtro,
    required super.child,
  });

  static MarcoCtrl de(BuildContext c) {
    final x = c.dependOnInheritedWidgetOfExactType<MarcoCtrl>();
    assert(x != null, 'Falta el Marco arriba en el árbol');
    return x!;
  }

  @override
  bool updateShouldNotify(MarcoCtrl v) => v.filtro != filtro;
}

class Marco extends StatefulWidget {
  final VoidCallback alSalir;
  const Marco({super.key, required this.alSalir});

  @override
  State<Marco> createState() => _MarcoState();
}

class _MarcoState extends State<Marco> {
  String _modulo = 'inicio';
  Map<String, String> _filtro = {};
  bool _menuContraido = false;
  bool _cajonAbierto = false;
  bool _buscadorAbierto = false;

  String? _inspectorTitulo;
  Widget? _inspector;

  Map<String, int> _contadores = {};
  String? _recado;
  String _recadoTipo = 'bien';

  @override
  void initState() {
    super.initState();
    final inicial = _leeModulo();
    if (inicial != null) {
      _modulo = inicial;
      _escribeSeccion(inicial);
    }
    _traeContadores();
    // la liga manda: /?seccion=pedidos abre Pedidos. Asi el dueño puede
    // guardar la seccion que mas usa, y volver con el boton de atras.
    web.window.addEventListener('hashchange', (web.Event _) {
      _aplicaModuloDeLaLiga();
    }.toJS);
  }

  /// Flutter web borra el #ancla al arrancar. La sección vive en
  /// ?seccion= y, si el ancla alcanzó a entrar, en sessionStorage.
  String? _leeModulo() {
    var id = '';
    try {
      id = Uri.parse(web.window.location.href).queryParameters['seccion'] ?? '';
    } catch (_) {}
    if (id.isEmpty) {
      try {
        id = web.window.sessionStorage.getItem('panel_maestro_modulo') ?? '';
        if (id.isNotEmpty) web.window.sessionStorage.removeItem('panel_maestro_modulo');
      } catch (_) {}
    }
    if (id.isEmpty) {
      id = web.window.location.hash.replaceFirst('#', '').trim();
    }
    if (id.isEmpty) return null;
    final m = AppConfig.busca(id);
    if (m == null || !m.on || !Api.yo.veo(id)) return null;
    return id;
  }

  void _aplicaModuloDeLaLiga() {
    final id = _leeModulo();
    if (id == null || id == _modulo) return;
    setState(() {
      _modulo = id;
      _filtro = {};
      _inspector = null;
      _inspectorTitulo = null;
    });
  }

  void _escribeSeccion(String modulo) {
    try {
      final u = Uri.parse(web.window.location.href);
      final params = Map<String, String>.from(u.queryParameters);
      params['seccion'] = modulo;
      final siguiente = u.replace(queryParameters: params, fragment: '');
      web.window.history.replaceState(null, '', siguiente.toString());
    } catch (_) {
      // sin historia, la sección igual cambia en pantalla
    }
  }

  Future<void> _traeContadores() async {
    if (!Api.yo.veo('inicio')) return;
    try {
      final r = await Api.yo.get('/inicio');
      if (!mounted) return;
      final c = (r['contadores'] as Map?) ?? {};
      setState(() => _contadores = c.map((k, v) => MapEntry('$k', (v as num).toInt())));
    } on ErrorDeCasa {
      // los contadores no son críticos
    }
  }

  void _vaA(String modulo, {Map<String, String>? conFiltro}) {
    _escribeSeccion(modulo);
    setState(() {
      _modulo = modulo;
      _filtro = conFiltro ?? {};
      _cajonAbierto = false;
      _buscadorAbierto = false;
      _inspector = null;
      _inspectorTitulo = null;
    });
  }

  void _abreInspector(String titulo, Widget contenido) {
    setState(() {
      _inspectorTitulo = titulo;
      _inspector = contenido;
    });
  }

  void _cierraInspector() {
    setState(() {
      _inspector = null;
      _inspectorTitulo = null;
    });
  }

  void _avisa(String texto, {String tipo = 'bien'}) {
    setState(() {
      _recado = texto;
      _recadoTipo = tipo;
    });
    Future.delayed(const Duration(seconds: 5), () {
      if (mounted && _recado == texto) setState(() => _recado = null);
    });
  }

  Future<void> _salir() async {
    await Api.yo.sale();
    widget.alSalir();
  }

  bool _atajoBuscar(KeyEvent e) {
    if (e is! KeyDownEvent) return false;
    final ctrl = HardwareKeyboard.instance.isControlPressed ||
        HardwareKeyboard.instance.isMetaPressed;
    if (ctrl && e.logicalKey == LogicalKeyboardKey.keyK) {
      setState(() => _buscadorAbierto = true);
      return true;
    }
    if (e.logicalKey == LogicalKeyboardKey.escape) {
      if (_buscadorAbierto) {
        setState(() => _buscadorAbierto = false);
        return true;
      }
      if (_inspector != null) {
        _cierraInspector();
        return true;
      }
    }
    return false;
  }

  @override
  Widget build(BuildContext context) {
    final casa = Casa.de(context);
    final p = casa.paleta;
    final escritorio = casa.esEscritorio;

    final cuerpo = MarcoCtrl(
      vaA: _vaA,
      abreInspector: _abreInspector,
      cierraInspector: _cierraInspector,
      recargaContadores: _traeContadores,
      avisa: _avisa,
      filtro: _filtro,
      child: Pantallas.para(_modulo),
    );

    final menu = MenuCasa(
      moduloActivo: _modulo,
      contraido: escritorio && _menuContraido,
      contadores: _contadores,
      vaA: _vaA,
      alContraer: () => setState(() => _menuContraido = !_menuContraido),
      alSalir: _salir,
    );

    return Focus(
      autofocus: true,
      onKeyEvent: (_, e) =>
          _atajoBuscar(e) ? KeyEventResult.handled : KeyEventResult.ignored,
      child: ColoredBox(
        color: p.fondo,
        child: SafeArea(
          child: Stack(
            children: [
              Row(
                children: [
                  if (escritorio) ...[
                    AnimatedContainer(
                      duration: Diales.rapido,
                      curve: Diales.curva,
                      width: _menuContraido ? Diales.menuAnchoContraido : Diales.menuAncho,
                      color: p.fondo2,
                      child: menu,
                    ),
                    const Linea(vertical: true),
                  ],
                  Expanded(
                    child: Column(
                      children: [
                        _BarraArriba(
                          modulo: _modulo,
                          esEscritorio: escritorio,
                          pendientes: _contadores['pendientes'] ?? 0,
                          alMenu: () => setState(() => _cajonAbierto = true),
                          alBuscar: () => setState(() => _buscadorAbierto = true),
                          alCampana: () => _vaA('pendientes'),
                          alPerfil: () => _vaA('perfil'),
                        ),
                        const Linea(),
                        Expanded(
                          child: Row(
                            children: [
                              Expanded(
                                child: ClipRect(
                                  child: AnimatedSwitcher(
                                    duration: Diales.rapido,
                                    switchInCurve: Diales.curva,
                                    switchOutCurve: Diales.curva,
                                    transitionBuilder: (hijo, anim) => FadeTransition(
                                      opacity: anim,
                                      child: SlideTransition(
                                        position: Tween<Offset>(
                                          begin: const Offset(0, 0.015),
                                          end: Offset.zero,
                                        ).animate(anim),
                                        child: hijo,
                                      ),
                                    ),
                                    child: KeyedSubtree(
                                      key: ValueKey('$_modulo${_filtro.toString()}'),
                                      child: cuerpo,
                                    ),
                                  ),
                                ),
                              ),
                              // El inspector abre a la derecha SIN perder la lista.
                              if (_inspector != null && casa.ancho >= 1100) ...[
                                const Linea(vertical: true),
                                SizedBox(
                                  width: Diales.inspectorAncho,
                                  child: _Inspector(
                                    titulo: _inspectorTitulo ?? '',
                                    alCerrar: _cierraInspector,
                                    hijo: _inspector!,
                                  ),
                                ),
                              ],
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),

              // En pantallas angostas el inspector sube como hoja.
              if (_inspector != null && casa.ancho < 1100)
                Positioned.fill(
                  child: _HojaInspector(
                    titulo: _inspectorTitulo ?? '',
                    alCerrar: _cierraInspector,
                    hijo: _inspector!,
                  ),
                ),

              // Cajón en celular.
              if (!escritorio && _cajonAbierto)
                Positioned.fill(
                  child: _Cajon(
                    alCerrar: () => setState(() => _cajonAbierto = false),
                    hijo: ColoredBox(color: p.fondo2, child: menu),
                  ),
                ),

              // Buscador global (Ctrl/Cmd+K).
              if (_buscadorAbierto)
                Positioned.fill(
                  child: Buscador(
                    alCerrar: () => setState(() => _buscadorAbierto = false),
                    vaA: _vaA,
                  ),
                ),

              // Recados: siempre en lenguaje humano.
              if (_recado != null)
                Positioned(
                  left: Diales.aire,
                  right: Diales.aire,
                  bottom: Diales.aire,
                  child: Align(
                    alignment: Alignment.bottomCenter,
                    child: ConstrainedBox(
                      constraints: const BoxConstraints(maxWidth: 520),
                      child: Recado(_recado!,
                          tipo: _recadoTipo,
                          alCerrar: () => setState(() => _recado = null)),
                    ),
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Barra de arriba: buscador, campanita y el usuario. Nada que coma pantalla.
class _BarraArriba extends StatelessWidget {
  final String modulo;
  final bool esEscritorio;
  final int pendientes;
  final VoidCallback alMenu;
  final VoidCallback alBuscar;
  final VoidCallback alCampana;
  final VoidCallback alPerfil;

  const _BarraArriba({
    required this.modulo,
    required this.esEscritorio,
    required this.pendientes,
    required this.alMenu,
    required this.alBuscar,
    required this.alCampana,
    required this.alPerfil,
  });

  @override
  Widget build(BuildContext context) {
    final casa = Casa.de(context);
    final p = casa.paleta;
    final yo = Api.yo.quienSoy ?? const {};
    final nombre = (yo['nombre'] ?? 'Tú').toString();

    return Container(
      height: Diales.barraAlto,
      color: p.fondo,
      padding: const EdgeInsets.symmetric(horizontal: 6),
      child: Row(
        children: [
          if (!esEscritorio)
            BotonIcono('menu', paraLectores: 'Abrir el menú', alTocar: alMenu),
          const SizedBox(width: 2),

          // buscador
          Expanded(
            child: Hundible(
              alTocar: alBuscar,
              haptico: HapticoTipo.seleccion,
              paraLectores: 'Buscar en el negocio',
              construye: (_, __) => Container(
                height: 34,
                constraints: const BoxConstraints(maxWidth: 420),
                padding: const EdgeInsets.symmetric(horizontal: 10),
                decoration: BoxDecoration(
                  color: p.superficie2,
                  borderRadius: BorderRadius.circular(Diales.radio),
                  border: Border.all(color: p.linea, width: Diales.linea),
                ),
                child: Row(
                  children: [
                    Ico('buscar', color: p.texto3, tam: Diales.icono),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Text('Buscar cliente, producto, folio…',
                          style: Letra.chico(p).copyWith(color: p.texto3),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis),
                    ),
                    if (casa.esEscritorio)
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                        decoration: BoxDecoration(
                          color: p.fondo2,
                          borderRadius: BorderRadius.circular(6),
                          border: Border.all(color: p.linea, width: Diales.linea),
                        ),
                        child: Text('Ctrl K', style: Letra.nota(p)),
                      ),
                  ],
                ),
              ),
            ),
          ),

          const SizedBox(width: 6),
          if (AppConfig.esEjemplo && casa.ancho >= 760) ...[
            const Senal('Datos de prueba'),
            const SizedBox(width: 6),
          ],

          // campanita
          Stack(
            alignment: Alignment.center,
            children: [
              BotonIcono('campana',
                  paraLectores: 'Lo que te falta por hacer', alTocar: alCampana),
              if (pendientes > 0)
                Positioned(
                  top: 11,
                  right: 11,
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 1),
                    constraints: const BoxConstraints(minWidth: 15),
                    decoration: BoxDecoration(
                      color: p.mal,
                      borderRadius: BorderRadius.circular(8),
                      border: Border.all(color: p.fondo, width: Diales.linea),
                    ),
                    child: Text('$pendientes',
                        textAlign: TextAlign.center,
                        style: const TextStyle(
                            fontSize: 10,
                            fontWeight: FontWeight.w700,
                            color: Color(0xFFFFFFFF))),
                  ),
                ),
            ],
          ),

          // el usuario
          Hundible(
            alTocar: alPerfil,
            haptico: HapticoTipo.seleccion,
            paraLectores: 'Mi perfil',
            construye: (_, __) => Padding(
              padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 7),
              child: Row(
                children: [
                  Container(
                    width: 28,
                    height: 28,
                    decoration: BoxDecoration(
                      gradient: p.relleno(p.acento2),
                      borderRadius: BorderRadius.circular(9),
                    ),
                    child: Center(
                      child: Text(
                        nombre.trim().isEmpty ? '?' : nombre.trim()[0].toUpperCase(),
                        style: TextStyle(
                            fontSize: 13,
                            fontWeight: FontWeight.w700,
                            color: p.esOscuro ? const Color(0xFF07131F) : const Color(0xFFFFFFFF)),
                      ),
                    ),
                  ),
                  if (casa.ancho >= 620) ...[
                    const SizedBox(width: 8),
                    ConstrainedBox(
                      constraints: const BoxConstraints(maxWidth: 130),
                      child: Text(nombre,
                          style: Letra.chico(p).copyWith(fontWeight: FontWeight.w600),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          softWrap: false),
                    ),
                  ],
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// El inspector de la derecha.
class _Inspector extends StatelessWidget {
  final String titulo;
  final Widget hijo;
  final VoidCallback alCerrar;
  const _Inspector({required this.titulo, required this.hijo, required this.alCerrar});

  @override
  Widget build(BuildContext context) {
    final p = Casa.de(context).paleta;
    return Container(
      color: p.fondo2,
      child: Column(
        children: [
          Container(
            height: Diales.barraAlto,
            padding: const EdgeInsets.only(left: Diales.aire, right: 4),
            child: Row(
              children: [
                Expanded(
                  child: Text(titulo,
                      style: Letra.subtitulo(p), maxLines: 1, overflow: TextOverflow.ellipsis),
                ),
                BotonIcono('cerrar', paraLectores: 'Cerrar el detalle', alTocar: alCerrar),
              ],
            ),
          ),
          const Linea(),
          Expanded(
            child: SingleChildScrollView(
              padding: const EdgeInsets.all(Diales.aire),
              child: hijo,
            ),
          ),
        ],
      ),
    );
  }
}

/// En angosto el detalle sube como hoja (glass en la barra, Ley §4 punto 14).
class _HojaInspector extends StatelessWidget {
  final String titulo;
  final Widget hijo;
  final VoidCallback alCerrar;
  const _HojaInspector(
      {required this.titulo, required this.hijo, required this.alCerrar});

  @override
  Widget build(BuildContext context) {
    final p = Casa.de(context).paleta;
    return Stack(
      children: [
        Positioned.fill(
          child: GestureDetector(
            onTap: alCerrar,
            child: ColoredBox(color: const Color(0xFF000814).withValues(alpha: 0.45)),
          ),
        ),
        Align(
          alignment: Alignment.bottomCenter,
          child: TweenAnimationBuilder(
            hijo: Container(
              constraints: BoxConstraints(
                maxHeight: MediaQuery.of(context).size.height * 0.88,
                maxWidth: 560,
              ),
              decoration: BoxDecoration(
                color: p.fondo2,
                borderRadius: const BorderRadius.vertical(top: Radius.circular(22)),
                border: Border.all(color: p.linea, width: Diales.linea),
                boxShadow: p.sombra(fuerza: 1.4),
              ),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Padding(
                    padding: const EdgeInsets.only(top: 8),
                    child: Container(
                      width: 38,
                      height: 4,
                      decoration: BoxDecoration(
                        color: p.lineaFuerte,
                        borderRadius: BorderRadius.circular(2),
                      ),
                    ),
                  ),
                  Padding(
                    padding: const EdgeInsets.only(left: Diales.aire, right: 4),
                    child: Row(
                      children: [
                        Expanded(
                          child: Text(titulo,
                              style: Letra.subtitulo(p),
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis),
                        ),
                        BotonIcono('cerrar',
                            paraLectores: 'Cerrar el detalle', alTocar: alCerrar),
                      ],
                    ),
                  ),
                  const Linea(),
                  Flexible(
                    child: SingleChildScrollView(
                      padding: const EdgeInsets.all(Diales.aire),
                      child: hijo,
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ],
    );
  }
}

/// Entra deslizando con la curva de la casa.
class TweenAnimationBuilder extends StatefulWidget {
  final Widget hijo;
  const TweenAnimationBuilder({super.key, required this.hijo});
  @override
  State<TweenAnimationBuilder> createState() => _TweenAnimationBuilderState();
}

class _TweenAnimationBuilderState extends State<TweenAnimationBuilder>
    with SingleTickerProviderStateMixin {
  late final AnimationController _c =
      AnimationController(vsync: this, duration: Diales.medio)..forward();
  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AnimatedBuilder(
        animation: _c,
        builder: (_, __) {
          final t = Diales.curva.transform(_c.value);
          return Transform.translate(
            offset: Offset(0, 40 * (1 - t)),
            child: Opacity(opacity: t, child: widget.hijo),
          );
        },
      );
}

/// Cajón del menú en celular.
class _Cajon extends StatelessWidget {
  final Widget hijo;
  final VoidCallback alCerrar;
  const _Cajon({required this.hijo, required this.alCerrar});

  @override
  Widget build(BuildContext context) {
    return Stack(
      children: [
        Positioned.fill(
          child: GestureDetector(
            onTap: alCerrar,
            child: ColoredBox(color: const Color(0xFF000814).withValues(alpha: 0.45)),
          ),
        ),
        Align(
          alignment: Alignment.centerLeft,
          child: _DeslizaDesdeIzquierda(
            child: SizedBox(width: Diales.menuAncho, child: hijo),
          ),
        ),
      ],
    );
  }
}

class _DeslizaDesdeIzquierda extends StatefulWidget {
  final Widget child;
  const _DeslizaDesdeIzquierda({required this.child});
  @override
  State<_DeslizaDesdeIzquierda> createState() => _DeslizaDesdeIzquierdaState();
}

class _DeslizaDesdeIzquierdaState extends State<_DeslizaDesdeIzquierda>
    with SingleTickerProviderStateMixin {
  late final AnimationController _c =
      AnimationController(vsync: this, duration: Diales.rapido)..forward();
  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AnimatedBuilder(
        animation: _c,
        builder: (_, __) {
          final t = Diales.curva.transform(_c.value);
          return Transform.translate(
            offset: Offset(-Diales.menuAncho * (1 - t), 0),
            child: widget.child,
          );
        },
      );
}
