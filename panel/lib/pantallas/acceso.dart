import 'package:flutter/widgets.dart';

import '../casa/diales.dart';
import '../casa/iconos.dart';
import '../casa/piezas.dart';
import '../casa/tema.dart';
import '../config/app_config.dart';
import '../datos/api.dart';

/// NIVEL 1 — Se entra con la clave propia de la app. Sin Clerk.
/// La primera clave la escoge Luis (llega por PANEL_CLAVE_INICIAL);
/// el dueño la cambia desde el panel cuando quiera.
class Acceso extends StatefulWidget {
  final VoidCallback alEntrar;
  const Acceso({super.key, required this.alEntrar});

  @override
  State<Acceso> createState() => _AccesoState();
}

class _AccesoState extends State<Acceso> {
  final _clave = TextEditingController();
  final _correo = TextEditingController();
  bool _soyColaborador = false;
  bool _cargando = false;
  String? _recado;

  @override
  void dispose() {
    _clave.dispose();
    _correo.dispose();
    super.dispose();
  }

  Future<void> _entrar() async {
    if (_clave.text.isEmpty) {
      setState(() => _recado = 'Falta la clave.');
      return;
    }
    setState(() {
      _cargando = true;
      _recado = null;
    });
    try {
      await Api.yo.entra(_clave.text,
          correo: _soyColaborador ? _correo.text.trim() : null);
      if (!mounted) return;
      widget.alEntrar();
    } on ErrorDeCasa catch (e) {
      if (!mounted) return;
      setState(() {
        _cargando = false;
        _recado = e.mensaje;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final casa = Casa.de(context);
    final p = casa.paleta;

    return DecoratedBox(
      decoration: BoxDecoration(gradient: p.fondoHondo),
      child: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(Diales.aire),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 380),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  // la marca
                  Center(
                    child: Container(
                      width: 56,
                      height: 56,
                      decoration: BoxDecoration(
                        gradient: p.relleno(p.acento),
                        borderRadius: BorderRadius.circular(18),
                        boxShadow: p.sombra(),
                      ),
                      child: Center(
                        child: Text(AppConfig.logoTexto,
                            style: TextStyle(
                              fontSize: 20,
                              fontWeight: FontWeight.w800,
                              color: p.acentoTexto,
                            )),
                      ),
                    ),
                  ),
                  const SizedBox(height: 16),
                  Center(
                    child: Text(AppConfig.nombre,
                        style: Letra.titulo(p, casa.tituloTam),
                        textAlign: TextAlign.center),
                  ),
                  const SizedBox(height: 3),
                  Center(
                    child: Text(AppConfig.nombrePanel,
                        style: Letra.chico(p), textAlign: TextAlign.center),
                  ),
                  const SizedBox(height: Diales.aireGrande),

                  Tarjeta(
                    relleno: const EdgeInsets.all(18),
                    hijo: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        if (_soyColaborador) ...[
                          Campo(
                            etiqueta: 'Tu correo',
                            control: _correo,
                            pista: 'tu@correo.com',
                            tipo: TextInputType.emailAddress,
                          ),
                          const SizedBox(height: 12),
                        ],
                        Campo(
                          etiqueta: 'Tu clave',
                          control: _clave,
                          pista: '••••••••',
                          esClave: true,
                          alEnviar: (_) => _entrar(),
                        ),
                        if (_recado != null) ...[
                          const SizedBox(height: 12),
                          Recado(_recado!, tipo: 'mal'),
                        ],
                        const SizedBox(height: 16),
                        // botón por contenido, no a todo lo ancho
                        Align(
                          alignment: Alignment.centerLeft,
                          child: Boton(
                            _cargando ? 'Entrando' : 'Entrar',
                            icono: 'candado',
                            cargando: _cargando,
                            alTocar: _cargando ? null : _entrar,
                          ),
                        ),
                      ],
                    ),
                  ),

                  const SizedBox(height: 14),
                  Center(
                    child: Hundible(
                      haptico: HapticoTipo.seleccion,
                      paraLectores: _soyColaborador
                          ? 'Entrar como dueño'
                          : 'Entrar como colaborador',
                      alTocar: () => setState(() {
                        _soyColaborador = !_soyColaborador;
                        _recado = null;
                      }),
                      construye: (_, __) => Padding(
                        padding: const EdgeInsets.symmetric(vertical: 12, horizontal: 8),
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Ico(_soyColaborador ? 'perfil' : 'clientes',
                                color: p.acento, tam: Diales.icono),
                            const SizedBox(width: 7),
                            Text(
                              _soyColaborador
                                  ? 'Soy el dueño del negocio'
                                  : 'Soy colaborador, entro con mi correo',
                              style: Letra.chico(p).copyWith(
                                color: p.acento,
                                fontWeight: FontWeight.w600,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),

                  const SizedBox(height: 8),
                  Center(
                    child: Text(
                      'Si no tienes clave, pídesela a quien te entregó la liga.',
                      style: Letra.nota(p),
                      textAlign: TextAlign.center,
                    ),
                  ),

                  if (AppConfig.esEjemplo) ...[
                    const SizedBox(height: Diales.aireGrande),
                    const Center(child: Senal('Negocio de ejemplo · datos de prueba')),
                  ],
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
