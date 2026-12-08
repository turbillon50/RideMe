import 'package:flutter/widgets.dart';

/// ╔════════════════════════════════════════════════════════════════════════╗
/// ║  DIALES DE LA CASA — Ley de la Casa §8. Son NÚMEROS OBLIGATORIOS.      ║
/// ║  Perfil por defecto: Premium compacto. Los valores de fábrica de       ║
/// ║  Material NO son los de la casa.                                       ║
/// ╚════════════════════════════════════════════════════════════════════════╝
class Diales {
  const Diales._();

  // ── Línea ───────────────────────────────────────────────────────────────
  /// Bordes y divisores: 1 px. Nunca más de 1.5.
  static const double linea = 1.0;

  // ── Iconos: dibujados para la app, 18–20 px, trazo 1.5 ──────────────────
  static const double icono = 18.0;
  static const double iconoGrande = 20.0;
  static const double trazoIcono = 1.5;

  // ── Botones ─────────────────────────────────────────────────────────────
  /// Alto VISUAL del botón principal. El área táctil invisible es de 48.
  static const double botonAlto = 40.0;
  static const double botonAltoSecundario = 36.0;
  static const double botonTexto = 14.0;
  static const double botonTextoPeso = 600;
  static const double areaTactil = 48.0;

  // ── Chips / pastillas ───────────────────────────────────────────────────
  static const double chipAlto = 32.0;
  static const double chipTexto = 13.0;

  // ── Esquinas ────────────────────────────────────────────────────────────
  static const double radio = 12.0;
  static const double radioTarjeta = 18.0;
  static const double radioChip = 10.0;

  // ── Tipografía. Nada arriba de 22 px. ───────────────────────────────────
  static const double tituloEscritorio = 20.0;
  static const double tituloCelular = 18.0;
  static const double texto = 14.0;
  static const double textoChico = 13.0;
  static const double nota = 12.0;
  static const double maximo = 22.0;

  // ── Hundimiento y movimiento ────────────────────────────────────────────
  static const double hundeEscala = 0.96;
  static const Duration hundeIda = Duration(milliseconds: 90);
  static const Duration hundeVuelta = Duration(milliseconds: 220);
  /// Curva de la casa.
  static const Curve curva = Cubic(0.16, 1, 0.3, 1);
  static const Duration rapido = Duration(milliseconds: 200);
  static const Duration medio = Duration(milliseconds: 300);
  static const Duration lento = Duration(milliseconds: 450);

  // ── Espacios ────────────────────────────────────────────────────────────
  static const double aire = 16.0;
  static const double aireChico = 10.0;
  static const double aireGrande = 24.0;

  // ── El marco ────────────────────────────────────────────────────────────
  static const double menuAncho = 232.0;
  static const double menuAnchoContraido = 56.0;
  static const double barraAlto = 52.0;
  static const double inspectorAncho = 380.0;

  /// A partir de aquí es escritorio: barra lateral fija.
  static const double cortaEscritorio = 900.0;
  static const double cortaTableta = 640.0;

  static double tituloPara(double ancho) =>
      ancho >= cortaTableta ? tituloEscritorio : tituloCelular;
}
