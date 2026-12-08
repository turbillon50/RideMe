import 'dart:convert';

import 'package:flutter/widgets.dart';

import '../casa/diales.dart';
import '../casa/piezas.dart';
import '../casa/tema.dart';
import '../datos/api.dart';
import '../marco/marco.dart';
import 'lista.dart' show bajaConSesion;
import 'piezas_pantalla.dart';
import 'subir.dart';

/// NIVEL 5 — Importar y exportar (Excel/CSV), según el permiso.
class DatosIO extends StatefulWidget {
  const DatosIO({super.key});
  @override
  State<DatosIO> createState() => _DatosIOState();
}

class _DatosIOState extends State<DatosIO> {
  static const _secciones = [
    ('catalogo', 'Catálogo y precios', 'catalogo'),
    ('clientes', 'Clientes', 'clientes'),
    ('pedidos', 'Pedidos', 'pedidos'),
    ('citas', 'Citas', 'citas'),
    ('pendientes', 'Pendientes', 'pendientes'),
    ('promociones', 'Promociones', 'promociones'),
    ('sucursales', 'Sucursales', 'sucursales'),
    ('caja_movimientos', 'Movimientos de caja', 'caja'),
  ];

  String? _trabajando;
  List<String> _problemas = [];
  String? _bien;

  Future<void> _exporta(String tabla, String nombre) async {
    final ctrl = MarcoCtrl.de(context);
    setState(() {
      _trabajando = tabla;
      _problemas = [];
      _bien = null;
    });
    await bajaConSesion(Api.yo.urlExportar(tabla), '$tabla.csv',
        alFallar: (m) => ctrl.avisa(m, tipo: 'mal'));
    if (!mounted) return;
    setState(() {
      _trabajando = null;
      _bien = 'Se bajó el archivo de $nombre.';
    });
  }

  Future<void> _importa(String tabla, String nombre) async {
    final ctrl = MarcoCtrl.de(context);
    setState(() {
      _trabajando = tabla;
      _problemas = [];
      _bien = null;
    });
    try {
      final a = await escogeArchivo(acepta: '.csv,text/csv');
      if (a == null) {
        setState(() => _trabajando = null);
        return;
      }
      final texto = utf8.decode(a.bytes, allowMalformed: true);
      final r = await Api.yo.post('/datos/$tabla/importar', {'csv': texto});
      if (!mounted) return;
      final metidos = (r['metidos'] as num?)?.toInt() ?? 0;
      final problemas =
          ((r['problemas'] ?? []) as List).map((e) => '$e').toList();
      setState(() {
        _trabajando = null;
        _problemas = problemas;
        _bien = metidos == 0
            ? null
            : 'Se metieron $metidos ${metidos == 1 ? 'renglón' : 'renglones'} a $nombre.';
      });
      ctrl.recargaContadores();
    } on ErrorDeCasa catch (e) {
      if (!mounted) return;
      setState(() => _trabajando = null);
      ctrl.avisa(e.mensaje, tipo: 'mal');
    }
  }

  @override
  Widget build(BuildContext context) {
    final p = Casa.de(context).paleta;

    return Cuerpo(
      children: [
        const TituloSeccion(
          'Importar y exportar',
          icono: 'datos',
          nota: 'Baja tus datos a Excel o sube una lista de golpe',
        ),
        const SizedBox(height: Diales.aire),

        const Recado(
            'Los archivos salen y entran en CSV, que Excel abre y guarda sin problema. '
            'Para subir, usa como guía un archivo que hayas bajado de aquí.',
            tipo: 'cuidado'),
        const SizedBox(height: Diales.aire),

        if (_bien != null) ...[
          Recado(_bien!, tipo: 'bien'),
          const SizedBox(height: Diales.aire),
        ],

        if (_problemas.isNotEmpty) ...[
          Bloque(
            titulo: 'Renglones que no entraron',
            nota: 'Corrígelos en el archivo y vuelve a subirlo',
            icono: 'alerta',
            children: [
              for (final x in _problemas)
                Padding(
                  padding: const EdgeInsets.only(bottom: 5),
                  child: Text(x, style: Letra.nota(p)),
                ),
            ],
          ),
          const SizedBox(height: Diales.aire),
        ],

        Tarjeta(
          relleno: EdgeInsets.zero,
          hijo: Column(
            children: [
              for (final (i, s) in _secciones.indexed) ...[
                if (i > 0) const Linea(),
                if (Api.yo.veo(s.$3))
                  Padding(
                    padding: const EdgeInsets.symmetric(
                        horizontal: Diales.aire, vertical: 10),
                    child: LayoutBuilder(
                      builder: (context, caja) {
                        final nota = [
                          if (Api.yo.puedo(s.$3, 'exportar')) 'puedes bajarlo',
                          if (Api.yo.puedo(s.$3, 'crear')) 'puedes subirlo',
                          if (!Api.yo.puedo(s.$3, 'exportar') &&
                              !Api.yo.puedo(s.$3, 'crear'))
                            'tu acceso no te deja mover esto',
                        ].join(' · ');
                        final botones = <Widget>[
                          if (Api.yo.puedo(s.$3, 'exportar'))
                            Boton('Bajar',
                                icono: 'bajar',
                                secundario: true,
                                tono: Tono.callado,
                                cargando: _trabajando == s.$1,
                                alTocar: _trabajando != null
                                    ? null
                                    : () => _exporta(s.$1, s.$2)),
                          if (Api.yo.puedo(s.$3, 'crear'))
                            Boton('Subir',
                                icono: 'subir',
                                secundario: true,
                                cargando: _trabajando == s.$1,
                                alTocar: _trabajando != null
                                    ? null
                                    : () => _importa(s.$1, s.$2)),
                        ];
                        final textos = Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(s.$2, style: Letra.subtitulo(p)),
                            Text(nota, style: Letra.nota(p)),
                          ],
                        );
                        // En el celular los dos botones no caben al lado del
                        // texto: la nota se partía y dejaba una palabra sola.
                        // Ahí los botones bajan, con su ancho de contenido.
                        if (caja.maxWidth < 460) {
                          return Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              textos,
                              const SizedBox(height: 8),
                              Wrap(
                                spacing: 6,
                                runSpacing: 6,
                                children: botones,
                              ),
                            ],
                          );
                        }
                        return Row(
                          children: [
                            Expanded(child: textos),
                            const SizedBox(width: 8),
                            for (final (k, b) in botones.indexed) ...[
                              if (k > 0) const SizedBox(width: 6),
                              b,
                            ],
                          ],
                        );
                      },
                    ),
                  ),
              ],
            ],
          ),
        ),
      ],
    );
  }
}
