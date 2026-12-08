import 'package:flutter/widgets.dart';
import '../config/app_config.dart';
import 'diales.dart';
import 'tema.dart';

/// Splash de carga (Ley de la Casa §1 punto 1): la marca al centro y un
/// elemento que SE VE cargando. Nada de spinner genérico suelto.
class Splash extends StatefulWidget {
  final String? recado;
  const Splash({super.key, this.recado});

  @override
  State<Splash> createState() => _SplashState();
}

class _SplashState extends State<Splash> with TickerProviderStateMixin {
  late final AnimationController _entra = AnimationController(
    vsync: this,
    duration: Diales.lento,
  )..forward();

  late final AnimationController _barra = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 1250),
  )..repeat();

  @override
  void dispose() {
    _entra.dispose();
    _barra.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final p = Casa.de(context).paleta;
    return DecoratedBox(
      decoration: BoxDecoration(gradient: p.fondoHondo),
      child: Center(
        child: AnimatedBuilder(
          animation: _entra,
          builder: (_, __) {
            final t = Diales.curva.transform(_entra.value);
            return Opacity(
              opacity: t,
              child: Transform.translate(
                offset: Offset(0, 10 * (1 - t)),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    // la marca
                    Container(
                      width: 64,
                      height: 64,
                      decoration: BoxDecoration(
                        gradient: p.relleno(p.acento),
                        borderRadius: BorderRadius.circular(20),
                        boxShadow: p.sombra(fuerza: 1.2),
                      ),
                      child: Center(
                        child: Text(
                          AppConfig.logoTexto,
                          style: TextStyle(
                            fontSize: Diales.maximo,
                            fontWeight: FontWeight.w800,
                            letterSpacing: -0.5,
                            color: p.acentoTexto,
                          ),
                        ),
                      ),
                    ),
                    const SizedBox(height: 18),
                    Text(AppConfig.nombre,
                        style: Letra.titulo(p, Diales.tituloEscritorio)),
                    const SizedBox(height: 4),
                    Text(widget.recado ?? AppConfig.nombrePanel,
                        style: Letra.chico(p)),
                    const SizedBox(height: 22),
                    // el elemento que se ve cargando
                    SizedBox(
                      width: 148,
                      height: 3,
                      child: AnimatedBuilder(
                        animation: _barra,
                        builder: (_, __) {
                          final v = _barra.value;
                          return Stack(
                            children: [
                              Container(
                                decoration: BoxDecoration(
                                  color: p.linea,
                                  borderRadius: BorderRadius.circular(2),
                                ),
                              ),
                              Align(
                                alignment: Alignment(-1 + 2 * v, 0),
                                child: FractionallySizedBox(
                                  widthFactor: 0.42,
                                  child: Container(
                                    decoration: BoxDecoration(
                                      gradient: LinearGradient(colors: [
                                        p.acento.withValues(alpha: 0.15),
                                        p.acento,
                                        p.acento.withValues(alpha: 0.15),
                                      ]),
                                      borderRadius: BorderRadius.circular(2),
                                    ),
                                  ),
                                ),
                              ),
                            ],
                          );
                        },
                      ),
                    ),
                  ],
                ),
              ),
            );
          },
        ),
      ),
    );
  }
}
