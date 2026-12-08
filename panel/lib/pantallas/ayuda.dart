import 'package:flutter/widgets.dart';

import '../casa/diales.dart';
import '../casa/iconos.dart';
import '../casa/piezas.dart';
import '../casa/tema.dart';
import '../config/app_config.dart';
import '../datos/api.dart';
import '../marco/marco.dart';
import 'piezas_pantalla.dart';

/// NIVEL 7 — Ayuda escrita PARA EL DUEÑO. Cero jerga: ni "endpoint", ni
/// "token", ni "CRUD", ni códigos de error.
class Ayuda extends StatefulWidget {
  const Ayuda({super.key});
  @override
  State<Ayuda> createState() => _AyudaState();
}

class _AyudaState extends State<Ayuda> {
  String? _abierta;

  static const _temas = <({String titulo, String modulo, String icono, List<String> pasos})>[
    (
      titulo: 'Cambiar un precio',
      modulo: 'catalogo',
      icono: 'catalogo',
      pasos: [
        'Entra a "Catálogo y precios" en el menú de la izquierda.',
        'Toca el producto que quieres cambiar.',
        'Escribe el precio nuevo en el campo "Precio".',
        'Toca "Guardar". Tus clientes ya lo ven con el precio nuevo.',
        'Si te equivocaste, vuelve a entrar y corrígelo: queda anotado en la Bitácora.',
      ],
    ),
    (
      titulo: 'Subir la foto de un producto',
      modulo: 'catalogo',
      icono: 'foto',
      pasos: [
        'Entra a "Catálogo y precios" y toca el producto.',
        'En "Foto", toca "Subir foto".',
        'Escoge la foto de tu computadora o tómala con el celular.',
        'Toca "Guardar".',
        'Las fotos se acomodan solas: no se estiran ni se deforman.',
      ],
    ),
    (
      titulo: 'Esconder algo sin borrarlo',
      modulo: 'catalogo',
      icono: 'ojo-cerrado',
      pasos: [
        'Abre el producto o la promoción.',
        'Apaga el interruptor "Se ve en la app".',
        'Toca "Guardar". Deja de verse, pero no lo pierdes.',
        'Cuando lo quieras de vuelta, préndelo otra vez.',
      ],
    ),
    (
      titulo: 'Recuperar algo que borré',
      modulo: 'papelera',
      icono: 'papelera',
      pasos: [
        'Entra a "Papelera".',
        'Busca lo que borraste: dice quién lo borró y cuándo.',
        'Toca "Recuperar" y vuelve a su lugar.',
      ],
    ),
    (
      titulo: 'Darle acceso a alguien que me ayuda',
      modulo: 'accesos',
      icono: 'accesos',
      pasos: [
        'Entra a "Accesos" y toca "Ver roles".',
        'Crea un rol con lo que esa persona SÍ puede hacer (por ejemplo, levantar pedidos pero no cambiar precios).',
        'Regresa a "Ver personas" y toca "Dar acceso".',
        'Pon su nombre y su correo, escoge su rol y guarda.',
        'El panel te da una clave: pásasela. Él la puede cambiar después.',
        'Si deja de trabajar contigo, entra a su nombre y toca "Quitarle el acceso".',
      ],
    ),
    (
      titulo: 'Cambiar mi clave',
      modulo: 'perfil',
      icono: 'candado',
      pasos: [
        'Entra a "Mi perfil".',
        'En "Cambiar mi clave", pon la que usas ahora y la nueva.',
        'Toca "Cambiar la clave". Listo, no tienes que avisarle a nadie.',
        'Al cambiarla se cierran las sesiones de tus otros aparatos.',
      ],
    ),
    (
      titulo: 'Si se me quedó abierta en otro aparato',
      modulo: 'perfil',
      icono: 'salir',
      pasos: [
        'Entra a "Mi perfil".',
        'Toca "Cerrar sesión en todos mis aparatos".',
        'Vuelve a entrar con tu clave. Cualquiera que estuviera dentro se sale.',
      ],
    ),
    (
      titulo: 'Cambiar cómo se ve mi app',
      modulo: 'pagina',
      icono: 'pagina',
      pasos: [
        'Entra a "Página".',
        'Escoge la pantalla que quieres cambiar y la ves como la ve tu cliente.',
        'Toca el bloque de texto, foto o botón que quieras cambiar.',
        'Cambia lo que necesites y toca "Guardar".',
        'En la pestaña "Marca" cambias colores y la portada.',
        'Si no te gustó, toca "Restaurar lo original" y vuelve a como estaba.',
      ],
    ),
    (
      titulo: 'Mandar un aviso al celular de mis clientes',
      modulo: 'avisos',
      icono: 'avisos',
      pasos: [
        'Entra a "Avisos al celular" y toca "Nuevo aviso".',
        'Escribe el título y lo que dice. Puedes ponerle una foto y a qué pantalla lleva.',
        'Escoge si va a todos, a un grupo o a una persona.',
        'Toca "Mandar ahora", o pon fecha y hora y toca "Programarlo".',
        'Si va a todos, el panel te pregunta otra vez antes de mandarlo.',
        'Después puedes ver a cuántos llegó y cuántos lo abrieron.',
      ],
    ),
    (
      titulo: 'Conectar mi negocio a mi ChatGPT o Claude',
      modulo: 'conexion',
      icono: 'conexion',
      pasos: [
        'Entra a "Conexión con tus IAs".',
        'Copia la liga y la llave.',
        'En tu ChatGPT o Claude, agrégalas donde te pida un servidor.',
        'Ya le puedes preguntar cosas de tu negocio y pedirle que te ayude.',
        'Si crees que alguien vio tu llave, toca "Generar una llave nueva": la vieja deja de servir.',
      ],
    ),
    (
      titulo: 'Bajar mis datos a Excel',
      modulo: 'datos',
      icono: 'datos',
      pasos: [
        'Entra a "Importar y exportar".',
        'Busca la sección que quieres y toca "Bajar".',
        'El archivo se abre en Excel.',
        'Para subir una lista, baja primero un archivo y úsalo como guía.',
      ],
    ),
    (
      titulo: 'Saber quién hizo un cambio',
      modulo: 'bitacora',
      icono: 'bitacora',
      pasos: [
        'Entra a "Bitácora".',
        'Ahí dice quién hizo qué y cuándo, en palabras.',
        'Toca "Lo delicado" para ver solo lo que importa: borrados, precios y accesos.',
      ],
    ),
    (
      titulo: 'Buscar algo rápido',
      modulo: 'inicio',
      icono: 'buscar',
      pasos: [
        'Toca la barra de arriba, o aprieta Ctrl y K al mismo tiempo.',
        'Escribe un nombre, un folio o un teléfono.',
        'Toca el resultado y te lleva a donde está.',
      ],
    ),
  ];

  @override
  Widget build(BuildContext context) {
    final p = Casa.de(context).paleta;
    final ctrl = MarcoCtrl.de(context);
    final temas = _temas.where((t) => Api.yo.veo(t.modulo)).toList();

    return Cuerpo(
      children: [
        const TituloSeccion(
          'Ayuda',
          icono: 'ayuda',
          nota: 'Cómo hacer lo de todos los días, paso a paso',
        ),
        const SizedBox(height: Diales.aire),

        Tarjeta(
          hijo: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('Lo que tienes que saber', style: Letra.subtitulo(p)),
              const SizedBox(height: 7),
              Text(
                'Este es tu centro de control: desde aquí cambias todo lo que tu '
                'negocio muestra, sin pedirle permiso a nadie y sin llamarnos. '
                'Si algo que cambia seguido no lo encuentras aquí, dínoslo: nos falta '
                'ponerlo.',
                style: Letra.cuerpo(p),
              ),
              const SizedBox(height: 10),
              Text(
                'Nada se pierde: lo que borras se va a la Papelera y lo puedes '
                'recuperar. Y todo queda anotado en la Bitácora con tu nombre y la hora.',
                style: Letra.cuerpo(p),
              ),
            ],
          ),
        ),
        const SizedBox(height: Diales.aire),

        Text('Cómo se hace cada cosa', style: Letra.subtitulo(p)),
        const SizedBox(height: Diales.aireChico),

        Tarjeta(
          relleno: EdgeInsets.zero,
          hijo: Column(
            children: [
              for (final (i, t) in temas.indexed) ...[
                if (i > 0) const Linea(),
                Hundible(
                  haptico: HapticoTipo.seleccion,
                  paraLectores: t.titulo,
                  alTocar: () => setState(
                      () => _abierta = _abierta == t.titulo ? null : t.titulo),
                  construye: (_, __) => Padding(
                    padding: const EdgeInsets.symmetric(
                        horizontal: Diales.aire, vertical: 12),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Ico(t.icono, color: p.acento, tam: Diales.icono),
                            const SizedBox(width: 10),
                            Expanded(
                              child: Text(t.titulo,
                                  style: Letra.subtitulo(p),
                                  maxLines: 2,
                                  overflow: TextOverflow.ellipsis),
                            ),
                            AnimatedRotation(
                              turns: _abierta == t.titulo ? 0.25 : 0,
                              duration: Diales.rapido,
                              curve: Diales.curva,
                              child: Ico('derecha', color: p.texto3, tam: 15),
                            ),
                          ],
                        ),
                        if (_abierta == t.titulo) ...[
                          const SizedBox(height: 11),
                          for (final (n, paso) in t.pasos.indexed)
                            Padding(
                              padding: const EdgeInsets.only(left: 28, bottom: 7),
                              child: Row(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  SizedBox(
                                    width: 20,
                                    child: Text('${n + 1}.',
                                        style: Letra.nota(p)
                                            .copyWith(fontWeight: FontWeight.w700)),
                                  ),
                                  Expanded(
                                    child: Text(paso, style: Letra.chico(p)),
                                  ),
                                ],
                              ),
                            ),
                          const SizedBox(height: 4),
                          Padding(
                            padding: const EdgeInsets.only(left: 28),
                            child: Boton('Llévame ahí',
                                icono: 'derecha',
                                secundario: true,
                                alTocar: () => ctrl.vaA(t.modulo)),
                          ),
                        ],
                      ],
                    ),
                  ),
                ),
              ],
            ],
          ),
        ),

        const SizedBox(height: Diales.aire),
        Tarjeta(
          hijo: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('Si algo no te cuadra', style: Letra.subtitulo(p)),
              const SizedBox(height: 6),
              Text(
                'Habla con quien te entregó ${AppConfig.nombre}. Dile en qué pantalla '
                'estabas y qué esperabas que pasara: con eso se arregla rápido.',
                style: Letra.cuerpo(p),
              ),
            ],
          ),
        ),
      ],
    );
  }
}
