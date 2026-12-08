import 'dart:async';
import 'dart:convert';

import 'package:flutter/widgets.dart';
import 'package:http/http.dart' as http;
import 'package:web/web.dart' as web;

import '../casa/diales.dart';
import '../casa/iconos.dart';
import '../casa/piezas.dart';
import '../casa/tema.dart';
import '../datos/api.dart';
import '../marco/marco.dart';
import 'piezas_pantalla.dart';
import 'subir.dart';

/// Cómo se captura y se muestra un campo. Es lo único que cambia entre
/// secciones: por eso una sola pantalla sirve para catálogo, clientes,
/// pedidos, citas, caja, promociones, sucursales y lo que venga.
@immutable
class CampoDef {
  final String clave;
  final String etiqueta;
  final String tipo; // texto | largo | numero | dinero | entero | bool | fecha | cuando | foto | opciones
  final List<String> opciones;
  final bool obligatorio;
  final String? pista;
  final String? ayuda;

  const CampoDef(
    this.clave,
    this.etiqueta, {
    this.tipo = 'texto',
    this.opciones = const [],
    this.obligatorio = false,
    this.pista,
    this.ayuda,
  });
}

/// Una sección de datos con lista, búsqueda, alta, edición, borrado con
/// confirmación, subida de fotos y estado vacío que dice qué hacer
/// (Ley del Panel §4 punto 16).
class ListaDatos extends StatefulWidget {
  final String modulo;
  final String tabla;
  final String titulo;
  final String? nota;
  final String icono;
  final List<CampoDef> campos;

  /// El renglón, en palabras del negocio.
  final String Function(Map<String, dynamic>) tituloFila;
  final String? Function(Map<String, dynamic>)? notaFila;
  final Widget? Function(BuildContext, Map<String, dynamic>)? senalFila;
  final String? Function(Map<String, dynamic>)? fotoFila;
  final String? Function(Map<String, dynamic>)? cifraFila;

  final String vacioTexto;
  final String vacioQueHacer;
  final String nombreSingular;

  /// Filtros de pastilla: etiqueta -> prueba sobre la fila.
  final Map<String, bool Function(Map<String, dynamic>)> filtros;

  /// Lo que se mete por defecto al agregar.
  final Map<String, dynamic> porDefecto;

  /// Acciones extra en el detalle del renglón.
  final List<Widget> Function(BuildContext, Map<String, dynamic>, VoidCallback)? accionesFila;

  const ListaDatos({
    super.key,
    required this.modulo,
    required this.tabla,
    required this.titulo,
    required this.icono,
    required this.campos,
    required this.tituloFila,
    required this.vacioTexto,
    required this.vacioQueHacer,
    required this.nombreSingular,
    this.nota,
    this.notaFila,
    this.senalFila,
    this.fotoFila,
    this.cifraFila,
    this.filtros = const {},
    this.porDefecto = const {},
    this.accionesFila,
  });

  @override
  State<ListaDatos> createState() => _ListaDatosState();
}

class _ListaDatosState extends State<ListaDatos> {
  final _buscar = TextEditingController();
  Timer? _espera;
  List<Map<String, dynamic>> _filas = [];
  bool _cargando = true;
  String? _error;
  String? _filtroActivo;
  String? _abierta;

  bool _primera = true;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_primera) {
      _primera = false;
      // si la navegación traía filtro (p. ej. "pedidos nuevos"), se respeta
      _filtroActivo = MarcoCtrl.de(context).filtro['estado'];
      _trae();
    }
  }

  @override
  void dispose() {
    _espera?.cancel();
    _buscar.dispose();
    super.dispose();
  }

  Future<void> _trae() async {
    setState(() {
      _cargando = true;
      _error = null;
    });
    try {
      final filas = await Api.yo.lista(widget.tabla,
          buscar: _buscar.text.trim().isEmpty ? null : _buscar.text.trim());
      if (!mounted) return;
      setState(() {
        _filas = filas;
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

  void _alBuscar(String _) {
    _espera?.cancel();
    _espera = Timer(const Duration(milliseconds: 260), _trae);
  }

  List<Map<String, dynamic>> get _visibles {
    if (_filtroActivo == null) return _filas;
    final prueba = widget.filtros[_filtroActivo!];
    if (prueba == null) return _filas;
    return _filas.where(prueba).toList();
  }

  // ───────────────────────── alta y edición ──────────────────────────────
  void _abreFormulario({Map<String, dynamic>? fila}) {
    final ctrl = MarcoCtrl.de(context);
    ctrl.abreInspector(
      fila == null ? 'Agregar ${widget.nombreSingular}' : widget.tituloFila(fila),
      Formulario(
        campos: widget.campos,
        valores: fila ?? Map<String, dynamic>.from(widget.porDefecto),
        puedeEditar: fila == null
            ? Api.yo.puedo(widget.modulo, 'crear')
            : Api.yo.puedo(widget.modulo, 'editar'),
        puedeBorrar: fila != null && Api.yo.puedo(widget.modulo, 'borrar'),
        puedeSubir: Api.yo.puedo('archivos', 'subir'),
        nombreSingular: widget.nombreSingular,
        extra: fila == null || widget.accionesFila == null
            ? const []
            : widget.accionesFila!(context, fila, () {
                ctrl.cierraInspector();
                _trae();
              }),
        alGuardar: (datos) async {
          if (fila == null) {
            final nueva = await Api.yo.agrega(widget.tabla, datos);
            ctrl.avisa('Se agregó "${widget.tituloFila(nueva)}".');
          } else {
            final cambiada = await Api.yo.cambia(widget.tabla, '${fila['id']}', datos);
            ctrl.avisa('Se guardó "${widget.tituloFila(cambiada)}".');
          }
          ctrl.cierraInspector();
          ctrl.recargaContadores();
          await _trae();
        },
        alBorrar: () async {
          await Api.yo.quita(widget.tabla, '${fila!['id']}');
          ctrl.avisa(
              'Se borró "${widget.tituloFila(fila)}". Está en la Papelera si lo necesitas.',
              tipo: 'cuidado');
          ctrl.cierraInspector();
          ctrl.recargaContadores();
          await _trae();
        },
      ),
    );
    setState(() => _abierta = fila?['id']?.toString());
  }

  void _exporta() {
    final url = Api.yo.urlExportar(widget.tabla);
    // se abre con el token en la cabecera no se puede, así que se baja por fetch
    bajaConSesion(url, '${widget.tabla}.csv',
        alFallar: (m) => MarcoCtrl.de(context).avisa(m, tipo: 'mal'));
  }

  @override
  Widget build(BuildContext context) {
    final casa = Casa.de(context);
    final p = casa.paleta;
    final puedeCrear = Api.yo.puedo(widget.modulo, 'crear');
    final puedeExportar = Api.yo.puedo(widget.modulo, 'exportar');
    final limites = Api.yo.limitesDe(widget.modulo);

    return Cuerpo(
      children: [
        TituloSeccion(
          widget.titulo,
          icono: widget.icono,
          nota: widget.nota ??
              (_cargando ? null : '${_visibles.length} en total'),
          acciones: [
            if (puedeExportar && casa.ancho >= 560)
              Padding(
                padding: const EdgeInsets.only(left: 6),
                child: Boton('Exportar',
                    icono: 'bajar', secundario: true, tono: Tono.callado, alTocar: _exporta),
              ),
            if (puedeCrear)
              Padding(
                padding: const EdgeInsets.only(left: 6),
                child: Boton('Agregar', icono: 'mas', alTocar: () => _abreFormulario()),
              ),
          ],
        ),
        const SizedBox(height: Diales.aire),

        if (limites != null && limites['monto_max'] != null)
          Padding(
            padding: const EdgeInsets.only(bottom: Diales.aireChico),
            child: Recado(
                'Tu acceso llega hasta \$${limites['monto_max']} por registro.',
                tipo: 'cuidado'),
          ),

        // buscar y filtrar
        Row(
          children: [
            Expanded(
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 340),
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
                          control: _buscar,
                          pista: 'Buscar en ${widget.titulo.toLowerCase()}',
                          alCambiar: _alBuscar,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
            const SizedBox(width: 6),
            BotonIcono('refrescar', paraLectores: 'Volver a cargar', alTocar: _trae),
          ],
        ),

        if (widget.filtros.isNotEmpty) ...[
          const SizedBox(height: Diales.aireChico),
          Wrap(
            spacing: 6,
            runSpacing: 2,
            children: [
              Pastilla('Todo',
                  activa: _filtroActivo == null,
                  alTocar: () => setState(() => _filtroActivo = null)),
              for (final f in widget.filtros.keys)
                Pastilla(f,
                    activa: _filtroActivo == f,
                    alTocar: () => setState(() => _filtroActivo = f)),
            ],
          ),
        ],

        const SizedBox(height: Diales.aire),

        if (_error != null)
          Recado(_error!, tipo: 'mal')
        else if (_cargando)
          const SiluetaLista()
        else if (_visibles.isEmpty)
          Vacio(
            icono: widget.icono,
            texto: _buscar.text.isNotEmpty
                ? 'No encontré nada con "${_buscar.text}".'
                : widget.vacioTexto,
            queHacer: _buscar.text.isNotEmpty
                ? 'Prueba con otra palabra.'
                : widget.vacioQueHacer,
            boton: _buscar.text.isEmpty && puedeCrear
                ? Boton('Agregar ${widget.nombreSingular}',
                    icono: 'mas', alTocar: () => _abreFormulario())
                : null,
          )
        else
          Tarjeta(
            relleno: EdgeInsets.zero,
            hijo: Column(
              children: [
                for (final (i, f) in _visibles.indexed) ...[
                  if (i > 0) const Linea(),
                  _Renglon(
                    titulo: widget.tituloFila(f),
                    nota: widget.notaFila?.call(f),
                    foto: widget.fotoFila?.call(f),
                    cifra: widget.cifraFila?.call(f),
                    senal: widget.senalFila?.call(context, f),
                    activa: _abierta == f['id']?.toString(),
                    alTocar: () => _abreFormulario(fila: f),
                  ),
                ],
              ],
            ),
          ),
      ],
    );
  }
}

class _Renglon extends StatelessWidget {
  final String titulo;
  final String? nota;
  final String? foto;
  final String? cifra;
  final Widget? senal;
  final bool activa;
  final VoidCallback alTocar;

  const _Renglon({
    required this.titulo,
    required this.alTocar,
    this.nota,
    this.foto,
    this.cifra,
    this.senal,
    this.activa = false,
  });

  @override
  Widget build(BuildContext context) {
    final casa = Casa.de(context);
    final p = casa.paleta;
    return Hundible(
      alTocar: alTocar,
      haptico: HapticoTipo.seleccion,
      paraLectores: titulo,
      construye: (_, __) => AnimatedContainer(
        duration: Diales.rapido,
        curve: Diales.curva,
        color: activa ? p.acento.withValues(alpha: 0.07) : const Color(0x00000000),
        padding: const EdgeInsets.symmetric(horizontal: Diales.aire, vertical: 11),
        child: Row(
          children: [
            if (foto != null)
              Padding(
                padding: const EdgeInsets.only(right: 12),
                child: SizedBox(
                  width: 44,
                  child: Foto(url: foto, relacion: 1, radio: 10, alt: titulo),
                ),
              ),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text(titulo,
                      style: Letra.subtitulo(p),
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      softWrap: false),
                  if (nota != null && nota!.isNotEmpty)
                    Padding(
                      padding: const EdgeInsets.only(top: 2),
                      child: Text(nota!,
                          style: Letra.nota(p),
                          maxLines: casa.esTableta ? 1 : 2,
                          overflow: TextOverflow.ellipsis),
                    ),
                ],
              ),
            ),
            if (cifra != null) ...[
              const SizedBox(width: 10),
              Text(cifra!,
                  style: Letra.chico(p).copyWith(
                    fontWeight: FontWeight.w700,
                    color: p.texto,
                    fontFeatures: const [FontFeature.tabularFigures()],
                  ),
                  maxLines: 1,
                  softWrap: false),
            ],
            if (senal != null && casa.ancho >= 520) ...[
              const SizedBox(width: 10),
              senal!,
            ],
            const SizedBox(width: 6),
            Ico('derecha', color: p.texto3, tam: 14),
          ],
        ),
      ),
    );
  }
}

/// El formulario del detalle: captura, guarda y borra con confirmación.
class Formulario extends StatefulWidget {
  final List<CampoDef> campos;
  final Map<String, dynamic> valores;
  final bool puedeEditar;
  final bool puedeBorrar;
  final bool puedeSubir;
  final String nombreSingular;
  final List<Widget> extra;
  final Future<void> Function(Map<String, dynamic>) alGuardar;
  final Future<void> Function()? alBorrar;

  const Formulario({
    super.key,
    required this.campos,
    required this.valores,
    required this.puedeEditar,
    required this.puedeBorrar,
    required this.puedeSubir,
    required this.nombreSingular,
    required this.alGuardar,
    this.alBorrar,
    this.extra = const [],
  });

  @override
  State<Formulario> createState() => _FormularioState();
}

class _FormularioState extends State<Formulario> {
  final Map<String, TextEditingController> _ctrl = {};
  late Map<String, dynamic> _val;
  bool _guardando = false;
  bool _confirmaBorrar = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _val = Map<String, dynamic>.from(widget.valores);
    for (final c in widget.campos) {
      if (['texto', 'largo', 'numero', 'dinero', 'entero', 'fecha', 'cuando'].contains(c.tipo)) {
        _ctrl[c.clave] = TextEditingController(text: _texto(_val[c.clave], c.tipo));
      }
    }
  }

  static String _texto(Object? v, String tipo) {
    if (v == null) return '';
    if (tipo == 'cuando' || tipo == 'fecha') {
      final s = v.toString();
      if (s.length >= 16 && s.contains('T')) return s.substring(0, 16).replaceFirst('T', ' ');
      if (s.length >= 10) return s.substring(0, 10);
      return s;
    }
    return v.toString();
  }

  @override
  void dispose() {
    for (final c in _ctrl.values) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _guarda() async {
    final datos = <String, dynamic>{};
    for (final c in widget.campos) {
      if (_ctrl.containsKey(c.clave)) {
        final t = _ctrl[c.clave]!.text.trim();
        if (c.obligatorio && t.isEmpty) {
          setState(() => _error = 'No se guardó porque falta ${c.etiqueta.toLowerCase()}.');
          return;
        }
        if (t.isEmpty) {
          datos[c.clave] = null;
        } else if (c.tipo == 'numero' || c.tipo == 'dinero') {
          final n = double.tryParse(t.replaceAll(',', ''));
          if (n == null) {
            setState(() => _error = '${c.etiqueta} tiene que ser un número.');
            return;
          }
          datos[c.clave] = n;
        } else if (c.tipo == 'entero') {
          final n = int.tryParse(t.replaceAll(',', ''));
          if (n == null) {
            setState(() => _error = '${c.etiqueta} tiene que ser un número entero.');
            return;
          }
          datos[c.clave] = n;
        } else if (c.tipo == 'cuando') {
          final d = DateTime.tryParse(t.replaceFirst(' ', 'T'));
          if (d == null) {
            setState(() => _error = '${c.etiqueta} va como 2026-12-05 14:30.');
            return;
          }
          datos[c.clave] = d.toUtc().toIso8601String();
        } else {
          datos[c.clave] = t;
        }
      } else {
        if (_val.containsKey(c.clave)) datos[c.clave] = _val[c.clave];
      }
    }

    setState(() {
      _guardando = true;
      _error = null;
    });
    try {
      await widget.alGuardar(datos);
    } on ErrorDeCasa catch (e) {
      if (!mounted) return;
      setState(() {
        _guardando = false;
        _error = e.mensaje;
      });
    }
  }

  Future<void> _borra() async {
    setState(() {
      _guardando = true;
      _error = null;
    });
    try {
      await widget.alBorrar!();
    } on ErrorDeCasa catch (e) {
      if (!mounted) return;
      setState(() {
        _guardando = false;
        _error = e.mensaje;
        _confirmaBorrar = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final p = Casa.de(context).paleta;
    final soloLectura = !widget.puedeEditar;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (soloLectura)
          const Padding(
            padding: EdgeInsets.only(bottom: Diales.aire),
            child: Recado('Tu acceso te deja ver esto, pero no cambiarlo.',
                tipo: 'cuidado'),
          ),

        for (final c in widget.campos) ...[
          _campo(c, soloLectura),
          const SizedBox(height: 12),
        ],

        if (_error != null) ...[
          Recado(_error!, tipo: 'mal'),
          const SizedBox(height: 12),
        ],

        if (!soloLectura)
          Align(
            alignment: Alignment.centerLeft,
            child: Boton(_guardando ? 'Guardando' : 'Guardar',
                icono: 'guardar',
                cargando: _guardando,
                alTocar: _guardando ? null : _guarda),
          ),

        if (widget.extra.isNotEmpty) ...[
          const SizedBox(height: Diales.aire),
          const Linea(),
          const SizedBox(height: Diales.aire),
          ...widget.extra,
        ],

        if (widget.puedeBorrar) ...[
          const SizedBox(height: Diales.aireGrande),
          const Linea(),
          const SizedBox(height: Diales.aire),
          if (!_confirmaBorrar)
            Align(
              alignment: Alignment.centerLeft,
              child: Boton('Borrar',
                  icono: 'papelera',
                  secundario: true,
                  tono: Tono.callado,
                  alTocar: () => setState(() => _confirmaBorrar = true)),
            )
          else
            Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('¿Seguro que lo borras?', style: Letra.subtitulo(p)),
                const SizedBox(height: 4),
                Text('Se va a la Papelera y lo puedes recuperar de ahí.',
                    style: Letra.chico(p)),
                const SizedBox(height: 12),
                Row(
                  children: [
                    Boton('Sí, borrar',
                        icono: 'papelera',
                        tono: Tono.peligro,
                        cargando: _guardando,
                        alTocar: _guardando ? null : _borra),
                    const SizedBox(width: 8),
                    Boton('Mejor no',
                        secundario: true,
                        tono: Tono.callado,
                        alTocar: () => setState(() => _confirmaBorrar = false)),
                  ],
                ),
              ],
            ),
        ],
      ],
    );
  }

  Widget _campo(CampoDef c, bool soloLectura) {
    final p = Casa.de(context).paleta;

    if (c.tipo == 'bool') {
      return Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(c.etiqueta, style: Letra.subtitulo(p)),
                if (c.ayuda != null) Text(c.ayuda!, style: Letra.nota(p)),
              ],
            ),
          ),
          Interruptor(
            prendido: _val[c.clave] == true,
            paraLectores: c.etiqueta,
            alCambiar: soloLectura ? null : (v) => setState(() => _val[c.clave] = v),
          ),
        ],
      );
    }

    if (c.tipo == 'opciones') {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(c.etiqueta, style: Letra.nota(p)),
          const SizedBox(height: 6),
          Wrap(
            spacing: 6,
            runSpacing: 2,
            children: [
              for (final o in c.opciones)
                Pastilla(o,
                    activa: '${_val[c.clave]}' == o,
                    alTocar: soloLectura ? null : () => setState(() => _val[c.clave] = o)),
            ],
          ),
        ],
      );
    }

    if (c.tipo == 'foto') {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(c.etiqueta, style: Letra.nota(p)),
          const SizedBox(height: 6),
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              SizedBox(
                width: 108,
                child: Foto(url: _val[c.clave]?.toString(), relacion: 4 / 3, alt: c.etiqueta),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    if (widget.puedeSubir && !soloLectura)
                      BotonSubirFoto(
                        alSubir: (url) => setState(() => _val[c.clave] = url),
                        alFallar: (m) => setState(() => _error = m),
                      )
                    else
                      Text('Tu acceso no te deja subir fotos.', style: Letra.nota(p)),
                    if (_val[c.clave] != null && !soloLectura) ...[
                      const SizedBox(height: 6),
                      Boton('Quitar la foto',
                          secundario: true,
                          tono: Tono.callado,
                          alTocar: () => setState(() => _val[c.clave] = null)),
                    ],
                  ],
                ),
              ),
            ],
          ),
        ],
      );
    }

    return Campo(
      etiqueta: c.obligatorio ? '${c.etiqueta} *' : c.etiqueta,
      control: _ctrl[c.clave]!,
      pista: c.pista,
      lineas: c.tipo == 'largo' ? 3 : 1,
      apagado: soloLectura,
      tipo: (c.tipo == 'numero' || c.tipo == 'dinero' || c.tipo == 'entero')
          ? TextInputType.number
          : null,
    );
  }
}

/// Baja un CSV con la sesión puesta (el navegador no manda la cabecera solo).
Future<void> bajaConSesion(String url, String nombre,
    {required void Function(String) alFallar}) async {
  try {
    final r = await http.get(Uri.parse(url),
        headers: {'authorization': 'Bearer ${Api.yo.token}'});
    if (r.statusCode >= 400) {
      alFallar(r.statusCode == 403
          ? 'Tu acceso no te deja exportar esta sección.'
          : 'No se pudo bajar el archivo.');
      return;
    }
    final liga = 'data:text/csv;charset=utf-8;base64,${base64Encode(r.bodyBytes)}';
    final a = web.HTMLAnchorElement()
      ..href = liga
      ..download = nombre;
    web.document.body!.appendChild(a);
    a.click();
    a.remove();
  } catch (_) {
    alFallar('No se pudo bajar el archivo.');
  }
}
