import 'package:flutter/widgets.dart';

import '../casa/diales.dart';
import '../casa/piezas.dart';
import '../casa/tema.dart';
import '../datos/api.dart';
import '../marco/marco.dart';
import 'piezas_pantalla.dart';

/// NIVEL 1 — Papelera que SÍ restaura lo borrado.
class Papelera extends StatefulWidget {
  const Papelera({super.key});
  @override
  State<Papelera> createState() => _PapeleraState();
}

class _PapeleraState extends State<Papelera> {
  List<Map<String, dynamic>> _filas = [];
  bool _cargando = true;
  bool _verTodo = false;
  String? _error;
  String? _trabajando;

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
      final r = await Api.yo.get('/papelera', {'todo': _verTodo ? '1' : ''});
      if (!mounted) return;
      setState(() {
        _filas = ((r['filas'] ?? []) as List)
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

  Future<void> _restaura(Map<String, dynamic> f) async {
    final ctrl = MarcoCtrl.de(context);
    setState(() => _trabajando = '${f['id']}');
    try {
      await Api.yo.post('/papelera/${f['id']}/restaurar');
      ctrl.avisa('Se recuperó "${f['etiqueta']}".');
      ctrl.recargaContadores();
      await _trae();
    } on ErrorDeCasa catch (e) {
      if (!mounted) return;
      ctrl.avisa(e.mensaje, tipo: 'mal');
    } finally {
      if (mounted) setState(() => _trabajando = null);
    }
  }

  static String _comoSeLlama(String tabla) => switch (tabla) {
        'catalogo' => 'Producto',
        'clientes' => 'Cliente',
        'pedidos' => 'Pedido',
        'citas' => 'Cita',
        'pendientes' => 'Pendiente',
        'promociones' => 'Promoción',
        'recompensas' => 'Premio',
        'sucursales' => 'Sucursal',
        'personas' => 'Acceso de persona',
        'bloques' => 'Bloque de la página',
        'archivos' => 'Archivo',
        'avisos' => 'Aviso',
        'dispositivos' => 'Dispositivo',
        'caja_movimientos' => 'Movimiento de caja',
        'zonas' => 'Zona',
        'rutas' => 'Ruta',
        'ubicaciones' => 'Ubicación',
        'mensajes' => 'Mensaje',
        'contratos' => 'Contrato',
        'comisiones' => 'Comisión',
        _ => tabla,
      };

  @override
  Widget build(BuildContext context) {
    final p = Casa.de(context).paleta;
    final puedeRestaurar = Api.yo.puedo('papelera', 'editar');

    return Cuerpo(
      children: [
        TituloSeccion(
          'Papelera',
          icono: 'papelera',
          nota: 'Lo que borraste, por si lo necesitas de vuelta',
          acciones: [
            Padding(
              padding: const EdgeInsets.only(left: 6),
              child: Boton(_verTodo ? 'Solo lo borrado' : 'Ver también lo recuperado',
                  icono: 'ojo',
                  secundario: true,
                  tono: Tono.callado,
                  alTocar: () {
                    setState(() => _verTodo = !_verTodo);
                    _trae();
                  }),
            ),
          ],
        ),
        const SizedBox(height: Diales.aire),

        if (_error != null)
          Recado(_error!, tipo: 'mal')
        else if (_cargando)
          const SiluetaLista(cuantos: 4)
        else if (_filas.isEmpty)
          const Vacio(
            icono: 'papelera',
            texto: 'La papelera está vacía.',
            queHacer: 'Cuando borres algo, aquí lo puedes recuperar.',
          )
        else
          Tarjeta(
            relleno: EdgeInsets.zero,
            hijo: Column(
              children: [
                for (final (i, f) in _filas.indexed) ...[
                  if (i > 0) const Linea(),
                  Padding(
                    padding: const EdgeInsets.symmetric(
                        horizontal: Diales.aire, vertical: 10),
                    child: Row(
                      children: [
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                '${f['etiqueta']}'.trim().isEmpty
                                    ? 'Sin nombre'
                                    : '${f['etiqueta']}',
                                style: Letra.subtitulo(p),
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                              ),
                              Text(
                                '${_comoSeLlama('${f['tabla']}')} · '
                                'lo borró ${f['borrado_por'] ?? 'alguien'} ${hace(f['cuando'])}',
                                style: Letra.nota(p),
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                              ),
                            ],
                          ),
                        ),
                        const SizedBox(width: 10),
                        if (f['restaurado'] == true)
                          const Senal('Recuperado', tipo: 'bien')
                        else if (puedeRestaurar)
                          Boton('Recuperar',
                              icono: 'refrescar',
                              secundario: true,
                              cargando: _trabajando == '${f['id']}',
                              alTocar: _trabajando != null ? null : () => _restaura(f))
                        else
                          const Senal('Borrado', tipo: 'callado'),
                      ],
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
