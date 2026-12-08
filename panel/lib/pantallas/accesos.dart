import 'package:flutter/widgets.dart';

import '../casa/diales.dart';
import '../casa/piezas.dart';
import '../casa/tema.dart';
import '../config/app_config.dart';
import '../datos/api.dart';
import '../marco/marco.dart';
import 'piezas_pantalla.dart';

/// NIVEL 1 — Accesos: el dueño da de alta a sus colaboradores, crea los ROLES
/// POR ATRIBUTOS que su negocio necesite (módulo × acción × alcance × límite),
/// y los suspende o revoca. Lo que un rol no puede, no se le muestra Y el
/// servidor lo niega.
class Accesos extends StatefulWidget {
  const Accesos({super.key});
  @override
  State<Accesos> createState() => _AccesosState();
}

class _AccesosState extends State<Accesos> {
  List<Map<String, dynamic>> _personas = [];
  List<Map<String, dynamic>> _roles = [];
  bool _cargando = true;
  String? _error;
  bool _verRoles = false;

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
      final p = await Api.yo.get('/personas');
      final r = await Api.yo.get('/roles');
      if (!mounted) return;
      setState(() {
        _personas = ((p['personas'] ?? []) as List)
            .map((e) => (e as Map).cast<String, dynamic>())
            .toList();
        _roles = ((r['roles'] ?? []) as List)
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

  // ───────────────────────── personas ──────────────────────────────────────
  void _abrePersona({Map<String, dynamic>? persona}) {
    final ctrl = MarcoCtrl.de(context);
    ctrl.abreInspector(
      persona == null ? 'Dar acceso a alguien' : '${persona['nombre']}',
      _FormPersona(
        persona: persona,
        roles: _roles,
        alListo: (recado, {String tipo = 'bien'}) {
          ctrl.avisa(recado, tipo: tipo);
          ctrl.cierraInspector();
          _trae();
        },
      ),
    );
  }

  void _abreRol({Map<String, dynamic>? rol}) {
    final ctrl = MarcoCtrl.de(context);
    ctrl.abreInspector(
      rol == null ? 'Crear un rol' : '${rol['nombre']}',
      _FormRol(
        rol: rol,
        alListo: (recado, {String tipo = 'bien'}) {
          ctrl.avisa(recado, tipo: tipo);
          ctrl.cierraInspector();
          _trae();
        },
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final p = Casa.de(context).paleta;
    final puedeCrear = Api.yo.puedo('accesos', 'crear');

    return Cuerpo(
      children: [
        TituloSeccion(
          'Accesos',
          icono: 'accesos',
          nota: 'Quién entra a tu panel y qué puede hacer',
          acciones: [
            Padding(
              padding: const EdgeInsets.only(left: 6),
              child: Boton(_verRoles ? 'Ver personas' : 'Ver roles',
                  icono: _verRoles ? 'clientes' : 'candado',
                  secundario: true,
                  tono: Tono.callado,
                  alTocar: () => setState(() => _verRoles = !_verRoles)),
            ),
            if (puedeCrear)
              Padding(
                padding: const EdgeInsets.only(left: 6),
                child: Boton(_verRoles ? 'Crear rol' : 'Dar acceso',
                    icono: 'mas',
                    alTocar: () => _verRoles ? _abreRol() : _abrePersona()),
              ),
          ],
        ),
        const SizedBox(height: Diales.aire),

        if (_error != null)
          Recado(_error!, tipo: 'mal')
        else if (_cargando)
          const SiluetaLista()
        else if (_verRoles)
          ..._listaRoles(p)
        else
          ..._listaPersonas(p),
      ],
    );
  }

  List<Widget> _listaPersonas(Paleta p) {
    if (_personas.isEmpty) {
      return [
        Vacio(
          icono: 'accesos',
          texto: 'Solo estás tú.',
          queHacer: 'Dale acceso a quien te ayude, con el rol que le toque.',
          boton: Api.yo.puedo('accesos', 'crear')
              ? Boton('Dar acceso', icono: 'mas', alTocar: () => _abrePersona())
              : null,
        ),
      ];
    }
    return [
      Tarjeta(
        relleno: EdgeInsets.zero,
        hijo: Column(
          children: [
            for (final (i, x) in _personas.indexed) ...[
              if (i > 0) const Linea(),
              Hundible(
                alTocar: () => _abrePersona(persona: x),
                haptico: HapticoTipo.seleccion,
                paraLectores: '${x['nombre']}',
                construye: (_, __) => Padding(
                  padding: const EdgeInsets.symmetric(
                      horizontal: Diales.aire, vertical: 12),
                  child: Row(
                    children: [
                      Container(
                        width: 34,
                        height: 34,
                        decoration: BoxDecoration(
                          gradient: p.relleno(
                              x['es_dueno'] == true ? p.acento : p.acento2),
                          borderRadius: BorderRadius.circular(11),
                        ),
                        child: Center(
                          child: Text(
                            '${x['nombre']}'.trim().isEmpty
                                ? '?'
                                : '${x['nombre']}'.trim()[0].toUpperCase(),
                            style: TextStyle(
                                fontSize: 14,
                                fontWeight: FontWeight.w700,
                                color: x['es_dueno'] == true
                                    ? p.acentoTexto
                                    : const Color(0xFF07131F)),
                          ),
                        ),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text('${x['nombre']}',
                                style: Letra.subtitulo(p),
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis),
                            Text(
                              [
                                if (x['correo'] != null) '${x['correo']}',
                                if (((x['roles'] as List?) ?? []).isNotEmpty)
                                  (x['roles'] as List).join(', ')
                                else if (x['es_dueno'] != true)
                                  'Sin rol asignado',
                              ].join(' · '),
                              style: Letra.nota(p),
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(width: 8),
                      if (x['es_dueno'] == true)
                        const Senal('Dueño', tipo: 'bien')
                      else
                        Senal(
                          x['estado'] == 'suspendida' ? 'Suspendido' : 'Activo',
                          tipo: x['estado'] == 'suspendida' ? 'mal' : 'bien',
                        ),
                    ],
                  ),
                ),
              ),
            ],
          ],
        ),
      ),
    ];
  }

  List<Widget> _listaRoles(Paleta p) {
    if (_roles.isEmpty) {
      return [
        Vacio(
          icono: 'candado',
          texto: 'No has creado roles.',
          queHacer: 'Un rol dice qué secciones ve una persona y qué puede hacer.',
          boton: Api.yo.puedo('accesos', 'crear')
              ? Boton('Crear rol', icono: 'mas', alTocar: () => _abreRol())
              : null,
        ),
      ];
    }
    return [
      for (final r in _roles) ...[
        Bloque(
          titulo: '${r['nombre']}',
          icono: 'candado',
          nota: '${r['personas'] ?? 0} ${(r['personas'] ?? 0) == 1 ? 'persona' : 'personas'}'
              '${r['descripcion'] != null ? ' · ${r['descripcion']}' : ''}',
          acciones: [
            if (Api.yo.puedo('accesos', 'editar'))
              Boton('Cambiar',
                  icono: 'lapiz',
                  secundario: true,
                  tono: Tono.callado,
                  alTocar: () => _abreRol(rol: r)),
          ],
          children: [
            for (final permiso in ((r['permisos'] as List?) ?? []))
              Padding(
                padding: const EdgeInsets.only(bottom: 7),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    SizedBox(
                      width: 150,
                      child: Text(
                        AppConfig.nombreDe('${(permiso as Map)['modulo']}'),
                        style: Letra.chico(p).copyWith(
                            fontWeight: FontWeight.w600, color: p.texto),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                      ),
                    ),
                    Expanded(
                      child: Text(
                        _describe(permiso),
                        style: Letra.nota(p),
                      ),
                    ),
                  ],
                ),
              ),
          ],
        ),
        const SizedBox(height: Diales.aireChico),
      ],
    ];
  }

  static String _describe(Map permiso) {
    final acciones = ((permiso['acciones'] as List?) ?? []).join(', ');
    final alcance = (permiso['alcance'] as Map?)?['tipo'] ?? 'todo';
    final comoSeDice = switch ('$alcance') {
      'sucursal' => 'solo su sucursal',
      'propio' => 'solo lo suyo',
      _ => 'todo el negocio',
    };
    final limites = (permiso['limites'] as Map?) ?? {};
    final tope = limites['monto_max'] != null
        ? ' · hasta ${pesos(limites['monto_max'])}'
        : '';
    return 'Puede $acciones · ve $comoSeDice$tope';
  }
}

// ───────────────────────── formulario de persona ────────────────────────────
class _FormPersona extends StatefulWidget {
  final Map<String, dynamic>? persona;
  final List<Map<String, dynamic>> roles;
  final void Function(String, {String tipo}) alListo;
  const _FormPersona({this.persona, required this.roles, required this.alListo});

  @override
  State<_FormPersona> createState() => _FormPersonaState();
}

class _FormPersonaState extends State<_FormPersona> {
  late final _nombre = TextEditingController(text: '${widget.persona?['nombre'] ?? ''}');
  late final _correo = TextEditingController(text: '${widget.persona?['correo'] ?? ''}');
  late final _telefono =
      TextEditingController(text: '${widget.persona?['telefono'] ?? ''}');
  late final Set<String> _rolesElegidos = {
    ...(((widget.persona?['rol_ids'] as List?) ?? []).map((e) => '$e')),
  };
  bool _guardando = false;
  String? _error;
  String? _claveTemporal;
  bool _confirmaQuitar = false;

  bool get _esNueva => widget.persona == null;
  bool get _esDueno => widget.persona?['es_dueno'] == true;

  @override
  void dispose() {
    _nombre.dispose();
    _correo.dispose();
    _telefono.dispose();
    super.dispose();
  }

  Future<void> _guarda() async {
    if (_nombre.text.trim().isEmpty) {
      setState(() => _error = 'Falta el nombre de la persona.');
      return;
    }
    if (_esNueva && _correo.text.trim().isEmpty) {
      setState(() => _error = 'Falta el correo con el que va a entrar.');
      return;
    }
    setState(() {
      _guardando = true;
      _error = null;
    });
    try {
      if (_esNueva) {
        final r = await Api.yo.post('/personas', {
          'nombre': _nombre.text.trim(),
          'correo': _correo.text.trim(),
          'telefono': _telefono.text.trim(),
          'rol_ids': _rolesElegidos.toList(),
        });
        if (!mounted) return;
        setState(() {
          _guardando = false;
          _claveTemporal = r['clave_temporal']?.toString();
        });
      } else {
        await Api.yo.patch('/personas/${widget.persona!['id']}', {
          'nombre': _nombre.text.trim(),
          'telefono': _telefono.text.trim(),
          if (!_esDueno) 'rol_ids': _rolesElegidos.toList(),
        });
        widget.alListo('Se guardó el acceso de ${_nombre.text.trim()}.');
      }
    } on ErrorDeCasa catch (e) {
      if (!mounted) return;
      setState(() {
        _guardando = false;
        _error = e.mensaje;
      });
    }
  }

  Future<void> _suspende(bool suspender) async {
    setState(() => _guardando = true);
    try {
      await Api.yo.patch('/personas/${widget.persona!['id']}',
          {'estado': suspender ? 'suspendida' : 'activa'});
      widget.alListo(
          suspender
              ? 'Se suspendió el acceso de ${widget.persona!['nombre']}.'
              : 'Se reactivó el acceso de ${widget.persona!['nombre']}.',
          tipo: suspender ? 'cuidado' : 'bien');
    } on ErrorDeCasa catch (e) {
      if (!mounted) return;
      setState(() {
        _guardando = false;
        _error = e.mensaje;
      });
    }
  }

  Future<void> _quita() async {
    setState(() => _guardando = true);
    try {
      await Api.yo.borra('/personas/${widget.persona!['id']}');
      widget.alListo('Se le quitó el acceso a ${widget.persona!['nombre']}.',
          tipo: 'cuidado');
    } on ErrorDeCasa catch (e) {
      if (!mounted) return;
      setState(() {
        _guardando = false;
        _error = e.mensaje;
        _confirmaQuitar = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final p = Casa.de(context).paleta;

    if (_claveTemporal != null) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Recado('Listo. Pásale esta clave a ${_nombre.text.trim()}.', tipo: 'bien'),
          const SizedBox(height: Diales.aire),
          Text('Su clave para entrar', style: Letra.nota(p)),
          const SizedBox(height: 5),
          Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: p.superficie2,
              borderRadius: BorderRadius.circular(Diales.radio),
              border: Border.all(color: p.linea, width: Diales.linea),
            ),
            child: Text(_claveTemporal!,
                style: Letra.cuerpo(p).copyWith(
                    color: p.texto, fontWeight: FontWeight.w700, letterSpacing: 0.5)),
          ),
          const SizedBox(height: 8),
          Text('Entra con su correo y esta clave. Luego la puede cambiar él mismo. '
              'No se vuelve a mostrar.', style: Letra.nota(p)),
          const SizedBox(height: Diales.aire),
          Align(
            alignment: Alignment.centerLeft,
            child: Boton('Ya la copié',
                icono: 'check',
                alTocar: () => widget.alListo('Se dio acceso a ${_nombre.text.trim()}.')),
          ),
        ],
      );
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Campo(etiqueta: 'Nombre *', control: _nombre),
        const SizedBox(height: 12),
        Campo(
          etiqueta: _esNueva ? 'Correo con el que entra *' : 'Correo',
          control: _correo,
          apagado: !_esNueva,
          tipo: TextInputType.emailAddress,
        ),
        const SizedBox(height: 12),
        Campo(etiqueta: 'Teléfono', control: _telefono),
        const SizedBox(height: Diales.aire),

        if (_esDueno)
          const Recado('Es el dueño del negocio: ve y puede todo. No se le quita el acceso.',
              tipo: 'cuidado')
        else ...[
          Text('Qué roles tiene', style: Letra.nota(p)),
          const SizedBox(height: 4),
          Text('Puede tener varios. Se suman sus permisos.', style: Letra.nota(p)),
          const SizedBox(height: 8),
          if (widget.roles.isEmpty)
            Text('Todavía no hay roles. Créalos primero en "Ver roles".',
                style: Letra.chico(p))
          else
            Wrap(
              spacing: 6,
              runSpacing: 2,
              children: [
                for (final r in widget.roles)
                  Pastilla('${r['nombre']}',
                      activa: _rolesElegidos.contains('${r['id']}'),
                      alTocar: () => setState(() {
                            final id = '${r['id']}';
                            _rolesElegidos.contains(id)
                                ? _rolesElegidos.remove(id)
                                : _rolesElegidos.add(id);
                          })),
              ],
            ),
        ],

        if (_error != null) ...[
          const SizedBox(height: Diales.aire),
          Recado(_error!, tipo: 'mal'),
        ],

        const SizedBox(height: Diales.aire),
        Align(
          alignment: Alignment.centerLeft,
          child: Boton(_guardando ? 'Guardando' : (_esNueva ? 'Dar acceso' : 'Guardar'),
              icono: 'guardar',
              cargando: _guardando,
              alTocar: _guardando ? null : _guarda),
        ),

        if (!_esNueva && !_esDueno && Api.yo.puedo('accesos', 'editar')) ...[
          const SizedBox(height: Diales.aireGrande),
          const Linea(),
          const SizedBox(height: Diales.aire),
          Align(
            alignment: Alignment.centerLeft,
            child: Boton(
              widget.persona!['estado'] == 'suspendida'
                  ? 'Reactivar su acceso'
                  : 'Suspender su acceso',
              icono: 'candado',
              secundario: true,
              tono: Tono.callado,
              alTocar: _guardando
                  ? null
                  : () => _suspende(widget.persona!['estado'] != 'suspendida'),
            ),
          ),
          if (Api.yo.puedo('accesos', 'borrar')) ...[
            const SizedBox(height: Diales.aireChico),
            if (!_confirmaQuitar)
              Align(
                alignment: Alignment.centerLeft,
                child: Boton('Quitarle el acceso',
                    icono: 'papelera',
                    secundario: true,
                    tono: Tono.callado,
                    alTocar: () => setState(() => _confirmaQuitar = true)),
              )
            else
              Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('¿Le quitas el acceso a ${widget.persona!['nombre']}?',
                      style: Letra.subtitulo(p)),
                  const SizedBox(height: 4),
                  Text('Se cierran sus sesiones de inmediato.', style: Letra.chico(p)),
                  const SizedBox(height: 10),
                  Row(
                    children: [
                      Boton('Sí, quitarle',
                          tono: Tono.peligro,
                          cargando: _guardando,
                          alTocar: _guardando ? null : _quita),
                      const SizedBox(width: 8),
                      Boton('Mejor no',
                          secundario: true,
                          tono: Tono.callado,
                          alTocar: () => setState(() => _confirmaQuitar = false)),
                    ],
                  ),
                ],
              ),
          ],
        ],
      ],
    );
  }
}

// ───────────────────────── formulario de rol ────────────────────────────────
class _FormRol extends StatefulWidget {
  final Map<String, dynamic>? rol;
  final void Function(String, {String tipo}) alListo;
  const _FormRol({this.rol, required this.alListo});

  @override
  State<_FormRol> createState() => _FormRolState();
}

class _FormRolState extends State<_FormRol> {
  static const _acciones = [
    'ver', 'crear', 'editar', 'borrar', 'publicar', 'subir', 'descargar', 'exportar'
  ];

  late final _nombre = TextEditingController(text: '${widget.rol?['nombre'] ?? ''}');
  late final _desc =
      TextEditingController(text: '${widget.rol?['descripcion'] ?? ''}');
  late final _tope = TextEditingController(
      text: _topeInicial() == null ? '' : '${_topeInicial()}');

  /// modulo -> acciones elegidas
  final Map<String, Set<String>> _permisos = {};
  String _alcance = 'todo';
  bool _guardando = false;
  String? _error;

  Object? _topeInicial() {
    for (final p in ((widget.rol?['permisos'] as List?) ?? [])) {
      final l = (p as Map)['limites'] as Map?;
      if (l != null && l['monto_max'] != null) return l['monto_max'];
    }
    return null;
  }

  @override
  void initState() {
    super.initState();
    for (final p in ((widget.rol?['permisos'] as List?) ?? [])) {
      final m = (p as Map)['modulo'].toString();
      _permisos[m] = {...((p['acciones'] as List?) ?? []).map((e) => '$e')};
      final a = (p['alcance'] as Map?)?['tipo'];
      if (a != null) _alcance = '$a';
    }
  }

  @override
  void dispose() {
    _nombre.dispose();
    _desc.dispose();
    _tope.dispose();
    super.dispose();
  }

  Future<void> _guarda() async {
    if (_nombre.text.trim().isEmpty) {
      setState(() => _error = 'El rol necesita un nombre.');
      return;
    }
    final tope = _tope.text.trim().isEmpty ? null : double.tryParse(_tope.text.trim());
    if (_tope.text.trim().isNotEmpty && tope == null) {
      setState(() => _error = 'El tope de monto tiene que ser un número.');
      return;
    }
    final lista = <Map<String, dynamic>>[];
    for (final e in _permisos.entries) {
      if (e.value.isEmpty) continue;
      lista.add({
        'modulo': e.key,
        'acciones': e.value.toList(),
        'alcance': {'tipo': _alcance},
        if (tope != null) 'limites': {'monto_max': tope},
      });
    }
    if (lista.isEmpty) {
      setState(() => _error = 'Dale al menos un permiso, aunque sea solo ver algo.');
      return;
    }

    setState(() {
      _guardando = true;
      _error = null;
    });
    try {
      if (widget.rol == null) {
        await Api.yo.post('/roles', {
          'nombre': _nombre.text.trim(),
          'descripcion': _desc.text.trim(),
          'permisos': lista,
        });
        widget.alListo('Se creó el rol "${_nombre.text.trim()}".');
      } else {
        await Api.yo.patch('/roles/${widget.rol!['id']}', {
          'nombre': _nombre.text.trim(),
          'descripcion': _desc.text.trim(),
          'permisos': lista,
        });
        widget.alListo('Se guardó el rol "${_nombre.text.trim()}".');
      }
    } on ErrorDeCasa catch (e) {
      if (!mounted) return;
      setState(() {
        _guardando = false;
        _error = e.mensaje;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final p = Casa.de(context).paleta;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Campo(etiqueta: 'Cómo se llama el rol *', control: _nombre),
        const SizedBox(height: 12),
        Campo(
            etiqueta: 'Para qué sirve',
            control: _desc,
            lineas: 2,
            pista: 'Levanta pedidos y cobra, no toca precios'),
        const SizedBox(height: Diales.aire),

        Text('Qué datos alcanza', style: Letra.nota(p)),
        const SizedBox(height: 6),
        Wrap(
          spacing: 6,
          children: [
            for (final (clave, texto) in const [
              ('todo', 'Todo el negocio'),
              ('sucursal', 'Solo su sucursal'),
              ('propio', 'Solo lo suyo'),
            ])
              Pastilla(texto,
                  activa: _alcance == clave,
                  alTocar: () => setState(() => _alcance = clave)),
          ],
        ),

        const SizedBox(height: Diales.aire),
        Campo(
            etiqueta: 'Tope de monto por registro',
            control: _tope,
            pista: 'Déjalo vacío si no hay tope',
            tipo: TextInputType.number),

        const SizedBox(height: Diales.aireGrande),
        Text('Qué puede hacer en cada sección', style: Letra.nota(p)),
        const SizedBox(height: 8),

        for (final m in AppConfig.prendidos) ...[
          Container(
            margin: const EdgeInsets.only(bottom: 8),
            padding: const EdgeInsets.all(11),
            decoration: BoxDecoration(
              color: p.superficie2,
              borderRadius: BorderRadius.circular(Diales.radio),
              border: Border.all(color: p.linea, width: Diales.linea),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(m.nombre,
                    style: Letra.chico(p)
                        .copyWith(fontWeight: FontWeight.w600, color: p.texto)),
                const SizedBox(height: 6),
                Wrap(
                  spacing: 5,
                  runSpacing: 1,
                  children: [
                    for (final a in _acciones)
                      Pastilla(a,
                          activa: (_permisos[m.id] ?? {}).contains(a),
                          alTocar: () => setState(() {
                                final s = _permisos.putIfAbsent(m.id, () => {});
                                s.contains(a) ? s.remove(a) : s.add(a);
                              })),
                  ],
                ),
              ],
            ),
          ),
        ],

        if (_error != null) ...[
          Recado(_error!, tipo: 'mal'),
          const SizedBox(height: Diales.aire),
        ],

        Align(
          alignment: Alignment.centerLeft,
          child: Boton(_guardando ? 'Guardando' : 'Guardar el rol',
              icono: 'guardar',
              cargando: _guardando,
              alTocar: _guardando ? null : _guarda),
        ),
      ],
    );
  }
}
