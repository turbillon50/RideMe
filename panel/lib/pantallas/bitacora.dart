import 'package:flutter/widgets.dart';

import '../casa/diales.dart';
import '../casa/iconos.dart';
import '../casa/piezas.dart';
import '../casa/tema.dart';
import '../config/app_config.dart';
import '../datos/api.dart';
import 'piezas_pantalla.dart';

/// NIVEL 1 — Bitácora con filtro: quién hizo qué y cuándo.
/// Lenguaje de dueño: se dice "Bitácora", nunca "audit log".
class Bitacora extends StatefulWidget {
  const Bitacora({super.key});
  @override
  State<Bitacora> createState() => _BitacoraState();
}

class _BitacoraState extends State<Bitacora> {
  final _quien = TextEditingController();
  List<Map<String, dynamic>> _filas = [];
  List<String> _modulos = [];
  bool _cargando = true;
  String? _error;
  String? _modulo;
  String? _soloCriticas;

  static const _criticas = ['borro', 'cambio-precio', 'dio-acceso', 'revoco',
    'suspendio', 'cambio-clave', 'regenero-token', 'publico-marca', 'restauro',
    'cerro-todo', 'exporto', 'mando'];

  @override
  void initState() {
    super.initState();
    _trae();
  }

  @override
  void dispose() {
    _quien.dispose();
    super.dispose();
  }

  Future<void> _trae() async {
    setState(() {
      _cargando = true;
      _error = null;
    });
    try {
      final r = await Api.yo.get('/bitacora', {
        'modulo': _modulo,
        'quien': _quien.text.trim(),
        'limite': 300,
      });
      if (!mounted) return;
      setState(() {
        _filas = ((r['filas'] ?? []) as List)
            .map((e) => (e as Map).cast<String, dynamic>())
            .toList();
        _modulos = ((r['modulos'] ?? []) as List).map((e) => '$e').toList();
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

  List<Map<String, dynamic>> get _visibles => _soloCriticas == null
      ? _filas
      : _filas.where((f) => _criticas.contains('${f['accion']}')).toList();

  /// Cada acción, dicha como la diría el dueño.
  static String _enPalabras(Map<String, dynamic> f) {
    final quien = '${f['quien'] ?? 'Alguien'}';
    final objeto = '${(f['detalle'] as Map?)?['etiqueta'] ?? ''}';
    final conNombre = objeto.trim().isEmpty ? '' : ' "$objeto"';
    final seccion = AppConfig.nombreDe('${f['modulo']}').toLowerCase();
    final d = (f['detalle'] as Map?) ?? {};

    return switch ('${f['accion']}') {
      'entro' => '$quien entró al panel',
      'salio' => '$quien cerró su sesión',
      'cerro-todo' => '$quien cerró su sesión en todos sus dispositivos',
      'cambio-clave' => '$quien cambió su clave',
      'intento-fallido' => 'Alguien falló la clave de $quien',
      'agrego' => '$quien agregó$conNombre en $seccion',
      'cambio' => '$quien cambió$conNombre en $seccion',
      'cambio-precio' =>
        '$quien cambió el precio de$conNombre: de ${pesos(d['precio_antes'])} a ${pesos(d['precio_ahora'])}',
      'borro' => '$quien borró$conNombre de $seccion',
      'restauro' => '$quien recuperó$conNombre de la papelera',
      'dio-acceso' => '$quien le dio acceso a ${d['nombre'] ?? 'alguien'}',
      'revoco' => '$quien le quitó el acceso a ${d['nombre'] ?? 'alguien'}',
      'suspendio' => '$quien suspendió el acceso de ${d['nombre'] ?? 'alguien'}',
      'cambio-acceso' => '$quien cambió el acceso de ${d['nombre'] ?? 'alguien'}',
      'creo-rol' => '$quien creó el rol "${d['nombre'] ?? ''}"',
      'cambio-rol' => '$quien cambió el rol "${d['nombre'] ?? ''}"',
      'borro-rol' => '$quien borró el rol "${d['nombre'] ?? ''}"',
      'subio' => '$quien subió el archivo "${d['nombre'] ?? ''}"',
      'descargo' => '$quien descargó "${d['nombre'] ?? ''}"',
      'exporto' => '$quien exportó ${d['renglones'] ?? ''} renglones de $seccion',
      'importo' => '$quien importó ${d['metidos'] ?? ''} renglones a $seccion',
      'publico-marca' => '$quien publicó cambios de la marca en la app',
      'cambio-bloque' => '$quien cambió un bloque de la página',
      'agrego-bloque' => '$quien agregó un bloque a la página',
      'borro-bloque' => '$quien borró un bloque de la página',
      'oculto-pantalla' => '$quien escondió una pantalla de la app',
      'cambio-pantalla' => '$quien cambió una pantalla de la app',
      'reordeno' => '$quien cambió el orden de la página',
      'regenero-token' => '$quien generó una llave nueva para sus IAs',
      'apago-token' => '$quien apagó una llave de sus IAs',
      'conecto' => '$quien conectó ${d['nombre'] ?? 'una cuenta'}',
      'desconecto' => '$quien desconectó ${d['nombre'] ?? 'una cuenta'}',
      'mando' =>
        '$quien mandó el aviso "${d['titulo'] ?? ''}": llegó a ${d['entregados'] ?? 0}',
      'programo' => '$quien programó el aviso "${d['titulo'] ?? ''}"',
      'guardo' => '$quien guardó el aviso "${d['titulo'] ?? ''}"',
      'guardo-plantilla' => '$quien guardó la plantilla "${d['nombre'] ?? ''}"',
      'registro' => '$quien registró el dispositivo "${d['nombre'] ?? ''}"',
      'probo' => '$quien probó "${d['nombre'] ?? ''}": ${d['resultado'] ?? ''}',
      _ => '$quien · ${f['accion']} · $seccion',
    };
  }

  static bool _esCritica(String accion) => _criticas.contains(accion);

  @override
  Widget build(BuildContext context) {
    final p = Casa.de(context).paleta;

    return Cuerpo(
      children: [
        TituloSeccion(
          'Bitácora',
          icono: 'bitacora',
          nota: 'Quién hizo qué y cuándo',
          acciones: [
            BotonIcono('refrescar', paraLectores: 'Volver a cargar', alTocar: _trae),
          ],
        ),
        const SizedBox(height: Diales.aire),

        // filtros
        Row(
          children: [
            Expanded(
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 300),
                child: Container(
                  decoration: BoxDecoration(
                    color: p.superficie2,
                    borderRadius: BorderRadius.circular(Diales.radio),
                    border: Border.all(color: p.linea, width: Diales.linea),
                  ),
                  padding: const EdgeInsets.symmetric(horizontal: 10),
                  child: Row(
                    children: [
                      Ico('buscar', color: p.texto3, tam: Diales.icono),
                      const SizedBox(width: 8),
                      Expanded(
                        child: EditableTextSimple(
                          control: _quien,
                          pista: 'Filtrar por quién',
                          alEnviar: (_) => _trae(),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
            const SizedBox(width: 6),
            Boton('Filtrar', icono: 'filtro', secundario: true, alTocar: _trae),
          ],
        ),
        const SizedBox(height: Diales.aireChico),
        Wrap(
          spacing: 6,
          runSpacing: 2,
          children: [
            Pastilla('Todo',
                activa: _modulo == null && _soloCriticas == null,
                alTocar: () {
                  setState(() {
                    _modulo = null;
                    _soloCriticas = null;
                  });
                  _trae();
                }),
            Pastilla('Lo delicado',
                activa: _soloCriticas != null,
                alTocar: () => setState(
                    () => _soloCriticas = _soloCriticas == null ? 'si' : null)),
            for (final m in _modulos)
              Pastilla(AppConfig.nombreDe(m),
                  activa: _modulo == m,
                  alTocar: () {
                    setState(() => _modulo = _modulo == m ? null : m);
                    _trae();
                  }),
          ],
        ),
        const SizedBox(height: Diales.aire),

        if (_error != null)
          Recado(_error!, tipo: 'mal')
        else if (_cargando)
          const SiluetaLista(cuantos: 8)
        else if (_visibles.isEmpty)
          const Vacio(
            icono: 'bitacora',
            texto: 'No hay movimientos con ese filtro.',
            queHacer: 'Quita el filtro para ver todo.',
          )
        else
          Tarjeta(
            relleno: EdgeInsets.zero,
            hijo: Column(
              children: [
                for (final (i, f) in _visibles.indexed) ...[
                  if (i > 0) const Linea(),
                  Padding(
                    padding: const EdgeInsets.symmetric(
                        horizontal: Diales.aire, vertical: 10),
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Padding(
                          padding: const EdgeInsets.only(top: 2),
                          child: Container(
                            width: 7,
                            height: 7,
                            decoration: BoxDecoration(
                              color: _esCritica('${f['accion']}') ? p.cuidado : p.texto3,
                              shape: BoxShape.circle,
                            ),
                          ),
                        ),
                        const SizedBox(width: 11),
                        Expanded(
                          child: Text(_enPalabras(f),
                              style: Letra.chico(p).copyWith(color: p.texto)),
                        ),
                        const SizedBox(width: 10),
                        Text(cuando(f['cuando']),
                            style: Letra.nota(p), maxLines: 1, softWrap: false),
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
