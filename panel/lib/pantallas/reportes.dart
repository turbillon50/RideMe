import 'package:flutter/widgets.dart';

import '../casa/diales.dart';
import '../casa/piezas.dart';
import '../casa/tema.dart';
import '../datos/api.dart';
import 'piezas_pantalla.dart';

/// NIVEL 6 — Reportes. Números REALES que llevan a la acción, dibujados
/// a mano: nada de tarjetas KPI de colores ni librerías de gráficas.
class Reportes extends StatefulWidget {
  const Reportes({super.key});
  @override
  State<Reportes> createState() => _ReportesState();
}

class _ReportesState extends State<Reportes> {
  List<Map<String, dynamic>> _ventas = [];
  List<Map<String, dynamic>> _top = [];
  List<Map<String, dynamic>> _caja = [];
  List<Map<String, dynamic>> _porEstado = [];
  bool _cargando = true;
  String? _error;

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
      final r = await Api.yo.get('/reportes');
      if (!mounted) return;
      setState(() {
        _ventas = ((r['ventas'] ?? []) as List)
            .map((e) => (e as Map).cast<String, dynamic>())
            .toList();
        _top = ((r['top'] ?? []) as List)
            .map((e) => (e as Map).cast<String, dynamic>())
            .toList();
        _caja = ((r['caja'] ?? []) as List)
            .map((e) => (e as Map).cast<String, dynamic>())
            .toList();
        _porEstado = ((r['pedidos_por_estado'] ?? []) as List)
            .map((e) => (e as Map).cast<String, dynamic>())
            .toList();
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

  double get _totalVentas =>
      _ventas.fold(0.0, (s, v) => s + (numero(v['total'])?.toDouble() ?? 0));
  int get _totalPedidos =>
      _ventas.fold(0, (s, v) => s + (numero(v['pedidos'])?.toInt() ?? 0));

  @override
  Widget build(BuildContext context) {
    final p = Casa.de(context).paleta;

    return Cuerpo(
      children: [
        TituloSeccion(
          'Reportes',
          icono: 'reportes',
          nota: 'Cómo va el negocio, en números de verdad',
          acciones: [
            BotonIcono('refrescar', paraLectores: 'Volver a cargar', alTocar: _trae),
          ],
        ),
        const SizedBox(height: Diales.aire),

        if (_error != null)
          Recado(_error!, tipo: 'mal')
        else if (_cargando)
          const SiluetaLista(cuantos: 6)
        else ...[
          Bloque(
            titulo: 'Últimos 14 días',
            icono: 'reportes',
            children: [
              Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(pesos(_totalVentas), style: Letra.cifra(p)),
                        Text('vendido', style: Letra.nota(p)),
                      ],
                    ),
                  ),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text('$_totalPedidos', style: Letra.cifra(p)),
                        Text(_totalPedidos == 1 ? 'pedido' : 'pedidos',
                            style: Letra.nota(p)),
                      ],
                    ),
                  ),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                            _totalPedidos == 0
                                ? '—'
                                : pesos(_totalVentas / _totalPedidos),
                            style: Letra.cifra(p)),
                        Text('por pedido', style: Letra.nota(p)),
                      ],
                    ),
                  ),
                ],
              ),
              const SizedBox(height: Diales.aire),
              if (_ventas.isEmpty)
                Text('Todavía no hay ventas que graficar.', style: Letra.chico(p))
              else
                _Barras(datos: _ventas),
            ],
          ),
          const SizedBox(height: Diales.aireChico),

          if (_porEstado.isNotEmpty) ...[
            Bloque(
              titulo: 'Cómo van tus pedidos',
              icono: 'pedidos',
              children: [
                for (final e in _porEstado)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 8),
                    child: Row(
                      children: [
                        SizedBox(
                          width: 110,
                          child: Text('${e['estado']}',
                              style: Letra.chico(p).copyWith(color: p.texto)),
                        ),
                        Expanded(
                          child: _Linea(
                            valor: (numero(e['c'])?.toDouble() ?? 0),
                            maximo: _porEstado.fold(
                                0.0,
                                (m, x) => (numero(x['c'])?.toDouble() ?? 0) > m
                                    ? (numero(x['c'])?.toDouble() ?? 0)
                                    : m),
                            color: switch ('${e['estado']}') {
                              'nuevo' => p.mal,
                              'preparando' => p.cuidado,
                              'listo' => p.acento2,
                              'entregado' => p.bien,
                              _ => p.texto3,
                            },
                          ),
                        ),
                        const SizedBox(width: 10),
                        Text('${e['c']}',
                            style: Letra.chico(p).copyWith(
                                color: p.texto, fontWeight: FontWeight.w700)),
                      ],
                    ),
                  ),
              ],
            ),
            const SizedBox(height: Diales.aireChico),
          ],

          if (_caja.isNotEmpty) ...[
            Bloque(
              titulo: 'Caja de los últimos 30 días',
              icono: 'caja',
              children: [
                for (final c in _caja)
                  Dato(c['tipo'] == 'ingreso' ? 'Entró' : 'Salió',
                      pesos(c['total'])),
                Dato(
                    'Diferencia',
                    pesos(_caja.fold<double>(
                        0.0,
                        (s, c) =>
                            s +
                            ((c['tipo'] == 'egreso' ? -1 : 1) *
                                (numero(c['total'])?.toDouble() ?? 0))))),
              ],
            ),
            const SizedBox(height: Diales.aireChico),
          ],

          if (_top.isNotEmpty)
            Bloque(
              titulo: 'Tu catálogo',
              nota: 'Precio y existencia de un vistazo',
              icono: 'catalogo',
              children: [
                for (final t in _top)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 7),
                    child: Row(
                      children: [
                        Expanded(
                          child: Text('${t['nombre']}',
                              style: Letra.chico(p).copyWith(color: p.texto),
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis),
                        ),
                        Text('${t['existencia']} en existencia',
                            style: Letra.nota(p)),
                        const SizedBox(width: 12),
                        Text(pesos(t['precio']),
                            style: Letra.chico(p).copyWith(
                                color: p.texto, fontWeight: FontWeight.w700)),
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

/// Barras dibujadas a mano, con la curva de la casa al aparecer.
class _Barras extends StatelessWidget {
  final List<Map<String, dynamic>> datos;
  const _Barras({required this.datos});

  @override
  Widget build(BuildContext context) {
    final p = Casa.de(context).paleta;
    final maximo = datos.fold(
        0.0,
        (m, d) => (numero(d['total'])?.toDouble() ?? 0) > m
            ? (numero(d['total'])?.toDouble() ?? 0)
            : m);
    return SizedBox(
      height: 120,
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.end,
        children: [
          for (final d in datos)
            Expanded(
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 2),
                child: Column(
                  mainAxisAlignment: MainAxisAlignment.end,
                  children: [
                    TweenAnimationBuilder<double>(
                      tween: Tween(
                          begin: 0,
                          end: maximo == 0
                              ? 0
                              : (numero(d['total'])?.toDouble() ?? 0) / maximo),
                      duration: Diales.lento,
                      curve: Diales.curva,
                      builder: (_, v, __) => Container(
                        height: (v * 86).clamp(2.0, 86.0),
                        decoration: BoxDecoration(
                          gradient: LinearGradient(
                            begin: Alignment.topCenter,
                            end: Alignment.bottomCenter,
                            colors: [p.acento, p.acento.withValues(alpha: 0.55)],
                          ),
                          borderRadius: const BorderRadius.vertical(
                              top: Radius.circular(4)),
                        ),
                      ),
                    ),
                    const SizedBox(height: 5),
                    Text('${d['dia']}'.substring(8),
                        style: Letra.nota(p), maxLines: 1, softWrap: false),
                  ],
                ),
              ),
            ),
        ],
      ),
    );
  }
}

class _Linea extends StatelessWidget {
  final double valor;
  final double maximo;
  final Color color;
  const _Linea({required this.valor, required this.maximo, required this.color});

  @override
  Widget build(BuildContext context) {
    final p = Casa.de(context).paleta;
    return Container(
      height: 8,
      decoration: BoxDecoration(
        color: p.superficie2,
        borderRadius: BorderRadius.circular(4),
      ),
      child: FractionallySizedBox(
        alignment: Alignment.centerLeft,
        widthFactor: maximo == 0 ? 0 : (valor / maximo).clamp(0.0, 1.0),
        child: Container(
          decoration: BoxDecoration(
            color: color,
            borderRadius: BorderRadius.circular(4),
          ),
        ),
      ),
    );
  }
}

/// Animación con la curva de la casa (el nombre de Flutter choca con el nuestro).
class TweenAnimationBuilder<T> extends StatefulWidget {
  final Tween<T> tween;
  final Duration duration;
  final Curve curve;
  final Widget Function(BuildContext, T, Widget?) builder;

  const TweenAnimationBuilder({
    super.key,
    required this.tween,
    required this.duration,
    required this.curve,
    required this.builder,
  });

  @override
  State<TweenAnimationBuilder<T>> createState() => _TweenAnimationBuilderState<T>();
}

class _TweenAnimationBuilderState<T> extends State<TweenAnimationBuilder<T>>
    with SingleTickerProviderStateMixin {
  late final AnimationController _c =
      AnimationController(vsync: this, duration: widget.duration)..forward();

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AnimatedBuilder(
        animation: _c,
        builder: (ctx, hijo) => widget.builder(
            ctx, widget.tween.transform(widget.curve.transform(_c.value)), hijo),
      );
}
