import 'package:flutter/widgets.dart';

import '../casa/diales.dart';
import '../casa/iconos.dart';
import '../casa/piezas.dart';
import '../casa/tema.dart';
import '../config/app_config.dart';
import '../datos/api.dart';
import '../marco/marco.dart';
import 'piezas_pantalla.dart';

/// NIVEL 5 — Inicio: QUÉ HAY QUE HACER HOY, en renglones accionables.
/// Ley del Panel §1 punto 4 y §5 punto 21: PROHIBIDAS las tarjetas KPI
/// genéricas de colores. Cada renglón lleva a resolverlo.
class Inicio extends StatefulWidget {
  const Inicio({super.key});
  @override
  State<Inicio> createState() => _InicioState();
}

class _InicioState extends State<Inicio> {
  List<Map<String, dynamic>> _hoy = [];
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
      final r = await Api.yo.get('/inicio');
      if (!mounted) return;
      setState(() {
        _hoy = ((r['hoy'] ?? []) as List)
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

  @override
  Widget build(BuildContext context) {
    final casa = Casa.de(context);
    final p = casa.paleta;
    final ctrl = MarcoCtrl.de(context);
    final nombre = (Api.yo.quienSoy?['nombre'] ?? '').toString();
    final hora = DateTime.now().hour;
    final saludo = hora < 12
        ? 'Buenos días'
        : hora < 19
            ? 'Buenas tardes'
            : 'Buenas noches';

    return Cuerpo(
      children: [
        TituloSeccion(
          '$saludo${nombre.isEmpty ? '' : ', ${nombre.split(' ').first}'}',
          icono: 'inicio',
          nota: _cargando
              ? null
              : _hoy.isEmpty
                  ? 'Hoy no tienes nada urgente'
                  : 'Esto es lo que te falta hoy',
          acciones: [
            BotonIcono('refrescar', paraLectores: 'Volver a cargar', alTocar: _trae),
          ],
        ),
        const SizedBox(height: Diales.aire),

        if (AppConfig.esEjemplo)
          const Padding(
            padding: EdgeInsets.only(bottom: Diales.aire),
            child: Recado(
              'Este es el Negocio de ejemplo: todos los datos que ves son de prueba.',
              tipo: 'cuidado',
            ),
          ),

        if (_error != null)
          Recado(_error!, tipo: 'mal')
        else if (_cargando)
          const SiluetaLista(cuantos: 5)
        else if (_hoy.isEmpty)
          const Vacio(
            icono: 'bien',
            texto: 'Todo al día.',
            queHacer: 'No hay pedidos sin atender, citas pendientes ni mensajes sin contestar.',
          )
        else
          Tarjeta(
            relleno: EdgeInsets.zero,
            hijo: Column(
              children: [
                for (final (i, r) in _hoy.indexed) ...[
                  if (i > 0) const Linea(),
                  _RenglonHoy(
                    renglon: r,
                    alTocar: () {
                      final modulo = (r['modulo'] ?? 'inicio').toString();
                      final clave = (r['clave'] ?? '').toString();
                      ctrl.vaA(modulo,
                          conFiltro: switch (clave) {
                            'pedidos-nuevos' => {'estado': 'Nuevos'},
                            'pedidos-listos' => {'estado': 'Listos'},
                            _ => null,
                          });
                    },
                  ),
                ],
              ],
            ),
          ),

        const SizedBox(height: Diales.aireGrande),

        // Atajos a lo que más se usa. Son botones, no tarjetas de números.
        Text('Lo que más haces', style: Letra.subtitulo(p)),
        const SizedBox(height: Diales.aireChico),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            for (final m in ['pedidos', 'citas', 'catalogo', 'clientes', 'avisos', 'pagina'])
              if (Api.yo.veo(m))
                Boton(AppConfig.nombreDe(m),
                    icono: AppConfig.iconoDe(m),
                    secundario: true,
                    tono: Tono.callado,
                    alTocar: () => ctrl.vaA(m)),
          ],
        ),
      ],
    );
  }
}

class _RenglonHoy extends StatelessWidget {
  final Map<String, dynamic> renglon;
  final VoidCallback alTocar;
  const _RenglonHoy({required this.renglon, required this.alTocar});

  @override
  Widget build(BuildContext context) {
    final casa = Casa.de(context);
    final p = casa.paleta;
    final urgencia = (renglon['urgencia'] as num?)?.toInt() ?? 2;
    final color = switch (urgencia) {
      1 => p.mal,
      2 => p.cuidado,
      _ => p.texto3,
    };
    final cuantos = (renglon['cuantos'] as num?)?.toInt() ?? 0;

    return Hundible(
      alTocar: alTocar,
      haptico: HapticoTipo.seleccion,
      paraLectores: '${renglon['texto']}. ${renglon['accion']}',
      construye: (_, __) => Padding(
        padding: const EdgeInsets.symmetric(horizontal: Diales.aire, vertical: 13),
        child: Row(
          children: [
            // la cuenta, en su tamaño, sin tarjeta de color
            SizedBox(
              width: 38,
              child: Text('$cuantos',
                  style: Letra.cifra(p).copyWith(color: color),
                  maxLines: 1,
                  softWrap: false),
            ),
            const SizedBox(width: 6),
            Expanded(
              child: Text((renglon['texto'] ?? '').toString(),
                  style: Letra.cuerpo(p).copyWith(color: p.texto),
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis),
            ),
            const SizedBox(width: 10),
            if (casa.ancho >= 520)
              Text((renglon['accion'] ?? '').toString(),
                  style: Letra.chico(p).copyWith(
                      color: p.acento, fontWeight: FontWeight.w600),
                  maxLines: 1,
                  softWrap: false),
            const SizedBox(width: 6),
            Ico('derecha', color: p.acento, tam: Diales.icono),
          ],
        ),
      ),
    );
  }
}
