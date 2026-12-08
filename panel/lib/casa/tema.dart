import 'package:flutter/widgets.dart';
import 'diales.dart';

/// Ley de la Casa §9 COLOR — nada opaco, todo cañón.
/// Oscuro CON TINTE (nunca #000000), claro MUY PURO.
/// Prohibidos: champán, café, arena, tierra y dorados.
@immutable
class Paleta {
  final bool esOscuro;

  /// Fondo general. Oscuro: azul noche con matiz. Claro: blanco puro.
  final Color fondo;
  /// Un escalón arriba del fondo (barra lateral, hojas).
  final Color fondo2;
  /// Superficie de tarjetas y renglones.
  final Color superficie;
  /// Superficie levantada (inspector, menú abierto).
  final Color superficie2;
  /// Líneas de 1 px.
  final Color linea;
  final Color lineaFuerte;

  /// Texto. En oscuro es blanco CÁLIDO, nunca #FFFFFF puro.
  final Color texto;
  final Color texto2;
  final Color texto3;

  /// Acentos vivos (HSL s ≥ 70%, l 50–65%).
  final Color acento;
  final Color acentoTexto;
  final Color acento2;

  /// Señales.
  final Color bien;
  final Color cuidado;
  final Color mal;

  const Paleta({
    required this.esOscuro,
    required this.fondo,
    required this.fondo2,
    required this.superficie,
    required this.superficie2,
    required this.linea,
    required this.lineaFuerte,
    required this.texto,
    required this.texto2,
    required this.texto3,
    required this.acento,
    required this.acentoTexto,
    required this.acento2,
    required this.bien,
    required this.cuidado,
    required this.mal,
  });

  /// OSCURO — azul noche. Diseñado, no invertido.
  static Paleta oscuro(Color acento, Color acento2, Color base) => Paleta(
        esOscuro: true,
        fondo: base,
        fondo2: _mezcla(base, const Color(0xFFFFFFFF), 0.035),
        superficie: _mezcla(base, const Color(0xFFFFFFFF), 0.065),
        superficie2: _mezcla(base, const Color(0xFFFFFFFF), 0.10),
        linea: _mezcla(base, const Color(0xFFFFFFFF), 0.14),
        lineaFuerte: _mezcla(base, const Color(0xFFFFFFFF), 0.24),
        texto: const Color(0xFFF4F1EA), // blanco cálido
        texto2: const Color(0xFFB7C2CF),
        texto3: const Color(0xFF8795A6),
        acento: acento,
        acentoTexto: const Color(0xFF07231B),
        acento2: acento2,
        bien: const Color(0xFF2EE0AE),
        cuidado: const Color(0xFFFFC24A),
        mal: const Color(0xFFFF6B6B),
      );

  /// CLARO — muy puro. Fondo limpio, texto con peso, mucho espacio.
  static Paleta claro(Color acento, Color acento2) => Paleta(
        esOscuro: false,
        fondo: const Color(0xFFFFFFFF),
        fondo2: const Color(0xFFF7F9FB),
        superficie: const Color(0xFFFFFFFF),
        superficie2: const Color(0xFFF2F5F8),
        linea: const Color(0xFFE2E8EF),
        lineaFuerte: const Color(0xFFC9D3DE),
        texto: const Color(0xFF0C1620),
        texto2: const Color(0xFF47566A),
        texto3: const Color(0xFF6E7F93),
        acento: _oscurecePara(acento),
        acentoTexto: const Color(0xFFFFFFFF),
        acento2: acento2,
        bien: const Color(0xFF0E9C76),
        cuidado: const Color(0xFFB07400),
        mal: const Color(0xFFD1344B),
      );

  /// En claro el acento se baja de luz para que el texto blanco encima
  /// pase AA, sin apagarlo: se sube la saturación (Ley §9 punto 5).
  static Color _oscurecePara(Color c) {
    final h = HSLColor.fromColor(c);
    return h
        .withLightness((h.lightness * 0.72).clamp(0.26, 0.46))
        .withSaturation((h.saturation * 1.08).clamp(0.70, 1.0))
        .toColor();
  }

  static Color _mezcla(Color a, Color b, double t) => Color.lerp(a, b, t)!;

  /// Sombra de 2 capas TEÑIDA del color de la marca, no gris (Ley §8).
  List<BoxShadow> sombra({double fuerza = 1.0, Color? tinte}) {
    final t = tinte ?? acento;
    final base = esOscuro ? const Color(0xFF000814) : t;
    return [
      BoxShadow(
        color: base.withValues(alpha: (esOscuro ? 0.34 : 0.12) * fuerza),
        offset: Offset(0, 1 * fuerza),
        blurRadius: 2 * fuerza,
      ),
      BoxShadow(
        color: base.withValues(alpha: (esOscuro ? 0.30 : 0.18) * fuerza),
        offset: Offset(0, 8 * fuerza),
        blurRadius: 24 * fuerza,
        spreadRadius: -4,
      ),
    ];
  }

  /// Brillo de borde superior: línea interna de 1 px, blanco al 10–14%.
  Color get brilloBorde =>
      const Color(0xFFFFFFFF).withValues(alpha: esOscuro ? 0.14 : 0.10);

  /// Relleno con degradado leve (4–6% de luminosidad), nunca plano.
  LinearGradient relleno(Color c) {
    final h = HSLColor.fromColor(c);
    return LinearGradient(
      begin: Alignment.topCenter,
      end: Alignment.bottomCenter,
      colors: [
        h.withLightness((h.lightness + 0.05).clamp(0.0, 1.0)).toColor(),
        h.withLightness((h.lightness - 0.01).clamp(0.0, 1.0)).toColor(),
      ],
    );
  }

  /// Degradado sutil de dos tonos del mismo matiz para fondos grandes.
  LinearGradient get fondoHondo {
    final h = HSLColor.fromColor(fondo);
    return LinearGradient(
      begin: Alignment.topLeft,
      end: Alignment.bottomRight,
      colors: [
        h.withLightness((h.lightness + (esOscuro ? 0.025 : -0.012)).clamp(0.0, 1.0)).toColor(),
        fondo,
      ],
    );
  }
}

/// Lleva la paleta viva por el árbol, y el tema claro/oscuro.
class Casa extends InheritedWidget {
  final Paleta paleta;
  final bool oscuro;
  final void Function(bool) cambiaTema;
  final double ancho;

  const Casa({
    super.key,
    required this.paleta,
    required this.oscuro,
    required this.cambiaTema,
    required this.ancho,
    required super.child,
  });

  static Casa de(BuildContext c) {
    final x = c.dependOnInheritedWidgetOfExactType<Casa>();
    assert(x != null, 'Falta el Casa() arriba en el árbol');
    return x!;
  }

  bool get esEscritorio => ancho >= Diales.cortaEscritorio;
  bool get esTableta => ancho >= Diales.cortaTableta;
  double get tituloTam => Diales.tituloPara(ancho);

  @override
  bool updateShouldNotify(Casa anterior) =>
      anterior.oscuro != oscuro ||
      anterior.paleta != paleta ||
      (anterior.ancho >= Diales.cortaEscritorio) != esEscritorio ||
      (anterior.ancho >= Diales.cortaTableta) != esTableta;
}

/// Estilos de texto de la casa. Nada arriba de 22 px.
class Letra {
  static TextStyle titulo(Paleta p, double tam) => TextStyle(
        fontSize: tam.clamp(14.0, Diales.maximo),
        fontWeight: FontWeight.w700,
        // 1.2 para que titulo + nota quepan en los 40 px que manda la casa
        height: 1.2,
        letterSpacing: -0.2,
        color: p.texto,
      );

  static TextStyle subtitulo(Paleta p) => TextStyle(
        fontSize: Diales.texto,
        fontWeight: FontWeight.w600,
        height: 1.3,
        color: p.texto,
      );

  static TextStyle cuerpo(Paleta p) => TextStyle(
        fontSize: Diales.texto,
        fontWeight: FontWeight.w400,
        height: 1.45,
        color: p.texto2,
      );

  static TextStyle chico(Paleta p) => TextStyle(
        fontSize: Diales.textoChico,
        fontWeight: FontWeight.w400,
        height: 1.4,
        color: p.texto2,
      );

  static TextStyle nota(Paleta p) => TextStyle(
        fontSize: Diales.nota,
        fontWeight: FontWeight.w400,
        height: 1.35,
        color: p.texto3,
      );

  static TextStyle boton(Color c) => TextStyle(
        fontSize: Diales.botonTexto,
        fontWeight: FontWeight.w600,
        height: 1.1,
        letterSpacing: 0.1,
        color: c,
      );

  /// Números que el dueño lee de un golpe (totales de un renglón).
  static TextStyle cifra(Paleta p) => TextStyle(
        fontSize: Diales.tituloEscritorio,
        fontWeight: FontWeight.w700,
        height: 1.1,
        letterSpacing: -0.4,
        color: p.texto,
        fontFeatures: const [FontFeature.tabularFigures()],
      );
}
