// PRUEBA DE TAMAÑOS — Ley de la Casa §8 DIALES.
// Falla si:
//   · un título de sección en 1024 o 1440 mide menos de 300 px de ancho,
//   · o más de 40 px de alto,
//   · o un botón pasa de 44 px de alto visual,
//   · o un botón ocupa más del 60% del ancho de su contenedor en escritorio.
//
// Mide el RenderBox de verdad, no una captura: lo que mide es lo que se dibuja.
//
//   flutter test test/tamanos_test.dart

import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart' show MaterialApp;

import 'package:panel_maestro/casa/diales.dart';
import 'package:panel_maestro/casa/piezas.dart';
import 'package:panel_maestro/casa/tema.dart';
import 'package:panel_maestro/casa/iconos.dart';
import 'package:panel_maestro/config/app_config.dart';

/// Los anchos en los que se entrega (Ley del Panel §6 punto 25).
const anchos = <double>[390, 768, 1024, 1440];

/// En estos dos manda la regla de ancho mínimo del título.
const anchosEscritorio = <double>[1024, 1440];

Widget enElMarco(Widget hijo, {required bool oscuro, required double ancho}) {
  final paleta = oscuro
      ? Paleta.oscuro(AppConfig.acento, AppConfig.acento2, AppConfig.oscuroFondo)
      : Paleta.claro(AppConfig.acento, AppConfig.acento2);
  return MaterialApp(
    debugShowCheckedModeBanner: false,
    home: Casa(
      paleta: paleta,
      oscuro: oscuro,
      cambiaTema: (_) {},
      ancho: ancho,
      child: ColoredBox(
        color: paleta.fondo,
        child: Padding(
          padding: const EdgeInsets.all(Diales.aire),
          child: hijo,
        ),
      ),
    ),
  );
}

Future<void> enAncho(WidgetTester tester, double ancho, Widget Function() arma) async {
  tester.view.physicalSize = Size(ancho, 900);
  tester.view.devicePixelRatio = 1.0;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
  await tester.pumpWidget(arma());
  await tester.pump(const Duration(milliseconds: 400));
}

/// Pantalla de muestra con los dos casos que la prueba vigila.
class _Muestra extends StatelessWidget {
  const _Muestra();

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        TituloSeccion(
          'Catálogo y precios',
          icono: 'catalogo',
          nota: 'Lo que cambies aquí se ve en la app de tus clientes',
          acciones: [
            Boton('Exportar', icono: 'bajar', secundario: true,
                tono: Tono.callado, alTocar: () {}),
            const SizedBox(width: 6),
            Boton('Agregar', icono: 'mas', alTocar: () {}),
          ],
        ),
        const SizedBox(height: Diales.aire),
        const TituloSeccion('Pendientes', icono: 'pendientes'),
        const SizedBox(height: Diales.aire),
        const TituloSeccion('Un título bastante más largo para ver si se desborda',
            icono: 'bitacora', nota: 'Con su nota debajo'),
        const SizedBox(height: Diales.aire),
        Align(
          alignment: Alignment.centerLeft,
          child: Boton('Guardar', icono: 'guardar', alTocar: () {}),
        ),
        const SizedBox(height: Diales.aire),
        Row(
          children: [
            Boton('Sí, borrar', tono: Tono.peligro, alTocar: () {}),
            const SizedBox(width: 8),
            Boton('Mejor no', secundario: true, tono: Tono.callado, alTocar: () {}),
          ],
        ),
        const SizedBox(height: Diales.aire),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            Boton('Pedidos', icono: 'pedidos', secundario: true,
                tono: Tono.callado, alTocar: () {}),
            Boton('Citas y agenda', icono: 'citas', secundario: true,
                tono: Tono.callado, alTocar: () {}),
            Boton('Catálogo y precios', icono: 'catalogo', secundario: true,
                tono: Tono.callado, alTocar: () {}),
          ],
        ),
        const SizedBox(height: Diales.aire),
        Pastilla('Un filtro', alTocar: () {}),
      ],
    );
  }
}

void main() {
  group('Títulos de sección', () {
    for (final oscuro in [true, false]) {
      for (final ancho in anchos) {
        testWidgets('miden bien en $ancho px (${oscuro ? 'oscuro' : 'claro'})',
            (tester) async {
          await enAncho(tester, ancho,
              () => enElMarco(const _Muestra(), oscuro: oscuro, ancho: ancho));

          final titulos = find.bySemanticsIdentifier('titulo-seccion');
          expect(titulos, findsWidgets,
              reason: 'no se encontró ningún título de sección');

          final cuantos = tester.widgetList(titulos).length;
          for (var i = 0; i < cuantos; i++) {
            final caja = tester.getRect(titulos.at(i));

            // ALTO: nunca más de 40 px
            expect(caja.height, lessThanOrEqualTo(40.0),
                reason: 'un título de sección mide ${caja.height.toStringAsFixed(1)} px '
                    'de alto en $ancho px; la casa permite 40 como máximo');

            // ANCHO: en escritorio, nunca menos de 300 px
            if (anchosEscritorio.contains(ancho)) {
              expect(caja.width, greaterThanOrEqualTo(300.0),
                  reason: 'un título de sección mide ${caja.width.toStringAsFixed(1)} px '
                      'de ancho en $ancho px; la casa pide 300 como mínimo');
            }
          }
        });
      }
    }
  });

  group('Botones', () {
    for (final oscuro in [true, false]) {
      for (final ancho in anchos) {
        testWidgets('miden bien en $ancho px (${oscuro ? 'oscuro' : 'claro'})',
            (tester) async {
          await enAncho(tester, ancho,
              () => enElMarco(const _Muestra(), oscuro: oscuro, ancho: ancho));

          final botones = find.bySemanticsIdentifier('boton-casa');
          expect(botones, findsWidgets, reason: 'no se encontró ningún botón');

          final cuantos = tester.widgetList(botones).length;
          // el contenedor útil: el ancho de la pantalla menos el aire de los lados
          final contenedor = ancho - Diales.aire * 2;

          for (var i = 0; i < cuantos; i++) {
            // se mide el DIBUJO del botón, no su área táctil invisible de 48
            final marca = find.descendant(
                of: botones.at(i), matching: find.byType(DibujoBoton));
            expect(marca, findsOneWidget,
                reason: 'cada botón tiene que traer su DibujoBoton para medirlo');
            final tamano = tester.getSize(marca);
            final visual = tamano.height;

            expect(visual, lessThanOrEqualTo(44.0),
                reason: 'un botón mide ${visual.toStringAsFixed(1)} px de alto visual '
                    'en $ancho px; la casa permite 44 como máximo');

            expect(visual, greaterThanOrEqualTo(32.0),
                reason: 'un botón mide ${visual.toStringAsFixed(1)} px de alto visual: '
                    'por debajo de 32 ya no se puede tocar a gusto');

            // ANCHO: en escritorio nunca más del 60% de su contenedor
            if (anchosEscritorio.contains(ancho)) {
              final proporcion = tamano.width / contenedor;
              expect(proporcion, lessThanOrEqualTo(0.60),
                  reason: 'un botón ocupa el ${(proporcion * 100).toStringAsFixed(0)}% '
                      'del ancho de su contenedor en $ancho px; la casa permite 60%. '
                      'Los botones van por contenido, nunca a todo lo ancho');
            }
          }
        });
      }
    }
  });

  group('Diales de la casa', () {
    test('los números son los de la Ley §8, perfil Premium compacto', () {
      expect(Diales.linea, 1.0, reason: 'las líneas van de 1 px');
      expect(Diales.icono, 18.0);
      expect(Diales.iconoGrande, 20.0);
      expect(Diales.trazoIcono, 1.5);
      expect(Diales.botonAlto, 40.0);
      expect(Diales.botonAltoSecundario, 36.0);
      expect(Diales.botonTexto, 14.0);
      expect(Diales.areaTactil, 48.0);
      expect(Diales.chipAlto, 32.0);
      expect(Diales.hundeEscala, 0.96);
      expect(Diales.maximo, 22.0, reason: 'nada arriba de 22 px');
      expect(Diales.tituloEscritorio, 20.0);
      expect(Diales.tituloCelular, 18.0);
      expect(Diales.curva, const Cubic(0.16, 1, 0.3, 1),
          reason: 'la curva de la casa');
    });

    test('ningún tamaño de letra pasa de 22 px', () {
      final paleta = Paleta.oscuro(
          AppConfig.acento, AppConfig.acento2, AppConfig.oscuroFondo);
      final estilos = <String, TextStyle>{
        'titulo escritorio': Letra.titulo(paleta, Diales.tituloEscritorio),
        'titulo celular': Letra.titulo(paleta, Diales.tituloCelular),
        'subtitulo': Letra.subtitulo(paleta),
        'cuerpo': Letra.cuerpo(paleta),
        'chico': Letra.chico(paleta),
        'nota': Letra.nota(paleta),
        'cifra': Letra.cifra(paleta),
        'boton': Letra.boton(paleta.texto),
      };
      for (final e in estilos.entries) {
        expect(e.value.fontSize!, lessThanOrEqualTo(Diales.maximo),
            reason: '"${e.key}" mide ${e.value.fontSize} px: la casa corta en 22');
      }
    });

    test('un título que se pasa de 22 px se recorta solo', () {
      final paleta = Paleta.claro(AppConfig.acento, AppConfig.acento2);
      expect(Letra.titulo(paleta, 40).fontSize, Diales.maximo);
    });
  });

  group('Color (Ley §9)', () {
    test('el oscuro NO es negro absoluto y lleva matiz', () {
      final p = Paleta.oscuro(
          AppConfig.acento, AppConfig.acento2, AppConfig.oscuroFondo);
      expect(p.fondo, isNot(const Color(0xFF000000)),
          reason: 'el negro absoluto está prohibido');
      final hsl = HSLColor.fromColor(p.fondo);
      expect(hsl.saturation, greaterThan(0.08),
          reason: 'el fondo oscuro necesita matiz, no gris plano');
      expect(hsl.lightness, lessThan(0.22));
      expect(hsl.hue < 25 || hsl.hue > 55, isTrue,
          reason: 'cafés, arenas y tierras están prohibidos');
    });

    test('el texto en oscuro es blanco cálido, no #FFFFFF', () {
      final p = Paleta.oscuro(
          AppConfig.acento, AppConfig.acento2, AppConfig.oscuroFondo);
      expect(p.texto, isNot(const Color(0xFFFFFFFF)));
    });

    test('los acentos van vivos: saturación ≥ 70% y luz entre 45 y 70', () {
      for (final c in [AppConfig.acento, AppConfig.acento2]) {
        final hsl = HSLColor.fromColor(c);
        expect(hsl.saturation, greaterThanOrEqualTo(0.70),
            reason: 'el acento ${_hex(c)} se ve lavado');
        expect(hsl.lightness, inInclusiveRange(0.45, 0.70),
            reason: 'el acento ${_hex(c)} está fuera de rango');
        expect(hsl.hue < 25 || hsl.hue > 55, isTrue,
            reason: 'el acento ${_hex(c)} cae en los dorados y arenas');
      }
    });

    test('el claro es puro y el texto tiene peso', () {
      final p = Paleta.claro(AppConfig.acento, AppConfig.acento2);
      expect(p.fondo, const Color(0xFFFFFFFF));
      expect(HSLColor.fromColor(p.texto).lightness, lessThan(0.2));
    });

    test('la sombra es de 2 capas y va teñida, no gris', () {
      final p = Paleta.claro(AppConfig.acento, AppConfig.acento2);
      final s = p.sombra();
      expect(s.length, 2, reason: 'la casa pide 2 capas');
      final hsl = HSLColor.fromColor(s.first.color.withValues(alpha: 1));
      expect(hsl.saturation, greaterThan(0.1),
          reason: 'la sombra va teñida de la marca, no gris');
    });
  });

  group('Iconos', () {
    test('todos los iconos del menú están dibujados en la casa', () {
      for (final m in AppConfig.modulos) {
        expect(iconosQueHay.contains(m.icono), isTrue,
            reason: 'falta dibujar el icono "${m.icono}" de ${m.nombre}');
      }
    });
  });
}

String _hex(Color c) =>
    '#${((c.r * 255).round() << 16 | (c.g * 255).round() << 8 | (c.b * 255).round()).toRadixString(16).padLeft(6, '0').toUpperCase()}';
