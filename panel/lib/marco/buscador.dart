import 'dart:async';

import 'package:flutter/widgets.dart';

import '../casa/diales.dart';
import '../casa/iconos.dart';
import '../casa/piezas.dart';
import '../casa/tema.dart';
import '../datos/api.dart';

/// NIVEL 5 — Buscador global: cliente, folio, producto o persona desde
/// cualquier pantalla (Ctrl/Cmd + K).
class Buscador extends StatefulWidget {
  final VoidCallback alCerrar;
  final void Function(String, {Map<String, String>? conFiltro}) vaA;
  const Buscador({super.key, required this.alCerrar, required this.vaA});

  @override
  State<Buscador> createState() => _BuscadorState();
}

class _BuscadorState extends State<Buscador> {
  final _texto = TextEditingController();
  final _foco = FocusNode();
  Timer? _espera;
  List<Map<String, dynamic>> _resultados = [];
  bool _buscando = false;
  bool _buscoAlgo = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _foco.requestFocus());
  }

  @override
  void dispose() {
    _espera?.cancel();
    _texto.dispose();
    _foco.dispose();
    super.dispose();
  }

  void _alEscribir(String v) {
    _espera?.cancel();
    if (v.trim().length < 2) {
      setState(() {
        _resultados = [];
        _buscoAlgo = false;
      });
      return;
    }
    _espera = Timer(const Duration(milliseconds: 220), () => _busca(v.trim()));
  }

  Future<void> _busca(String v) async {
    setState(() => _buscando = true);
    try {
      final r = await Api.yo.get('/buscar', {'q': v});
      if (!mounted) return;
      setState(() {
        _resultados = ((r['resultados'] ?? []) as List)
            .map((e) => (e as Map).cast<String, dynamic>())
            .toList();
        _buscando = false;
        _buscoAlgo = true;
      });
    } on ErrorDeCasa {
      if (!mounted) return;
      setState(() {
        _buscando = false;
        _buscoAlgo = true;
        _resultados = [];
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final p = Casa.de(context).paleta;
    return Stack(
      children: [
        Positioned.fill(
          child: GestureDetector(
            onTap: widget.alCerrar,
            child: ColoredBox(color: const Color(0xFF000814).withValues(alpha: 0.52)),
          ),
        ),
        Align(
          alignment: Alignment.topCenter,
          child: Padding(
            padding: const EdgeInsets.only(top: 72, left: 16, right: 16),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 560),
              child: Container(
                decoration: BoxDecoration(
                  color: p.fondo2,
                  borderRadius: BorderRadius.circular(Diales.radioTarjeta),
                  border: Border.all(color: p.lineaFuerte, width: Diales.linea),
                  boxShadow: p.sombra(fuerza: 1.5),
                ),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    // la caja de escribir
                    Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 14),
                      child: Row(
                        children: [
                          Ico('buscar', color: p.acento, tam: Diales.iconoGrande),
                          const SizedBox(width: 10),
                          Expanded(
                            child: Focus(
                              focusNode: _foco,
                              child: EditableTextSimple(
                                control: _texto,
                                pista: 'Cliente, producto, folio o persona…',
                                alCambiar: _alEscribir,
                              ),
                            ),
                          ),
                          BotonIcono('cerrar',
                              paraLectores: 'Cerrar el buscador',
                              alTocar: widget.alCerrar),
                        ],
                      ),
                    ),
                    const Linea(),

                    if (_buscando)
                      const Padding(
                        padding: EdgeInsets.all(Diales.aire),
                        child: SiluetaLista(cuantos: 3),
                      )
                    else if (_resultados.isEmpty && _buscoAlgo)
                      Padding(
                        padding: const EdgeInsets.all(Diales.aireGrande),
                        child: Text('No encontré nada con eso.',
                            style: Letra.chico(p), textAlign: TextAlign.center),
                      )
                    else if (_resultados.isEmpty)
                      Padding(
                        padding: const EdgeInsets.all(Diales.aireGrande),
                        child: Text('Escribe al menos dos letras.',
                            style: Letra.nota(p), textAlign: TextAlign.center),
                      )
                    else
                      ConstrainedBox(
                        constraints: const BoxConstraints(maxHeight: 400),
                        child: ListView.separated(
                          shrinkWrap: true,
                          padding: const EdgeInsets.symmetric(vertical: 6),
                          itemCount: _resultados.length,
                          separatorBuilder: (_, __) => const Linea(),
                          itemBuilder: (_, i) {
                            final r = _resultados[i];
                            return Hundible(
                              haptico: HapticoTipo.seleccion,
                              paraLectores: '${r['tipo']}: ${r['titulo']}',
                              alTocar: () {
                                widget.vaA((r['modulo'] ?? 'inicio').toString());
                                widget.alCerrar();
                              },
                              construye: (_, __) => Padding(
                                padding: const EdgeInsets.symmetric(
                                    horizontal: 14, vertical: 10),
                                child: Row(
                                  children: [
                                    Ico(
                                      _icono((r['modulo'] ?? '').toString()),
                                      color: p.texto3,
                                      tam: Diales.icono,
                                    ),
                                    const SizedBox(width: 11),
                                    Expanded(
                                      child: Column(
                                        crossAxisAlignment: CrossAxisAlignment.start,
                                        children: [
                                          Text((r['titulo'] ?? '').toString(),
                                              style: Letra.subtitulo(p),
                                              maxLines: 1,
                                              overflow: TextOverflow.ellipsis),
                                          if ((r['nota'] ?? '').toString().isNotEmpty)
                                            Text(r['nota'].toString(),
                                                style: Letra.nota(p),
                                                maxLines: 1,
                                                overflow: TextOverflow.ellipsis),
                                        ],
                                      ),
                                    ),
                                    const SizedBox(width: 8),
                                    Senal((r['tipo'] ?? '').toString()),
                                  ],
                                ),
                              ),
                            );
                          },
                        ),
                      ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ],
    );
  }

  static String _icono(String modulo) => switch (modulo) {
        'clientes' => 'clientes',
        'catalogo' => 'catalogo',
        'pedidos' => 'pedidos',
        'citas' => 'citas',
        'accesos' => 'accesos',
        'dispositivos' => 'dispositivos',
        _ => 'buscar',
      };
}
