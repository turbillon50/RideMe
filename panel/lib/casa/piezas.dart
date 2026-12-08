import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart' show TextField, InputDecoration, InputBorder;
import 'package:flutter/widgets.dart';
import 'diales.dart';
import 'iconos.dart';
import 'tema.dart';

/// ╔════════════════════════════════════════════════════════════════════════╗
/// ║  PIEZAS DE LA CASA. Nadie usa ElevatedButton, FilledButton, Chip ni    ║
/// ║  IconButton de fábrica: Ley de la Casa §8.                             ║
/// ╚════════════════════════════════════════════════════════════════════════╝

/// Hundimiento: escala 0.96 en 90 ms, la sombra se recoge a la mitad,
/// regresa con rebote en 220 ms, y háptico.
class Hundible extends StatefulWidget {
  final Widget Function(BuildContext, double hundido) construye;
  final VoidCallback? alTocar;
  final HapticoTipo haptico;
  final String? paraLectores;
  final String? identificador;

  const Hundible({
    super.key,
    required this.construye,
    this.alTocar,
    this.haptico = HapticoTipo.ligero,
    this.paraLectores,
    this.identificador,
  });

  @override
  State<Hundible> createState() => _HundibleState();
}

enum HapticoTipo { seleccion, ligero, medio, ninguno }

class _HundibleState extends State<Hundible> with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(
    vsync: this,
    duration: Diales.hundeIda,
    reverseDuration: Diales.hundeVuelta,
  );

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  void _haptico() {
    switch (widget.haptico) {
      case HapticoTipo.seleccion:
        HapticFeedback.selectionClick();
      case HapticoTipo.ligero:
        HapticFeedback.lightImpact();
      case HapticoTipo.medio:
        HapticFeedback.mediumImpact();
      case HapticoTipo.ninguno:
        break;
    }
  }

  @override
  Widget build(BuildContext context) {
    final apagado = widget.alTocar == null;
    final hijo = AnimatedBuilder(
      animation: _c,
      builder: (ctx, _) {
        // ida lineal rápida, vuelta con la curva de la casa (rebote corto)
        final t = _c.status == AnimationStatus.reverse || _c.status == AnimationStatus.dismissed
            ? Diales.curva.transform(_c.value)
            : _c.value;
        final escala = 1 - (1 - Diales.hundeEscala) * t;
        return Transform.scale(
          scale: apagado ? 1 : escala,
          child: widget.construye(ctx, apagado ? 0 : t),
        );
      },
    );

    if (apagado) {
      return Semantics(
        identifier: widget.identificador,
        label: widget.paraLectores,
        enabled: false,
        child: hijo,
      );
    }

    return Semantics(
      identifier: widget.identificador,
      label: widget.paraLectores,
      button: true,
      child: MouseRegion(
        cursor: SystemMouseCursors.click,
        child: GestureDetector(
          behavior: HitTestBehavior.opaque,
          onTapDown: (_) {
            _c.forward();
            _haptico();
          },
          onTapUp: (_) => _c.reverse(),
          onTapCancel: () => _c.reverse(),
          onTap: widget.alTocar,
          child: hijo,
        ),
      ),
    );
  }
}


/// Envuelve el DIBUJO del botón (no su área táctil de 48). La prueba de
/// tamaños mide este widget: así "alto visual" significa siempre lo mismo.
class DibujoBoton extends StatelessWidget {
  final double alto;
  final Widget hijo;
  const DibujoBoton({super.key, required this.alto, required this.hijo});

  @override
  Widget build(BuildContext context) => SizedBox(height: alto, child: hijo);
}

enum Tono { principal, segundo, callado, peligro }

/// Botón de la casa: alto visual 40 (secundario 36), ancho POR CONTENIDO,
/// nunca a todo lo ancho. Área táctil invisible de 48. Sombra de 2 capas
/// teñida, brillo de borde superior y degradado leve. Nunca plano.
class Boton extends StatelessWidget {
  final String texto;
  final String? icono;
  final VoidCallback? alTocar;
  final Tono tono;
  final bool secundario;
  final bool cargando;

  const Boton(
    this.texto, {
    super.key,
    this.icono,
    this.alTocar,
    this.tono = Tono.principal,
    this.secundario = false,
    this.cargando = false,
  });

  @override
  Widget build(BuildContext context) {
    final p = Casa.de(context).paleta;
    final alto = secundario ? Diales.botonAltoSecundario : Diales.botonAlto;
    final apagado = alTocar == null || cargando;

    late final Color relleno;
    late final Color letra;
    late final Color borde;
    switch (tono) {
      case Tono.principal:
        relleno = p.acento;
        letra = p.acentoTexto;
        borde = p.acento;
      case Tono.segundo:
        relleno = p.acento2;
        letra = const Color(0xFF07131F);
        borde = p.acento2;
      case Tono.callado:
        relleno = p.superficie2;
        letra = p.texto;
        borde = p.linea;
      case Tono.peligro:
        relleno = p.mal;
        letra = const Color(0xFFFFFFFF);
        borde = p.mal;
    }

    return Hundible(
      alTocar: apagado ? null : alTocar,
      haptico: tono == Tono.peligro ? HapticoTipo.medio : HapticoTipo.ligero,
      paraLectores: texto,
      identificador: 'boton-casa',
      construye: (ctx, hundido) {
        // el área táctil de 48 es invisible: no cambia el dibujo
        return SizedBox(
          height: Diales.areaTactil,
          // Row con mainAxisSize.min: el área táctil envuelve al dibujo
          // sin estirarlo, aunque el padre venga con ancho apretado.
          child: Row(
            mainAxisSize: MainAxisSize.min,
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Opacity(
                opacity: apagado ? 0.55 : 1,
                child: DibujoBoton(
                  alto: alto,
                  hijo: Container(
                    height: alto,
                    padding: EdgeInsets.symmetric(horizontal: secundario ? 12 : 14),
                    decoration: BoxDecoration(
                      gradient: p.relleno(relleno),
                      borderRadius: BorderRadius.circular(Diales.radio),
                      border: Border.all(color: borde, width: Diales.linea),
                      // la sombra se recoge a la mitad al hundirse
                      boxShadow: p.sombra(fuerza: 1 - 0.5 * hundido, tinte: relleno),
                    ),
                    // El Row (no posicionado) le da el tamaño al Stack: así el
                    // botón mide lo que mide su contenido y NUNCA se va a todo
                    // lo ancho (Ley de la Casa §8).
                    child: Stack(
                      alignment: Alignment.center,
                      children: [
                        Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            if (cargando)
                              _Girito(color: letra)
                            else if (icono != null)
                              Ico(icono!, color: letra, tam: Diales.icono),
                            if (cargando || icono != null) const SizedBox(width: 7),
                            Text(texto, style: Letra.boton(letra), maxLines: 1,
                                overflow: TextOverflow.ellipsis, softWrap: false),
                          ],
                        ),
                        // brillo de borde superior: línea interna de 1 px
                        Positioned(
                          top: 0,
                          left: 6,
                          right: 6,
                          child: Container(height: Diales.linea, color: p.brilloBorde),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ],
          ),
        );
      },
    );
  }
}

/// Botón de solo icono. Dibujo de 18–20 px dentro de un área táctil de 48.
class BotonIcono extends StatelessWidget {
  final String icono;
  final VoidCallback? alTocar;
  final String paraLectores;
  final Color? color;
  final bool activo;

  const BotonIcono(
    this.icono, {
    super.key,
    this.alTocar,
    required this.paraLectores,
    this.color,
    this.activo = false,
  });

  @override
  Widget build(BuildContext context) {
    final p = Casa.de(context).paleta;
    return Hundible(
      alTocar: alTocar,
      haptico: HapticoTipo.seleccion,
      paraLectores: paraLectores,
      construye: (ctx, hundido) => SizedBox(
        width: Diales.areaTactil,
        height: Diales.areaTactil,
        child: Center(
          child: Container(
            width: 32,
            height: 32,
            decoration: BoxDecoration(
              color: activo ? p.acento.withValues(alpha: 0.14) : null,
              borderRadius: BorderRadius.circular(Diales.radioChip),
            ),
            child: Center(
              child: Ico(icono,
                  color: color ?? (activo ? p.acento : p.texto2),
                  tam: Diales.iconoGrande),
            ),
          ),
        ),
      ),
    );
  }
}

class _Girito extends StatefulWidget {
  final Color color;
  const _Girito({required this.color});
  @override
  State<_Girito> createState() => _GiritoState();
}

class _GiritoState extends State<_Girito> with SingleTickerProviderStateMixin {
  late final AnimationController _c =
      AnimationController(vsync: this, duration: const Duration(milliseconds: 900))..repeat();
  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AnimatedBuilder(
        animation: _c,
        builder: (_, __) => Transform.rotate(
          angle: _c.value * 6.2831853,
          child: Ico('refrescar', color: widget.color, tam: Diales.icono),
        ),
      );
}

/// Línea de 1 px.
class Linea extends StatelessWidget {
  final double? alto;
  final bool vertical;
  const Linea({super.key, this.alto, this.vertical = false});
  @override
  Widget build(BuildContext context) {
    final p = Casa.de(context).paleta;
    return vertical
        ? Container(width: Diales.linea, height: alto, color: p.linea)
        : Container(height: Diales.linea, color: p.linea);
  }
}

/// Tarjeta con profundidad. Radio 18, sombra de 2 capas teñida.
class Tarjeta extends StatelessWidget {
  final Widget hijo;
  final EdgeInsets? relleno;
  final VoidCallback? alTocar;
  final bool plana;

  const Tarjeta({super.key, required this.hijo, this.relleno, this.alTocar, this.plana = false});

  @override
  Widget build(BuildContext context) {
    final p = Casa.de(context).paleta;
    Widget caja(double hundido) => Container(
          padding: relleno ?? const EdgeInsets.all(Diales.aire),
          decoration: BoxDecoration(
            color: p.superficie,
            borderRadius: BorderRadius.circular(Diales.radioTarjeta),
            border: Border.all(color: p.linea, width: Diales.linea),
            boxShadow: plana ? null : p.sombra(fuerza: 0.7 * (1 - 0.5 * hundido)),
          ),
          child: hijo,
        );
    if (alTocar == null) return caja(0);
    return Hundible(alTocar: alTocar, construye: (_, h) => caja(h));
  }
}

/// Título de sección: 20 px en escritorio, 18 en celular. Ocupa el ancho
/// del contenedor (la prueba de tamaños lo mide).
class TituloSeccion extends StatelessWidget {
  final String texto;
  final String? nota;
  final List<Widget> acciones;
  final String? icono;

  const TituloSeccion(
    this.texto, {
    super.key,
    this.nota,
    this.acciones = const [],
    this.icono,
  });

  @override
  Widget build(BuildContext context) {
    final casa = Casa.de(context);
    final p = casa.paleta;
    // La nota va en su propio renglón, al ancho del contenido. Si se queda
    // al lado del botón, en el celular se parte a media palabra.
    final notaW = nota == null
        ? null
        : Padding(
            padding: EdgeInsets.only(
                top: 2, left: icono != null ? Diales.iconoGrande + 9 : 0),
            child: Text(nota!, style: Letra.nota(p).copyWith(height: 1.25)),
          );
    return SizedBox(
      width: double.infinity,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.center,
            children: [
              if (icono != null) ...[
                Ico(icono!, color: p.acento, tam: Diales.iconoGrande),
                const SizedBox(width: 9),
              ],
              // El identificador envuelve SOLO el título: su alto es el del
              // título, no el de la nota ni el área táctil de los botones.
              Expanded(
                child: Semantics(
                  identifier: 'titulo-seccion',
                  header: true,
                  label: texto,
                  child: Text(texto,
                      style: Letra.titulo(p, casa.tituloTam),
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      softWrap: false),
                ),
              ),
              ...acciones,
            ],
          ),
          if (notaW != null) notaW,
        ],
      ),
    );
  }
}

/// Pastilla / chip: 32 px de alto, texto 13.
class Pastilla extends StatelessWidget {
  final String texto;
  final Color? color;
  final String? icono;
  final VoidCallback? alTocar;
  final bool activa;

  const Pastilla(this.texto,
      {super.key, this.color, this.icono, this.alTocar, this.activa = false});

  @override
  Widget build(BuildContext context) {
    final p = Casa.de(context).paleta;
    final c = color ?? p.acento;
    Widget caja(double hundido) => Container(
          height: Diales.chipAlto,
          padding: const EdgeInsets.symmetric(horizontal: 11),
          decoration: BoxDecoration(
            color: activa ? c.withValues(alpha: 0.18) : p.superficie2,
            borderRadius: BorderRadius.circular(Diales.radioChip),
            border: Border.all(
                color: activa ? c.withValues(alpha: 0.55) : p.linea, width: Diales.linea),
            boxShadow: hundido > 0 ? null : null,
          ),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              if (icono != null) ...[
                Ico(icono!, color: activa ? c : p.texto2, tam: Diales.icono),
                const SizedBox(width: 6),
              ],
              Text(texto,
                  style: TextStyle(
                    fontSize: Diales.chipTexto,
                    fontWeight: FontWeight.w600,
                    color: activa ? (p.esOscuro ? c : p.texto) : p.texto2,
                  ),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  softWrap: false),
            ],
          ),
        );
    if (alTocar == null) return caja(0);
    return Hundible(
      alTocar: alTocar,
      haptico: HapticoTipo.seleccion,
      paraLectores: texto,
      // Row con min: el área táctil de 48 envuelve la pastilla sin estirarla.
      construye: (_, h) => SizedBox(
        height: Diales.areaTactil,
        child: Row(
          mainAxisSize: MainAxisSize.min,
          mainAxisAlignment: MainAxisAlignment.center,
          children: [caja(h)],
        ),
      ),
    );
  }
}

/// Señal de estado en palabras del negocio, nunca un código.
class Senal extends StatelessWidget {
  final String texto;
  final String tipo; // bien | cuidado | mal | callado
  const Senal(this.texto, {super.key, this.tipo = 'callado'});

  @override
  Widget build(BuildContext context) {
    final p = Casa.de(context).paleta;
    final c = switch (tipo) {
      'bien' => p.bien,
      'cuidado' => p.cuidado,
      'mal' => p.mal,
      _ => p.texto3,
    };
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 4),
      decoration: BoxDecoration(
        color: c.withValues(alpha: p.esOscuro ? 0.16 : 0.10),
        borderRadius: BorderRadius.circular(8),
        border: Border.all(color: c.withValues(alpha: 0.42), width: Diales.linea),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: 6,
            height: 6,
            decoration: BoxDecoration(color: c, shape: BoxShape.circle),
          ),
          const SizedBox(width: 6),
          Text(texto,
              style: TextStyle(
                  fontSize: Diales.nota,
                  fontWeight: FontWeight.w600,
                  color: p.esOscuro ? c : p.texto),
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              softWrap: false),
        ],
      ),
    );
  }
}

/// Skeleton con brillo suave mientras llega el dato (Ley §1 punto 2).
/// Tiene las MEDIDAS REALES para que nada salte al cargar.
class Silueta extends StatefulWidget {
  final double ancho;
  final double alto;
  final double radio;
  const Silueta({super.key, this.ancho = double.infinity, this.alto = 14, this.radio = 7});

  @override
  State<Silueta> createState() => _SiluetaState();
}

class _SiluetaState extends State<Silueta> with SingleTickerProviderStateMixin {
  late final AnimationController _c =
      AnimationController(vsync: this, duration: const Duration(milliseconds: 1400))..repeat();

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final p = Casa.de(context).paleta;
    return AnimatedBuilder(
      animation: _c,
      builder: (_, __) {
        final x = -1 + 3 * _c.value;
        return Container(
          width: widget.ancho,
          height: widget.alto,
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(widget.radio),
            gradient: LinearGradient(
              begin: Alignment(x - 1, 0),
              end: Alignment(x + 1, 0),
              colors: [
                p.superficie2,
                p.linea.withValues(alpha: p.esOscuro ? 0.55 : 0.75),
                p.superficie2,
              ],
              stops: const [0.0, 0.5, 1.0],
            ),
          ),
        );
      },
    );
  }
}

/// Lista de siluetas con la forma de los renglones que van a llegar.
class SiluetaLista extends StatelessWidget {
  final int cuantos;
  const SiluetaLista({super.key, this.cuantos = 6});
  @override
  Widget build(BuildContext context) {
    return Column(
      children: List.generate(
        cuantos,
        (i) => Padding(
          padding: const EdgeInsets.only(bottom: 10),
          child: Row(
            children: [
              const Silueta(ancho: 40, alto: 40, radio: 10),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Silueta(ancho: 160 + (i % 3) * 50, alto: 13),
                    const SizedBox(height: 7),
                    const Silueta(ancho: 110, alto: 11),
                  ],
                ),
              ),
              const Silueta(ancho: 64, alto: 24, radio: 8),
            ],
          ),
        ),
      ),
    );
  }
}

/// Estado vacío que dice QUÉ HACER (Ley del Panel §4 punto 16).
class Vacio extends StatelessWidget {
  final String icono;
  final String texto;
  final String? queHacer;
  final Widget? boton;
  const Vacio(
      {super.key, required this.icono, required this.texto, this.queHacer, this.boton});

  @override
  Widget build(BuildContext context) {
    final p = Casa.de(context).paleta;
    return Center(
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 380),
        child: Padding(
          padding: const EdgeInsets.symmetric(vertical: 40, horizontal: Diales.aire),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(
                width: 52,
                height: 52,
                decoration: BoxDecoration(
                  color: p.superficie2,
                  borderRadius: BorderRadius.circular(16),
                  border: Border.all(color: p.linea, width: Diales.linea),
                ),
                child: Center(child: Ico(icono, color: p.texto3, tam: Diales.iconoGrande)),
              ),
              const SizedBox(height: 14),
              Text(texto,
                  textAlign: TextAlign.center, style: Letra.subtitulo(p)),
              if (queHacer != null) ...[
                const SizedBox(height: 6),
                Text(queHacer!, textAlign: TextAlign.center, style: Letra.chico(p)),
              ],
              if (boton != null) ...[const SizedBox(height: 14), boton!],
            ],
          ),
        ),
      ),
    );
  }
}

/// Campo de texto de la casa.
class Campo extends StatelessWidget {
  final String etiqueta;
  final TextEditingController control;
  final String? pista;
  final bool esClave;
  final int lineas;
  final TextInputType? tipo;
  final ValueChanged<String>? alCambiar;
  final ValueChanged<String>? alEnviar;
  final bool apagado;

  const Campo({
    super.key,
    required this.etiqueta,
    required this.control,
    this.pista,
    this.esClave = false,
    this.lineas = 1,
    this.tipo,
    this.alCambiar,
    this.alEnviar,
    this.apagado = false,
  });

  @override
  Widget build(BuildContext context) {
    final p = Casa.de(context).paleta;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(etiqueta, style: Letra.nota(p)),
        const SizedBox(height: 5),
        Container(
          decoration: BoxDecoration(
            color: p.esOscuro ? p.fondo2 : p.superficie2,
            borderRadius: BorderRadius.circular(Diales.radio),
            border: Border.all(color: p.linea, width: Diales.linea),
          ),
          padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 2),
          child: EditableTextSimple(
            control: control,
            esClave: esClave,
            lineas: lineas,
            pista: pista,
            tipo: tipo,
            alCambiar: alCambiar,
            alEnviar: alEnviar,
            apagado: apagado,
          ),
        ),
      ],
    );
  }
}

/// Entrada de texto con los colores y tamaños de la casa. Se usa TextField
/// pero SIN su decoración de fábrica: sin relleno, sin bordes propios y con
/// el alto que mandan los diales.
class EditableTextSimple extends StatelessWidget {
  final TextEditingController control;
  final bool esClave;
  final int lineas;
  final String? pista;
  final TextInputType? tipo;
  final ValueChanged<String>? alCambiar;
  final ValueChanged<String>? alEnviar;
  final bool apagado;

  const EditableTextSimple({
    super.key,
    required this.control,
    this.esClave = false,
    this.lineas = 1,
    this.pista,
    this.tipo,
    this.alCambiar,
    this.alEnviar,
    this.apagado = false,
  });

  @override
  Widget build(BuildContext context) {
    final p = Casa.de(context).paleta;
    return TextField(
      controller: control,
      obscureText: esClave,
      readOnly: apagado,
      maxLines: lineas,
      minLines: lineas,
      keyboardType: tipo ?? (lineas > 1 ? TextInputType.multiline : TextInputType.text),
      textInputAction: lineas > 1 ? TextInputAction.newline : TextInputAction.done,
      onChanged: alCambiar,
      onSubmitted: alEnviar,
      style: Letra.cuerpo(p).copyWith(color: p.texto),
      cursorColor: p.acento,
      cursorWidth: 1.5,
      cursorRadius: const Radius.circular(1),
      decoration: InputDecoration(
        isDense: true,
        filled: false,
        border: InputBorder.none,
        enabledBorder: InputBorder.none,
        focusedBorder: InputBorder.none,
        disabledBorder: InputBorder.none,
        contentPadding: const EdgeInsets.symmetric(vertical: 10),
        hintText: pista,
        hintStyle: Letra.chico(p).copyWith(color: p.texto3),
        hintMaxLines: 1,
      ),
    );
  }
}

/// Interruptor de la casa (prender/apagar una sección, un módulo, un aviso).
class Interruptor extends StatelessWidget {
  final bool prendido;
  final ValueChanged<bool>? alCambiar;
  final String paraLectores;
  const Interruptor(
      {super.key, required this.prendido, this.alCambiar, required this.paraLectores});

  @override
  Widget build(BuildContext context) {
    final p = Casa.de(context).paleta;
    return Hundible(
      alTocar: alCambiar == null ? null : () => alCambiar!(!prendido),
      haptico: HapticoTipo.seleccion,
      paraLectores: paraLectores,
      construye: (_, __) => SizedBox(
        width: Diales.areaTactil,
        height: Diales.areaTactil,
        child: Center(
          child: AnimatedContainer(
            duration: Diales.rapido,
            curve: Diales.curva,
            width: 38,
            height: 22,
            padding: const EdgeInsets.all(2.5),
            decoration: BoxDecoration(
              color: prendido ? p.acento : p.superficie2,
              borderRadius: BorderRadius.circular(11),
              border: Border.all(
                  color: prendido ? p.acento : p.lineaFuerte, width: Diales.linea),
            ),
            child: AnimatedAlign(
              duration: Diales.rapido,
              curve: Diales.curva,
              alignment: prendido ? Alignment.centerRight : Alignment.centerLeft,
              child: Container(
                width: 16,
                height: 16,
                decoration: BoxDecoration(
                  color: prendido ? p.acentoTexto : p.texto3,
                  shape: BoxShape.circle,
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// Foto con relación de aspecto fija y recorte. NINGUNA imagen estirada
/// (Ley del Panel §4 punto 17).
class Foto extends StatelessWidget {
  final String? url;
  final double relacion;
  final double radio;
  final String? alt;
  const Foto({super.key, this.url, this.relacion = 4 / 3, this.radio = 12, this.alt});

  @override
  Widget build(BuildContext context) {
    final p = Casa.de(context).paleta;
    return ClipRRect(
      borderRadius: BorderRadius.circular(radio),
      child: AspectRatio(
        aspectRatio: relacion,
        child: (url == null || url!.isEmpty)
            ? Container(
                color: p.superficie2,
                child: Center(child: Ico('foto', color: p.texto3, tam: Diales.iconoGrande)),
              )
            : Image.network(
                url!,
                fit: BoxFit.cover,
                semanticLabel: alt,
                loadingBuilder: (c, w, prog) =>
                    prog == null ? w : const Silueta(alto: double.infinity, radio: 0),
                errorBuilder: (c, e, s) => Container(
                  color: p.superficie2,
                  child: Center(child: Ico('alerta', color: p.texto3, tam: Diales.icono)),
                ),
              ),
      ),
    );
  }
}

/// Aviso en lenguaje humano, con su salida.
class Recado extends StatelessWidget {
  final String texto;
  final String tipo; // bien | cuidado | mal
  final VoidCallback? alCerrar;
  const Recado(this.texto, {super.key, this.tipo = 'cuidado', this.alCerrar});

  @override
  Widget build(BuildContext context) {
    final p = Casa.de(context).paleta;
    final c = switch (tipo) {
      'bien' => p.bien,
      'mal' => p.mal,
      _ => p.cuidado,
    };
    final ico = switch (tipo) {
      'bien' => 'bien',
      'mal' => 'alerta',
      _ => 'alerta',
    };
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      decoration: BoxDecoration(
        color: c.withValues(alpha: p.esOscuro ? 0.13 : 0.08),
        borderRadius: BorderRadius.circular(Diales.radio),
        border: Border.all(color: c.withValues(alpha: 0.45), width: Diales.linea),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Padding(
            padding: const EdgeInsets.only(top: 1),
            child: Ico(ico, color: c, tam: Diales.icono),
          ),
          const SizedBox(width: 9),
          Expanded(
            child: Text(texto,
                style: Letra.chico(p).copyWith(color: p.esOscuro ? p.texto : p.texto)),
          ),
          if (alCerrar != null)
            Padding(
              padding: const EdgeInsets.only(left: 4),
              child: Hundible(
                alTocar: alCerrar,
                haptico: HapticoTipo.seleccion,
                paraLectores: 'Cerrar el aviso',
                construye: (_, __) => SizedBox(
                  width: 28,
                  height: 28,
                  child: Center(child: Ico('cerrar', color: p.texto3, tam: 14)),
                ),
              ),
            ),
        ],
      ),
    );
  }
}
