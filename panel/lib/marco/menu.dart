import 'package:flutter/widgets.dart';

import '../casa/diales.dart';
import '../casa/iconos.dart';
import '../casa/piezas.dart';
import '../casa/tema.dart';
import '../config/app_config.dart';
import '../datos/api.dart';

/// EL MARCO (de la V Business Suite): menú izquierdo DE TEXTO, con grupos que
/// se pliegan y un contador junto a cada grupo. Se contrae a solo iconos.
/// Lenguaje de dueño: "Pendientes", "Dónde andan", "Página", "Accesos".
class MenuCasa extends StatefulWidget {
  final String moduloActivo;
  final bool contraido;
  final Map<String, int> contadores;
  final void Function(String, {Map<String, String>? conFiltro}) vaA;
  final VoidCallback alContraer;
  final VoidCallback alSalir;

  const MenuCasa({
    super.key,
    required this.moduloActivo,
    required this.contraido,
    required this.contadores,
    required this.vaA,
    required this.alContraer,
    required this.alSalir,
  });

  @override
  State<MenuCasa> createState() => _MenuCasaState();
}

class _MenuCasaState extends State<MenuCasa> {
  late final Set<String> _abiertos = gruposMenu.map((g) => g.id).toSet();

  /// Solo los módulos prendidos Y que el rol de esta persona puede ver.
  List<Modulo> _delGrupo(String grupo) => AppConfig.prendidos
      .where((m) => m.grupo == grupo && Api.yo.veo(m.id))
      .toList();

  int _cuentaGrupo(String grupo) {
    var n = 0;
    for (final m in _delGrupo(grupo)) {
      n += widget.contadores[m.id] ?? 0;
    }
    return n;
  }

  @override
  Widget build(BuildContext context) {
    final p = Casa.de(context).paleta;
    final contraido = widget.contraido;

    return Column(
      children: [
        // ── la marca y el botón de contraer ──
        SizedBox(
          height: Diales.barraAlto,
          child: Padding(
            padding: EdgeInsets.only(left: contraido ? 0 : 12, right: contraido ? 0 : 2),
            child: Row(
              mainAxisAlignment:
                  contraido ? MainAxisAlignment.center : MainAxisAlignment.start,
              children: [
                Container(
                  width: 26,
                  height: 26,
                  decoration: BoxDecoration(
                    gradient: p.relleno(p.acento),
                    borderRadius: BorderRadius.circular(8),
                  ),
                  child: Center(
                    child: Text(AppConfig.logoTexto,
                        style: TextStyle(
                            fontSize: 11,
                            fontWeight: FontWeight.w800,
                            color: p.acentoTexto)),
                  ),
                ),
                if (!contraido) ...[
                  const SizedBox(width: 9),
                  Expanded(
                    child: Column(
                      mainAxisAlignment: MainAxisAlignment.center,
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(AppConfig.nombre,
                            style: TextStyle(
                                fontSize: Diales.textoChico,
                                fontWeight: FontWeight.w700,
                                color: p.texto),
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            softWrap: false),
                        Text(AppConfig.nombrePanel,
                            style: Letra.nota(p),
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            softWrap: false),
                      ],
                    ),
                  ),
                  if (Casa.de(context).esEscritorio)
                    BotonIcono('contraer',
                        paraLectores: 'Dejar solo los iconos',
                        alTocar: widget.alContraer),
                ],
              ],
            ),
          ),
        ),
        const Linea(),

        // ── los grupos ──
        Expanded(
          child: ListView(
            padding: const EdgeInsets.symmetric(vertical: 8, horizontal: 6),
            children: [
              if (contraido)
                BotonIcono('expandir',
                    paraLectores: 'Ver los nombres', alTocar: widget.alContraer),
              for (final g in gruposMenu) ...[
                if (_delGrupo(g.id).isNotEmpty) ...[
                  if (!contraido)
                    _Encabezado(
                      nombre: g.nombre,
                      cuenta: _cuentaGrupo(g.id),
                      abierto: _abiertos.contains(g.id),
                      alTocar: () => setState(() {
                        _abiertos.contains(g.id)
                            ? _abiertos.remove(g.id)
                            : _abiertos.add(g.id);
                      }),
                    ),
                  if (contraido || _abiertos.contains(g.id))
                    for (final m in _delGrupo(g.id))
                      _Renglon(
                        modulo: m,
                        activo: widget.moduloActivo == m.id,
                        cuenta: widget.contadores[m.id] ?? 0,
                        contraido: contraido,
                        alTocar: () => widget.vaA(m.id),
                      ),
                  if (!contraido) const SizedBox(height: 6),
                ],
              ],
            ],
          ),
        ),

        const Linea(),
        // ── salir ──
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 4),
          child: contraido
              ? BotonIcono('salir', paraLectores: 'Cerrar sesión', alTocar: widget.alSalir)
              : Hundible(
                  alTocar: widget.alSalir,
                  paraLectores: 'Cerrar sesión',
                  construye: (_, __) => Container(
                    height: 38,
                    padding: const EdgeInsets.symmetric(horizontal: 10),
                    child: Row(
                      children: [
                        Ico('salir', color: p.texto3, tam: Diales.icono),
                        const SizedBox(width: 9),
                        Text('Cerrar sesión', style: Letra.chico(p)),
                      ],
                    ),
                  ),
                ),
        ),
      ],
    );
  }
}

/// Encabezado de grupo que se pliega, con su contador.
class _Encabezado extends StatelessWidget {
  final String nombre;
  final int cuenta;
  final bool abierto;
  final VoidCallback alTocar;
  const _Encabezado({
    required this.nombre,
    required this.cuenta,
    required this.abierto,
    required this.alTocar,
  });

  @override
  Widget build(BuildContext context) {
    final p = Casa.de(context).paleta;
    return Hundible(
      alTocar: alTocar,
      haptico: HapticoTipo.seleccion,
      paraLectores: '$nombre, ${abierto ? 'plegar' : 'desplegar'}',
      construye: (_, __) => SizedBox(
        height: 30,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 8),
          child: Row(
            children: [
              AnimatedRotation(
                turns: abierto ? 0.25 : 0,
                duration: Diales.rapido,
                curve: Diales.curva,
                child: Ico('derecha', color: p.texto3, tam: 14),
              ),
              const SizedBox(width: 6),
              Expanded(
                child: Text(nombre.toUpperCase(),
                    style: TextStyle(
                      fontSize: 11,
                      fontWeight: FontWeight.w700,
                      letterSpacing: 0.6,
                      color: p.texto3,
                    ),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    softWrap: false),
              ),
              if (cuenta > 0)
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 1),
                  decoration: BoxDecoration(
                    color: p.acento.withValues(alpha: 0.18),
                    borderRadius: BorderRadius.circular(7),
                  ),
                  child: Text('$cuenta',
                      style: TextStyle(
                          fontSize: 11,
                          fontWeight: FontWeight.w700,
                          color: p.esOscuro ? p.acento : p.texto)),
                ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Un renglón del menú: TEXTO (con su icono propio de 18 px).
class _Renglon extends StatelessWidget {
  final Modulo modulo;
  final bool activo;
  final int cuenta;
  final bool contraido;
  final VoidCallback alTocar;

  const _Renglon({
    required this.modulo,
    required this.activo,
    required this.cuenta,
    required this.contraido,
    required this.alTocar,
  });

  @override
  Widget build(BuildContext context) {
    final p = Casa.de(context).paleta;
    final color = activo ? p.acento : p.texto2;

    if (contraido) {
      return Stack(
        alignment: Alignment.center,
        children: [
          BotonIcono(modulo.icono,
              paraLectores: modulo.nombre, alTocar: alTocar, activo: activo),
          if (cuenta > 0)
            Positioned(
              top: 10,
              right: 8,
              child: Container(
                width: 7,
                height: 7,
                decoration: BoxDecoration(color: p.mal, shape: BoxShape.circle),
              ),
            ),
        ],
      );
    }

    return Hundible(
      alTocar: alTocar,
      haptico: HapticoTipo.seleccion,
      paraLectores: modulo.nombre,
      construye: (_, __) => AnimatedContainer(
        duration: Diales.rapido,
        curve: Diales.curva,
        height: 34,
        margin: const EdgeInsets.only(bottom: 1),
        padding: const EdgeInsets.symmetric(horizontal: 9),
        decoration: BoxDecoration(
          color: activo ? p.acento.withValues(alpha: 0.13) : null,
          borderRadius: BorderRadius.circular(Diales.radio),
          border: Border.all(
            color: activo ? p.acento.withValues(alpha: 0.32) : const Color(0x00000000),
            width: Diales.linea,
          ),
        ),
        child: Row(
          children: [
            Ico(modulo.icono, color: color, tam: Diales.icono),
            const SizedBox(width: 9),
            Expanded(
              child: Text(modulo.nombre,
                  style: TextStyle(
                    fontSize: Diales.textoChico,
                    fontWeight: activo ? FontWeight.w600 : FontWeight.w500,
                    color: activo ? p.texto : p.texto2,
                  ),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  softWrap: false),
            ),
            if (cuenta > 0)
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 1),
                constraints: const BoxConstraints(minWidth: 18),
                decoration: BoxDecoration(
                  color: p.mal.withValues(alpha: p.esOscuro ? 0.22 : 0.12),
                  borderRadius: BorderRadius.circular(7),
                  border: Border.all(
                      color: p.mal.withValues(alpha: 0.45), width: Diales.linea),
                ),
                child: Text('$cuenta',
                    textAlign: TextAlign.center,
                    style: TextStyle(
                        fontSize: 11,
                        fontWeight: FontWeight.w700,
                        color: p.esOscuro ? p.mal : p.texto)),
              ),
          ],
        ),
      ),
    );
  }
}
