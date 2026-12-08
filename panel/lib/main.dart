import 'package:flutter/widgets.dart';
import 'package:material_ui/material_ui.dart'
    show MaterialApp, ThemeData, Brightness, ColorScheme, ScrollBehavior,
        Material, MaterialType;
import 'dart:js_interop';

import 'package:web/web.dart' as web;

import 'casa/diales.dart';
import 'casa/splash.dart';
import 'casa/tema.dart';
import 'config/app_config.dart';
import 'datos/api.dart';
import 'marco/marco.dart';
import 'pantallas/acceso.dart';

/// El splash de arranque de index.html lo quita el panel cuando ya puede dibujar.
@JS('quitaArranque')
external void _quitaArranque();

void main() {
  runApp(const PanelMaestro());
  WidgetsBinding.instance.addPostFrameCallback((_) {
    try {
      _quitaArranque();
    } catch (_) {
      // si no está el splash, no pasa nada
    }
  });
}

class PanelMaestro extends StatefulWidget {
  const PanelMaestro({super.key});
  @override
  State<PanelMaestro> createState() => _PanelMaestroState();
}

enum _Donde { cargando, fuera, dentro }

class _PanelMaestroState extends State<PanelMaestro> {
  static const String _llaveTema = 'panel_maestro_tema';

  bool _oscuro = true;
  _Donde _donde = _Donde.cargando;

  /// La marca puede venir cambiada desde el Canvas: el panel se pinta con ella.
  Color _acento = AppConfig.acento;
  Color _acento2 = AppConfig.acento2;
  Color _oscuroFondo = AppConfig.oscuroFondo;

  @override
  void initState() {
    super.initState();
    _leeTema();
    _arranca();
  }

  void _leeTema() {
    try {
      final v = web.window.localStorage.getItem(_llaveTema);
      if (v == 'claro') _oscuro = false;
      if (v == 'oscuro') _oscuro = true;
    } catch (_) {
      // se queda en oscuro
    }
  }

  void _cambiaTema(bool oscuro) {
    setState(() => _oscuro = oscuro);
    try {
      web.window.localStorage.setItem(_llaveTema, oscuro ? 'oscuro' : 'claro');
    } catch (_) {
      // no pasa nada
    }
  }

  Future<void> _arranca() async {
    // La marca que el dueño dejó en el Canvas manda sobre la de fábrica.
    try {
      final r = await Api.yo.get('/config');
      final m = (r['marca'] as Map?)?.cast<String, dynamic>() ?? {};
      setState(() {
        _acento = _color(m['acento'], AppConfig.acento);
        _acento2 = _color(m['acento2'], AppConfig.acento2);
        _oscuroFondo = _color(m['oscuro_fondo'], AppConfig.oscuroFondo);
      });
    } on ErrorDeCasa {
      // si no contesta, se usan los colores de fábrica
    }

    final dentro = await Api.yo.recuperaSesion();
    if (!mounted) return;
    setState(() => _donde = dentro ? _Donde.dentro : _Donde.fuera);
  }

  static Color _color(Object? hex, Color porDefecto) {
    if (hex is! String) return porDefecto;
    final m = RegExp(r'^#?([0-9a-fA-F]{6})$').firstMatch(hex.trim());
    if (m == null) return porDefecto;
    return Color(0xFF000000 | int.parse(m.group(1)!, radix: 16));
  }

  void _entro() => setState(() => _donde = _Donde.dentro);
  void _sali() => setState(() => _donde = _Donde.fuera);

  @override
  Widget build(BuildContext context) {
    final paleta = _oscuro
        ? Paleta.oscuro(_acento, _acento2, _oscuroFondo)
        : Paleta.claro(_acento, _acento2);

    return MaterialApp(
      title: '${AppConfig.nombre} · ${AppConfig.nombrePanel}',
      debugShowCheckedModeBanner: false,
      scrollBehavior: const _SinBrillo(),
      theme: ThemeData(
        brightness: _oscuro ? Brightness.dark : Brightness.light,
        colorScheme: ColorScheme.fromSeed(
          seedColor: _acento,
          brightness: _oscuro ? Brightness.dark : Brightness.light,
        ),
        scaffoldBackgroundColor: paleta.fondo,
        // La casa no usa las medidas de fábrica de Material: todo pasa por
        // las piezas propias (lib/casa/piezas.dart).
        useMaterial3: true,
      ),
      home: LayoutBuilder(
        builder: (context, caja) {
          return Casa(
            paleta: paleta,
            oscuro: _oscuro,
            cambiaTema: _cambiaTema,
            ancho: caja.maxWidth,
            // El Material transparente es lo que le da a los Text su estilo
            // normal. Sin el, Flutter les pinta el subrayado de depuracion.
            // No se usa ni su color ni sus medidas: todo eso es de la casa.
            child: Material(
              type: MaterialType.transparency,
              child: DefaultTextStyle(
                style: Letra.cuerpo(paleta).copyWith(
                  decoration: TextDecoration.none,
                  decorationColor: const Color(0x00000000),
                ),
                child: ColoredBox(
                  color: paleta.fondo,
                  child: switch (_donde) {
                    _Donde.cargando => const Splash(),
                    _Donde.fuera => Acceso(alEntrar: _entro),
                    _Donde.dentro => Marco(alSalir: _sali),
                  },
                ),
              ),
            ),
          );
        },
      ),
    );
  }
}

/// Nada de brillo azul de Android al llegar al final del scroll:
/// "nada se mueve solo" (Ley §3).
class _SinBrillo extends ScrollBehavior {
  const _SinBrillo();
  @override
  Widget buildOverscrollIndicator(BuildContext c, Widget hijo, ScrollableDetails d) => hijo;
}

/// Duración de referencia para las transiciones de pantalla.
const Duration transicionPantalla = Diales.medio;
