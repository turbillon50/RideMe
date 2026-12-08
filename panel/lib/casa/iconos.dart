import 'dart:math' as math;
import 'package:flutter/widgets.dart';
import 'diales.dart';

/// ╔════════════════════════════════════════════════════════════════════════╗
/// ║  ICONOS DE LA CASA — dibujados aquí, trazo 1.5, 18–20 px.              ║
/// ║  Ley de la Casa §5: PROHIBIDAS las bibliotecas genéricas (Lucide,      ║
/// ║  Material Icons) y los emojis. PROHIBIDAS PARA SIEMPRE las             ║
/// ║  estrellitas / destellos (✦) para señalar la IA.                       ║
/// ║  Todo se dibuja sobre una retícula de 24×24 y se escala.               ║
/// ╚════════════════════════════════════════════════════════════════════════╝

typedef _Dibujo = void Function(Path p);

class Ico extends StatelessWidget {
  final String nombre;
  final double tam;
  final Color color;
  final double? trazo;

  const Ico(
    this.nombre, {
    super.key,
    this.tam = Diales.icono,
    required this.color,
    this.trazo,
  });

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: tam,
      height: tam,
      child: CustomPaint(
        painter: _PintaIcono(nombre, color, trazo ?? Diales.trazoIcono),
      ),
    );
  }
}

class _PintaIcono extends CustomPainter {
  final String nombre;
  final Color color;
  final double trazo;
  const _PintaIcono(this.nombre, this.color, this.trazo);

  @override
  void paint(Canvas canvas, Size size) {
    final k = size.width / 24.0;
    canvas.save();
    canvas.scale(k, k);
    final p = Path();
    final dibujo = _mapa[nombre] ?? _mapa['punto']!;
    dibujo(p);
    final pincel = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = trazo / k
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round
      ..color = color;
    canvas.drawPath(p, pincel);
    canvas.restore();
  }

  @override
  bool shouldRepaint(_PintaIcono v) =>
      v.nombre != nombre || v.color != color || v.trazo != trazo;
}

// ── ayudas de dibujo sobre la retícula de 24 ──────────────────────────────
void _l(Path p, double x1, double y1, double x2, double y2) {
  p.moveTo(x1, y1);
  p.lineTo(x2, y2);
}

void _rect(Path p, double x, double y, double w, double h, [double r = 2]) {
  p.addRRect(RRect.fromRectAndRadius(Rect.fromLTWH(x, y, w, h), Radius.circular(r)));
}

void _circ(Path p, double cx, double cy, double r) {
  p.addOval(Rect.fromCircle(center: Offset(cx, cy), radius: r));
}

void _arco(Path p, double cx, double cy, double r, double desdeGrados, double barridoGrados) {
  p.addArc(Rect.fromCircle(center: Offset(cx, cy), radius: r),
      desdeGrados * math.pi / 180, barridoGrados * math.pi / 180);
}

void _poli(Path p, List<double> pts, {bool cierra = false}) {
  p.moveTo(pts[0], pts[1]);
  for (var i = 2; i < pts.length; i += 2) {
    p.lineTo(pts[i], pts[i + 1]);
  }
  if (cierra) p.close();
}

final Map<String, _Dibujo> _mapa = {
  // ── menú: lenguaje de dueño ───────────────────────────────────────────
  'inicio': (p) {
    _poli(p, [3, 11, 12, 4, 21, 11]);
    _poli(p, [5.5, 9.5, 5.5, 20, 18.5, 20, 18.5, 9.5]);
    _rect(p, 10, 14, 4, 6, 0.5);
  },
  'pendientes': (p) {
    _poli(p, [4, 7, 6, 9, 9.5, 5.5]);
    _poli(p, [4, 14, 6, 16, 9.5, 12.5]);
    _l(p, 13, 7, 20, 7);
    _l(p, 13, 14, 20, 14);
    _l(p, 4, 20, 20, 20);
  },
  'catalogo': (p) {
    _poli(p, [4, 10, 11, 3.5, 20.5, 3.5, 20.5, 13, 14, 20, 4, 10], cierra: true);
    _circ(p, 16.5, 7.5, 1.4);
  },
  'clientes': (p) {
    _circ(p, 9.5, 8, 3.2);
    _arco(p, 9.5, 19, 6, 200, 140);
    _arco(p, 16.5, 8, 2.6, -60, 120);
    _arco(p, 17.5, 19, 5, 230, 70);
  },
  'datos': (p) {
    _l(p, 7, 14, 7, 4);
    _poli(p, [4, 7, 7, 4, 10, 7]);
    _l(p, 17, 10, 17, 20);
    _poli(p, [14, 17, 17, 20, 20, 17]);
  },
  'pagina': (p) {
    _rect(p, 3.5, 4.5, 17, 15, 2.5);
    _l(p, 3.5, 9, 20.5, 9);
    _circ(p, 6.2, 6.8, 0.7);
    _circ(p, 8.6, 6.8, 0.7);
    _l(p, 7, 12.5, 17, 12.5);
    _l(p, 7, 16, 13.5, 16);
  },
  'archivos': (p) {
    _rect(p, 3.5, 5.5, 17, 13, 2.5);
    _circ(p, 8.5, 10, 1.6);
    _poli(p, [4.5, 17, 10, 12, 13.5, 15.5, 16.5, 12.5, 20, 16.5]);
  },
  'accesos': (p) {
    _circ(p, 8.5, 9.5, 3.6);
    _l(p, 11, 12, 19, 20);
    _l(p, 16.5, 17.5, 18.5, 15.5);
    _l(p, 19, 20, 21, 18);
  },
  'papelera': (p) {
    _l(p, 4, 7, 20, 7);
    _poli(p, [6, 7, 7, 20.5, 17, 20.5, 18, 7]);
    _poli(p, [9.5, 7, 9.5, 4.5, 14.5, 4.5, 14.5, 7]);
    _l(p, 10.5, 11, 10.5, 17);
    _l(p, 13.5, 11, 13.5, 17);
  },
  'bitacora': (p) {
    _circ(p, 12, 12, 8.2);
    _poli(p, [12, 7.2, 12, 12.4, 16, 14.6]);
  },
  'conexion': (p) {
    _circ(p, 6, 6, 2.4);
    _circ(p, 18, 6, 2.4);
    _circ(p, 12, 18, 2.4);
    _l(p, 7.6, 7.6, 10.6, 15.8);
    _l(p, 16.4, 7.6, 13.4, 15.8);
    _l(p, 8.4, 6, 15.6, 6);
  },
  'integraciones': (p) {
    _arco(p, 10, 12, 5, 140, 260);
    _l(p, 10, 7, 17, 7);
    _arco(p, 17, 11.5, 4.5, -90, 180);
    _l(p, 17, 16, 11.5, 16);
  },
  'avisos': (p) {
    _poli(p, [6.5, 17, 6.5, 10.5, 12, 5.5, 17.5, 10.5, 17.5, 17], cierra: false);
    _l(p, 4.5, 17, 19.5, 17);
    _arco(p, 12, 17.6, 2.6, 0, 180);
  },
  'mapas': (p) {
    _poli(p, [12, 21, 6.5, 13.5, 12, 3.5, 17.5, 13.5, 12, 21], cierra: true);
    _circ(p, 12, 10.5, 2.5);
  },
  'donde': (p) {
    _circ(p, 12, 12, 8.2);
    _poli(p, [15.5, 8.5, 10.5, 10.5, 8.5, 15.5, 13.5, 13.5, 15.5, 8.5], cierra: true);
  },
  'camaras': (p) {
    _rect(p, 3, 7, 14, 11, 2.5);
    _poli(p, [17, 11, 21, 8.5, 21, 16.5, 17, 14]);
    _circ(p, 9.5, 12.5, 2.6);
  },
  'dispositivos': (p) {
    _rect(p, 4, 5, 16, 9, 2);
    _l(p, 7, 17.5, 17, 17.5);
    _l(p, 12, 14, 12, 17.5);
    _l(p, 7.5, 8.5, 13, 8.5);
    _circ(p, 16, 8.5, 0.9);
  },
  'pedidos': (p) {
    _poli(p, [5, 8, 19, 8, 18, 20.5, 6, 20.5, 5, 8], cierra: true);
    _arco(p, 12, 8, 3.6, 180, 180);
    _l(p, 8.4, 8, 8.4, 6.2);
    _l(p, 15.6, 8, 15.6, 6.2);
  },
  'citas': (p) {
    _rect(p, 3.5, 5.5, 17, 15, 2.5);
    _l(p, 3.5, 10, 20.5, 10);
    _l(p, 8, 3.5, 8, 7);
    _l(p, 16, 3.5, 16, 7);
    _circ(p, 8.5, 14, 1.1);
    _circ(p, 12, 14, 1.1);
    _circ(p, 8.5, 17.5, 1.1);
  },
  'caja': (p) {
    _rect(p, 3, 7, 18, 11, 2.5);
    _circ(p, 12, 12.5, 2.8);
    _l(p, 6.5, 10.5, 6.5, 14.5);
    _l(p, 17.5, 10.5, 17.5, 14.5);
  },
  'inventario': (p) {
    _poli(p, [12, 3.5, 20.5, 8, 20.5, 16.5, 12, 21, 3.5, 16.5, 3.5, 8], cierra: true);
    _poli(p, [3.5, 8, 12, 12.5, 20.5, 8]);
    _l(p, 12, 12.5, 12, 21);
  },
  'promociones': (p) {
    _rect(p, 3.5, 9, 17, 11.5, 2);
    _l(p, 3.5, 13, 20.5, 13);
    _l(p, 12, 9, 12, 20.5);
    _arco(p, 8.5, 7.5, 2.4, 30, 300);
    _arco(p, 15.5, 7.5, 2.4, -150, 300);
  },
  'soporte': (p) {
    _poli(p, [4, 6.5, 20, 6.5, 20, 16, 12.5, 16, 8, 19.5, 8, 16, 4, 16], cierra: true);
    _l(p, 8, 10, 16, 10);
    _l(p, 8, 13, 13, 13);
  },
  'sucursales': (p) {
    _poli(p, [3.5, 9.5, 6, 4.5, 18, 4.5, 20.5, 9.5]);
    _poli(p, [5, 9.5, 5, 20, 19, 20, 19, 9.5]);
    _rect(p, 9.5, 13.5, 5, 6.5, 0.5);
    _l(p, 3.5, 9.5, 20.5, 9.5);
  },
  'reportes': (p) {
    _l(p, 4, 20, 20, 20);
    _l(p, 4, 20, 4, 4);
    _rect(p, 7.5, 13, 3, 7, 0.8);
    _rect(p, 12.5, 9, 3, 11, 0.8);
    _rect(p, 17, 5.5, 3, 14.5, 0.8);
  },
  'ayuda': (p) {
    _circ(p, 12, 12, 8.2);
    _arco(p, 12, 9.8, 2.5, 170, 230);
    _l(p, 12, 12.6, 12, 14.6);
    _circ(p, 12, 17, 0.6);
  },
  'perfil': (p) {
    _circ(p, 12, 8.5, 3.6);
    _arco(p, 12, 20, 6.6, 195, 150);
  },
  'contratos': (p) {
    _poli(p, [6, 3.5, 15, 3.5, 19, 7.5, 19, 20.5, 6, 20.5], cierra: true);
    _poli(p, [15, 3.5, 15, 7.5, 19, 7.5]);
    _l(p, 9, 12, 16, 12);
    _l(p, 9, 15.5, 14, 15.5);
  },
  'comisiones': (p) {
    _circ(p, 12, 12, 8.2);
    _l(p, 12, 6.5, 12, 17.5);
    _arco(p, 12, 9.6, 2.6, 0, 200);
    _arco(p, 12, 14.4, 2.6, 180, 200);
  },

  // ── acciones ──────────────────────────────────────────────────────────
  'mas': (p) {
    _l(p, 12, 5.5, 12, 18.5);
    _l(p, 5.5, 12, 18.5, 12);
  },
  'menos': (p) => _l(p, 5.5, 12, 18.5, 12),
  'lapiz': (p) {
    _poli(p, [4.5, 19.5, 5.5, 15.5, 16, 5, 19, 8, 8.5, 18.5, 4.5, 19.5], cierra: true);
    _l(p, 14, 7, 17, 10);
  },
  'buscar': (p) {
    _circ(p, 10.5, 10.5, 5.6);
    _l(p, 14.6, 14.6, 19.5, 19.5);
  },
  'cerrar': (p) {
    _l(p, 6.5, 6.5, 17.5, 17.5);
    _l(p, 17.5, 6.5, 6.5, 17.5);
  },
  'check': (p) => _poli(p, [5, 12.5, 9.5, 17, 19, 7]),
  'arriba': (p) {
    _l(p, 12, 19, 12, 6);
    _poli(p, [6.5, 11.5, 12, 6, 17.5, 11.5]);
  },
  'abajo': (p) {
    _l(p, 12, 5, 12, 18);
    _poli(p, [6.5, 12.5, 12, 18, 17.5, 12.5]);
  },
  'izquierda': (p) {
    _l(p, 19, 12, 6, 12);
    _poli(p, [11.5, 6.5, 6, 12, 11.5, 17.5]);
  },
  'derecha': (p) {
    _l(p, 5, 12, 18, 12);
    _poli(p, [12.5, 6.5, 18, 12, 12.5, 17.5]);
  },
  'subir': (p) {
    _l(p, 12, 16.5, 12, 4.5);
    _poli(p, [7.5, 9, 12, 4.5, 16.5, 9]);
    _poli(p, [4, 16, 4, 20, 20, 20, 20, 16]);
  },
  'bajar': (p) {
    _l(p, 12, 4.5, 12, 16.5);
    _poli(p, [7.5, 12, 12, 16.5, 16.5, 12]);
    _poli(p, [4, 16, 4, 20, 20, 20, 20, 16]);
  },
  'refrescar': (p) {
    _arco(p, 12, 12, 7.2, -60, 280);
    _poli(p, [15.5, 3.5, 18.6, 6.4, 15, 8.6]);
  },
  'ojo': (p) {
    p.moveTo(3, 12);
    p.quadraticBezierTo(12, 3.5, 21, 12);
    p.quadraticBezierTo(12, 20.5, 3, 12);
    _circ(p, 12, 12, 2.8);
  },
  'ojo-cerrado': (p) {
    p.moveTo(3, 12);
    p.quadraticBezierTo(12, 3.5, 21, 12);
    p.quadraticBezierTo(12, 20.5, 3, 12);
    _l(p, 5, 19, 19, 5);
  },
  'candado': (p) {
    _rect(p, 5, 10.5, 14, 10, 2);
    _arco(p, 12, 10.5, 4.2, 180, 180);
    _l(p, 12, 14, 12, 17);
  },
  'sol': (p) {
    _circ(p, 12, 12, 4.2);
    for (var i = 0; i < 8; i++) {
      final a = i * math.pi / 4;
      _l(p, 12 + math.cos(a) * 6.6, 12 + math.sin(a) * 6.6,
          12 + math.cos(a) * 8.6, 12 + math.sin(a) * 8.6);
    }
  },
  'luna': (p) {
    p.moveTo(16.5, 4.5);
    p.cubicTo(11, 6.5, 8.5, 12, 11, 16.8);
    p.cubicTo(12.6, 19.8, 15.8, 21, 18.8, 20.2);
    p.cubicTo(13.4, 17.4, 11.8, 10.4, 16.5, 4.5);
    p.close();
  },
  'opciones': (p) {
    _circ(p, 12, 5.6, 1.1);
    _circ(p, 12, 12, 1.1);
    _circ(p, 12, 18.4, 1.1);
  },
  'filtro': (p) {
    _l(p, 3.5, 6.5, 20.5, 6.5);
    _l(p, 6.5, 12, 17.5, 12);
    _l(p, 9.5, 17.5, 14.5, 17.5);
  },
  'escanear': (p) {
    _poli(p, [4, 9, 4, 5, 8, 5]);
    _poli(p, [16, 5, 20, 5, 20, 9]);
    _poli(p, [20, 15, 20, 19, 16, 19]);
    _poli(p, [8, 19, 4, 19, 4, 15]);
    _l(p, 4, 12, 20, 12);
  },
  'imprimir': (p) {
    _poli(p, [7, 9, 7, 4, 17, 4, 17, 9]);
    _rect(p, 3.5, 9, 17, 7, 2);
    _poli(p, [7, 14, 7, 20.5, 17, 20.5, 17, 14]);
    _l(p, 9.5, 17.5, 14.5, 17.5);
  },
  'tarjeta': (p) {
    _rect(p, 3, 6, 18, 12, 2.5);
    _l(p, 3, 10, 21, 10);
    _l(p, 6.5, 14.5, 10.5, 14.5);
  },
  'guardar': (p) {
    _poli(p, [4.5, 4.5, 16, 4.5, 19.5, 8, 19.5, 19.5, 4.5, 19.5], cierra: true);
    _rect(p, 8, 4.5, 8, 5, 0.5);
    _rect(p, 7.5, 13, 9, 6.5, 1);
  },
  'enlace': (p) {
    _arco(p, 9, 15, 4.2, 45, 250);
    _arco(p, 15, 9, 4.2, -135, 250);
    _l(p, 9.8, 14.2, 14.2, 9.8);
  },
  'reloj': (p) {
    _circ(p, 12, 12, 8.2);
    _poli(p, [12, 7.5, 12, 12.3, 15.6, 14.2]);
  },
  'campana': (p) {
    _poli(p, [7, 16.5, 7, 10.5, 12, 6, 17, 10.5, 17, 16.5]);
    _l(p, 5, 16.5, 19, 16.5);
    _arco(p, 12, 17, 2.4, 0, 180);
    _l(p, 12, 6, 12, 4);
  },
  'menu': (p) {
    _l(p, 4, 7, 20, 7);
    _l(p, 4, 12, 20, 12);
    _l(p, 4, 17, 20, 17);
  },
  'contraer': (p) {
    _l(p, 9.5, 5, 9.5, 19);
    _poli(p, [17, 8.5, 13.5, 12, 17, 15.5]);
    _l(p, 4.5, 5, 4.5, 19);
  },
  'expandir': (p) {
    _l(p, 9.5, 5, 9.5, 19);
    _poli(p, [13.5, 8.5, 17, 12, 13.5, 15.5]);
    _l(p, 4.5, 5, 4.5, 19);
  },
  'punto': (p) => _circ(p, 12, 12, 3),
  'alerta': (p) {
    _poli(p, [12, 4, 21, 19.5, 3, 19.5], cierra: true);
    _l(p, 12, 9.5, 12, 14);
    _circ(p, 12, 16.8, 0.55);
  },
  'bien': (p) {
    _circ(p, 12, 12, 8.2);
    _poli(p, [8, 12.4, 10.8, 15.2, 16.2, 9.2]);
  },
  'salir': (p) {
    _poli(p, [13, 4.5, 5, 4.5, 5, 19.5, 13, 19.5]);
    _l(p, 10, 12, 20.5, 12);
    _poli(p, [17, 8.5, 20.5, 12, 17, 15.5]);
  },
  'foto': (p) {
    _rect(p, 3, 6.5, 18, 13, 2.5);
    _circ(p, 12, 13, 3.6);
    _poli(p, [8.5, 6.5, 10, 4, 14, 4, 15.5, 6.5]);
  },
  'video': (p) {
    _rect(p, 3, 6, 13, 12, 2.5);
    _poli(p, [16, 10.5, 21, 7.5, 21, 16.5, 16, 13.5], cierra: true);
  },
  'capas': (p) {
    _poli(p, [12, 3.5, 21, 8, 12, 12.5, 3, 8], cierra: true);
    _poli(p, [4.5, 11.5, 12, 15.5, 19.5, 11.5]);
    _poli(p, [4.5, 15.5, 12, 19.5, 19.5, 15.5]);
  },
  'arrastrar': (p) {
    _circ(p, 9.5, 7, 1.05);
    _circ(p, 14.5, 7, 1.05);
    _circ(p, 9.5, 12, 1.05);
    _circ(p, 14.5, 12, 1.05);
    _circ(p, 9.5, 17, 1.05);
    _circ(p, 14.5, 17, 1.05);
  },
};

/// Los nombres que existen, para que nadie pida uno que no está.
const Set<String> iconosQueHay = {
  'inicio', 'pendientes', 'catalogo', 'clientes', 'datos', 'pagina', 'archivos',
  'accesos', 'papelera', 'bitacora', 'conexion', 'integraciones', 'avisos',
  'mapas', 'donde', 'camaras', 'dispositivos', 'pedidos', 'citas', 'caja',
  'inventario', 'promociones', 'soporte', 'sucursales', 'reportes', 'ayuda',
  'perfil', 'contratos', 'comisiones', 'mas', 'menos', 'lapiz', 'buscar',
  'cerrar', 'check', 'arriba', 'abajo', 'izquierda', 'derecha', 'subir',
  'bajar', 'refrescar', 'ojo', 'ojo-cerrado', 'candado', 'sol', 'luna',
  'opciones', 'filtro', 'escanear', 'imprimir', 'tarjeta', 'guardar', 'enlace',
  'reloj', 'campana', 'menu', 'contraer', 'expandir', 'punto', 'alerta',
  'bien', 'salir', 'foto', 'video', 'capas', 'arrastrar',
};
