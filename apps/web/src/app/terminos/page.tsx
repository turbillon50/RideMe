import type { Metadata } from 'next';
import { Documento } from '@/components/legal/Documento';
import { MARCA } from '@/lib/marca';

export const metadata: Metadata = { title: `Términos y condiciones · ${MARCA.app}` };
const m = MARCA;

export default function TerminosPage() {
  return (
    <Documento
      titulo="Términos y condiciones de uso"
      intro={`Estos términos regulan el uso de ${m.app}, la aplicación y el sitio ${m.dominio}, operados por ${m.operador} ("el Operador"). Al crear una cuenta o usar la app aceptas estos términos y el Aviso de privacidad. Si no estás de acuerdo, no uses la app.`}
      secciones={[
        { t: 'Qué es y qué no es ' + m.app, p: [
          `${m.app} es una plataforma tecnológica que conecta a personas que necesitan trasladarse ("Pasajeros") con personas que ofrecen el servicio con su propio vehículo ("Conductores").`,
          'El Pasajero propone una tarifa; el Conductor puede aceptarla, rechazarla o hacer una contraoferta. El viaje se realiza al precio que ambos acuerdan dentro de la app.',
          `El Operador no es dueño de los vehículos ni presta directamente el servicio de transporte. La relación entre el Operador y los Conductores se rige por los términos para Conductores (sección 6) y por la legislación aplicable, incluida la relativa al trabajo en plataformas digitales.`,
        ]},
        { t: 'Cuenta y requisitos', p: [[
          'Debes ser mayor de 18 años y dar información verdadera y actualizada.',
          'Tu cuenta es personal e intransferible; cuida tus accesos. Eres responsable de lo que ocurra con ella.',
          'Podemos pedirte verificar tu identidad o tu número de teléfono para proteger a la comunidad.',
        ]]},
        { t: 'Cómo funciona un viaje', p: [[
          'Indicas origen, destino y el precio que propones. La app te muestra una referencia de distancia y tiempo.',
          'Los Conductores cercanos ven tu solicitud y pueden aceptarla o contraofertar. Tú eliges la oferta que prefieras.',
          'Al aceptar una oferta se forma el acuerdo entre Pasajero y Conductor por ese precio. El pago del viaje se hace directo al Conductor por el medio que acuerden (efectivo o transferencia), salvo que la app indique otro medio.',
          'Puedes seguir al Conductor en el mapa, llamarle y compartir tu viaje en vivo con alguien de confianza.',
        ]]},
        { t: 'Cancelaciones y conducta', p: [[
          'Puedes cancelar mientras el Conductor no haya llegado. Cancelaciones frecuentes o abusivas pueden limitar el uso de tu cuenta.',
          'Trata con respeto a la otra persona. No se permite violencia, acoso, discriminación, transportar objetos ilegales ni conducir bajo efectos de alcohol o drogas.',
          'Revisa tus pertenencias al bajar. El Operador no es responsable por objetos olvidados, aunque ayudará a contactar a la otra parte.',
          'Las calificaciones deben ser honestas. Podemos suspender cuentas con calificaciones bajas reiteradas o reportes fundados.',
        ]]},
        { t: 'Seguridad', p: [
          'La app incluye botón de emergencia (llama al 911), datos del Conductor y del vehículo antes de abordar, y la opción de compartir el viaje en vivo. Verifica que placa, modelo y color coincidan antes de subir.',
          'Ante una emergencia llama primero al 911. Después repórtalo desde Soporte en la app para que podamos actuar sobre las cuentas involucradas.',
        ]},
        { t: 'Términos para Conductores', p: [[
          'Requisitos: licencia de conducir vigente, vehículo en buen estado con tarjeta de circulación y seguro de responsabilidad civil vigentes, y los permisos que exija la autoridad de movilidad de tu ciudad.',
          'Tu cuenta se activa cuando el Operador revisa y aprueba tus documentos. Puede suspenderse si los datos son falsos, los documentos vencen o hay reportes fundados.',
          `Cuota de uso de la plataforma: $${m.cuotaSemanal} MXN por semana mientras tu cuenta esté aprobada, más $${m.cuotaServicio} MXN por cada servicio que obtengas por la app, sin importar el monto del viaje. El precio del viaje es tuyo: el Operador no cobra porcentaje sobre la tarifa.`,
          'Las cuotas se generan cada lunes y por cada viaje aceptado, y puedes verlas en "Mi plan". Se pagan en línea (Mercado Pago) o con el Operador. Con saldo vencido, el Operador puede pausar tu acceso a nuevos viajes hasta que te pongas al corriente.',
          'Decides cuándo conectarte y qué viajes tomar. Eres responsable de cumplir las leyes de tránsito, tus obligaciones fiscales y las de tu vehículo, sin perjuicio de los derechos y obligaciones que la ley laboral establezca para el trabajo en plataformas digitales.',
          'No puedes ceder tu cuenta a otra persona ni usar un vehículo distinto al registrado.',
        ]]},
        { t: 'Pagos con Mercado Pago', p: [
          'Los pagos en línea se procesan por Mercado Pago. El Operador no guarda los datos de tu tarjeta. Los cargos aparecerán en tu estado de cuenta con el nombre que muestre Mercado Pago.',
          'Si un pago se duplica o es incorrecto, escríbenos a soporte con la referencia de Mercado Pago y lo revisamos.',
        ]},
        { t: 'Responsabilidad', p: [
          'El Operador pone su mejor esfuerzo para que la app funcione de forma continua y segura, pero no garantiza que esté libre de fallas o interrupciones (señal, GPS, proveedores de mapas o pagos).',
          'En lo que la ley permita, el Operador no responde por daños derivados del viaje mismo, que es un acuerdo entre Pasajero y Conductor; cada parte responde por sus actos. Nada en estos términos limita derechos irrenunciables que te reconozca la Ley Federal de Protección al Consumidor u otra ley aplicable.',
        ]},
        { t: 'Propiedad intelectual', p: [
          `La marca ${m.app}, el diseño y el software de la app son propiedad del Operador o de sus licenciantes. Puedes usar la app solo para lo que está hecha; no la copies, descompiles ni la uses para fines ilícitos.`,
        ]},
        { t: 'Baja de cuenta', p: [
          'Puedes eliminar tu cuenta cuando quieras desde Perfil > Eliminar mi cuenta, o en /eliminar-cuenta. Los datos que la ley nos obliga a conservar (por ejemplo, registros de viajes y pagos para fines fiscales) se guardan sin datos que te identifiquen, el tiempo que la ley indique.',
        ]},
        { t: 'Cambios, quejas y ley aplicable', p: [
          'Si cambiamos estos términos te avisaremos en la app y te pediremos aceptarlos de nuevo. Seguir usando la app después del aviso implica que los aceptas.',
          `Quejas y aclaraciones: ${m.correoSoporte} o Soporte dentro de la app. Como consumidor puedes acudir a la Procuraduría Federal del Consumidor (Profeco).`,
          `Estos términos se rigen por las leyes de los Estados Unidos Mexicanos. Para cualquier controversia, las partes se someten a los tribunales competentes de ${m.jurisdiccion}, salvo que la ley te otorgue otro fuero.`,
        ]},
      ]}
    />
  );
}
