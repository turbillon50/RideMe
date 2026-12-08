import 'package:flutter/widgets.dart';
import 'package:material_ui/material_ui.dart' show Scrollbar;

import '../casa/diales.dart';
import '../casa/iconos.dart';
import '../casa/piezas.dart';
import '../casa/tema.dart';

/// El cuerpo de cualquier pantalla: scroll, aire y ancho cómodo de lectura.
/// En escritorio el contenido no se estira a lo bruto (Ley §4 punto 15).
class Cuerpo extends StatelessWidget {
  final List<Widget> children;
  final double anchoMaximo;
  const Cuerpo({super.key, required this.children, this.anchoMaximo = 1180});

  @override
  Widget build(BuildContext context) {
    return Scrollbar(
      child: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(
            Diales.aire, Diales.aire, Diales.aire, Diales.aireGrande * 2),
        child: Align(
          alignment: Alignment.topLeft,
          child: ConstrainedBox(
            constraints: BoxConstraints(maxWidth: anchoMaximo),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: children,
            ),
          ),
        ),
      ),
    );
  }
}

/// Un renglón de datos "etiqueta → valor" dentro del detalle.
class Dato extends StatelessWidget {
  final String etiqueta;
  final String valor;
  final Widget? extra;
  const Dato(this.etiqueta, this.valor, {super.key, this.extra});

  @override
  Widget build(BuildContext context) {
    final p = Casa.de(context).paleta;
    return Padding(
      padding: const EdgeInsets.only(bottom: 9),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            width: 118,
            child: Text(etiqueta, style: Letra.nota(p)),
          ),
          Expanded(
            child: extra ??
                Text(valor, style: Letra.chico(p).copyWith(color: p.texto)),
          ),
        ],
      ),
    );
  }
}

/// Un bloque con su título chico, para agrupar dentro de una pantalla.
class Bloque extends StatelessWidget {
  final String titulo;
  final String? nota;
  final List<Widget> children;
  final List<Widget> acciones;
  final String? icono;

  const Bloque({
    super.key,
    required this.titulo,
    required this.children,
    this.nota,
    this.acciones = const [],
    this.icono,
  });

  @override
  Widget build(BuildContext context) {
    final p = Casa.de(context).paleta;
    return Tarjeta(
      hijo: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              if (icono != null) ...[
                Ico(icono!, color: p.acento, tam: Diales.icono),
                const SizedBox(width: 8),
              ],
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(titulo, style: Letra.subtitulo(p),
                        maxLines: 1, overflow: TextOverflow.ellipsis),
                    if (nota != null)
                      Padding(
                        padding: const EdgeInsets.only(top: 2),
                        child: Text(nota!, style: Letra.nota(p)),
                      ),
                  ],
                ),
              ),
              ...acciones,
            ],
          ),
          const SizedBox(height: Diales.aireChico),
          ...children,
        ],
      ),
    );
  }
}

/// Lo que ve alguien cuyo rol no alcanza: el 403 del servidor, en palabras.
class NoTeToca extends StatelessWidget {
  final String seccion;
  const NoTeToca(this.seccion, {super.key});

  @override
  Widget build(BuildContext context) {
    return Cuerpo(
      children: [
        Vacio(
          icono: 'candado',
          texto: 'Tu acceso no incluye $seccion.',
          queHacer: 'Si lo necesitas, pídeselo al dueño del negocio.',
        ),
      ],
    );
  }
}

/// Neon manda numeric (precio, total, monto) y bigint (bytes) como texto
/// para no perder precisión. Un `as num` con ese texto tumba la pantalla en release.
num? numero(Object? v) {
  if (v == null) return null;
  if (v is num) return v;
  if (v is String) return num.tryParse(v.trim());
  return null;
}

/// Dinero en pesos, siempre igual en todo el panel.
String pesos(Object? v) {
  final n = v is num ? v.toDouble() : double.tryParse('${v ?? 0}') ?? 0;
  final entero = n.truncate();
  final centavos = ((n - entero) * 100).round().abs().toString().padLeft(2, '0');
  final conComas = entero
      .abs()
      .toString()
      .split('')
      .reversed
      .join()
      .replaceAllMapped(RegExp(r'\d{3}'), (m) => '${m[0]},')
      .split('')
      .reversed
      .join()
      .replaceFirst(RegExp(r'^,'), '');
  return '${n < 0 ? '-' : ''}\$$conComas.$centavos';
}

/// Fechas en palabras del negocio, nunca un ISO crudo.
String cuando(Object? v, {bool conHora = true}) {
  if (v == null) return '—';
  final d = DateTime.tryParse(v.toString());
  if (d == null) return v.toString();
  final l = d.toLocal();
  const meses = [
    'ene', 'feb', 'mar', 'abr', 'may', 'jun',
    'jul', 'ago', 'sep', 'oct', 'nov', 'dic'
  ];
  final hoy = DateTime.now();
  final mismoDia = l.year == hoy.year && l.month == hoy.month && l.day == hoy.day;
  final hora =
      '${l.hour.toString().padLeft(2, '0')}:${l.minute.toString().padLeft(2, '0')}';
  if (mismoDia && conHora) return 'hoy $hora';
  final fecha = '${l.day} ${meses[l.month - 1]}';
  return conHora ? '$fecha, $hora' : fecha;
}

/// "hace 3 minutos", "hace 2 horas".
String hace(Object? v) {
  if (v == null) return 'nunca';
  final d = DateTime.tryParse(v.toString());
  if (d == null) return '—';
  final m = DateTime.now().difference(d.toLocal()).inMinutes;
  if (m < 1) return 'ahorita';
  if (m == 1) return 'hace 1 minuto';
  if (m < 60) return 'hace $m minutos';
  final h = (m / 60).floor();
  if (h == 1) return 'hace 1 hora';
  if (h < 24) return 'hace $h horas';
  final dias = (h / 24).floor();
  return dias == 1 ? 'ayer' : 'hace $dias días';
}
