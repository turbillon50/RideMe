import type { Metadata } from 'next';
import { Documento } from '@/components/legal/Documento';
import { MARCA } from '@/lib/marca';

export const metadata: Metadata = { title: `Aviso de privacidad · ${MARCA.app}` };
const m = MARCA;

export default function PrivacidadPage() {
  return (
    <Documento
      titulo="Aviso de privacidad integral"
      intro={`${m.operador}, con domicilio en ${m.domicilio} ("el Responsable"), trata tus datos personales cuando usas ${m.app}, conforme a la Ley Federal de Protección de Datos Personales en Posesión de los Particulares y su normativa. Aquí te explicamos qué datos usamos, para qué y cómo ejercer tus derechos.`}
      secciones={[
        { t: 'Datos que tratamos', p: [
          'De Pasajeros y Conductores:', [
            'Identificación y contacto: nombre, correo, teléfono y foto de perfil.',
            'Ubicación: tu posición mientras pides o haces un viaje, origen y destino, y la ruta recorrida.',
            'Uso de la app: viajes, ofertas, calificaciones, mensajes a soporte, dispositivo y registros técnicos.',
            'Contacto de confianza que tú registres para compartir tus viajes.',
          ],
          'Además, de Conductores:', [
            'Licencia de conducir, identificación oficial, datos y documentos del vehículo (placas, tarjeta de circulación, seguro) y fotografía.',
            'Ubicación en tiempo real mientras estás conectado, para mostrarte viajes cercanos.',
            'Cuotas generadas y pagos realizados.',
          ],
          'No pedimos datos sensibles. Los datos de tarjetas los recibe directamente Mercado Pago; nosotros no los vemos ni los guardamos.',
        ]},
        { t: 'Para qué los usamos', p: [
          'Finalidades necesarias para darte el servicio:', [
            'Crear y administrar tu cuenta y verificar tu identidad.',
            'Conectar Pasajeros con Conductores cercanos, mostrar el mapa, la ruta y el seguimiento del viaje.',
            'Enviarte avisos del viaje (oferta nueva, conductor en camino, conductor llegó) por notificación o dentro de la app.',
            'Revisar y aprobar Conductores; generar y cobrar cuotas de la plataforma.',
            'Seguridad: botón de emergencia, compartir viaje, atención de reportes, prevención de fraude y cumplimiento de obligaciones legales.',
            'Atender soporte, quejas y aclaraciones.',
          ],
          'Finalidades no necesarias (puedes negarte sin perder el servicio):', [
            'Enviarte promociones y novedades de la app.',
            'Encuestas de satisfacción y estadísticas para mejorar el servicio.',
          ],
          `Si no quieres que usemos tus datos para estas últimas, escríbenos a ${m.correoPrivacidad} con el asunto "No finalidades secundarias".`,
        ]},
        { t: 'Ubicación y permisos del celular', p: [
          'La app pide permiso de ubicación para encontrar tu punto de partida (Pasajero) y para mostrarte viajes cercanos y guiar al pasajero (Conductor). Conductores: la ubicación se usa solo mientras estás conectado o en un viaje.',
          'Las notificaciones sirven para avisarte del estado de tus viajes. Puedes quitar ambos permisos desde los ajustes de tu celular; sin ubicación la app no puede encontrar tu posición automáticamente.',
        ]},
        { t: 'Con quién compartimos datos', p: [[
          'Con la otra parte del viaje: el Pasajero ve nombre, foto, calificación, vehículo, placa y ubicación del Conductor; el Conductor ve nombre, calificación y punto de recogida del Pasajero. El teléfono se usa solo para coordinar el viaje.',
          'Con las personas a quienes tú les compartas tu viaje en vivo: ven el estado del viaje, nombre corto del Conductor, el vehículo y su posición, nunca teléfonos ni correos.',
          'Con proveedores que nos ayudan a operar (hospedaje y base de datos, inicio de sesión, mapas, envío de notificaciones y correo, y Mercado Pago para pagos), que solo usan los datos para darnos ese servicio.',
          'Con autoridades, cuando una ley o una orden fundada lo exija, o para proteger la vida o integridad de una persona.',
        ], 'Estas transferencias no requieren tu consentimiento por ser necesarias para el servicio o exigidas por ley. No vendemos tus datos.']},
        { t: 'Cuánto tiempo los guardamos', p: [
          'Mientras tengas cuenta. Si la eliminas, borramos o anonimizamos tus datos personales; los registros de viajes y pagos se conservan sin identificarte el tiempo que exijan las leyes fiscales y mercantiles.',
        ]},
        { t: 'Tus derechos ARCO y cómo revocar tu consentimiento', p: [
          `Puedes Acceder a tus datos, Rectificarlos, Cancelarlos u Oponerte a su uso, así como revocar tu consentimiento o limitar su uso, escribiendo a ${m.correoPrivacidad}. Incluye tu nombre, el correo de tu cuenta, el derecho que quieres ejercer y, si aplica, documentos que acrediten tu identidad o la de tu representante.`,
          'Te responderemos en un máximo de 20 días hábiles y, si procede, lo haremos efectivo dentro de los 15 días hábiles siguientes. Muchos datos los puedes corregir tú mismo desde tu Perfil, y puedes eliminar tu cuenta desde la app.',
          'Si consideras que no atendimos tu solicitud conforme a la ley, puedes acudir ante la autoridad garante en materia de protección de datos personales.',
        ]},
        { t: 'Cookies y tecnologías similares', p: [
          'Usamos almacenamiento del navegador y cookies técnicas para mantener tu sesión, recordar tus preferencias (como el tema o los avisos) y que la app funcione sin conexión estable. No usamos cookies de publicidad de terceros.',
        ]},
        { t: 'Seguridad', p: [
          'Usamos conexiones cifradas, accesos restringidos al personal autorizado y proveedores con medidas de seguridad reconocidas. Ningún sistema es infalible; si detectamos una vulneración que afecte tus derechos, te avisaremos.',
        ]},
        { t: 'Cambios a este aviso', p: [
          'Cualquier cambio se publicará en esta página y en la app, y si es relevante te pediremos aceptarlo de nuevo.',
        ]},
      ]}
    />
  );
}
