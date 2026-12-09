import type { Metadata } from 'next';
import { Documento } from '@/components/legal/Documento';
import { MARCA } from '@/lib/marca';

export const metadata: Metadata = { title: `Asistente con IA y uso de datos · ${MARCA.app}` };
const m = MARCA;

// Aviso del asistente con IA (Luis 9-dic-2026): qué hace la IA, qué nunca hace sola y qué datos usa.
export default function AvisoIAPage() {
  return (
    <Documento
      titulo="Asistente con inteligencia artificial y uso de datos"
      intro={`En ${m.app} puedes pedir tu viaje escribiendo o hablando con Seeker, nuestro asistente de inteligencia artificial (IA). Aquí te explicamos qué hace, qué nunca hace solo y qué datos usa. Complementa el Aviso de privacidad y los Términos de ${m.operador}.`}
      secciones={[
        { t: 'Qué hace Seeker', p: [
          'Entiende lo que escribes o dices y arma tu viaje: lugar de recogida, destino, tipo de vehículo, tarifa propuesta y forma de pago.',
          'Te muestra lugares y opciones; tú decides con tu dedo.',
          'Hablas con una máquina, no con una persona. Para hablar con alguien del equipo usa Ayuda en el menú.',
        ]},
        { t: 'Qué nunca hace solo', p: [[
          'No pide un viaje ni cobra nada sin que lo confirmes con el botón.',
          'No comparte tu ubicación ni tus datos con nadie por su cuenta.',
          'No decide por ti en una emergencia: si mencionas un peligro, te indica llamar al 911 y te muestra el botón de pánico.',
        ]]},
        { t: 'Qué datos usa', p: [
          'Para responderte, el asistente recibe:', [
            'Lo que escribes, o el audio que mandas (se convierte a texto; el audio no se guarda).',
            'Lo que tienes en pantalla del viaje: recogida, destino, tarifa, vehículo y pago.',
            'Tu ubicación aproximada, para buscar lugares cerca de ti.',
            'Tu contexto de movimiento (postura, si vas caminando o en un vehículo), solo si encendiste "Que RideMe te conozca".',
            'Tus direcciones de casa y trabajo, si las guardaste.',
          ],
          'Para entender tu mensaje usamos proveedores de modelos de IA (hoy xAI y Google). Procesan el texto o el audio solo para generar la respuesta.',
        ]},
        { t: 'Ubicación, micrófono y sensores', p: [
          'Usamos tu ubicación solo con tu permiso, para el mapa, los choferes cercanos y tu viaje. Puedes quitar el permiso en los ajustes de tu teléfono.',
          'El micrófono solo se enciende cuando tocas el botón para hablar y se apaga al mandar o cancelar.',
        ]},
        { t: 'Que RideMe te conozca (sensores de movimiento)', p: [
          'Es opcional y viene apagado. Si lo prendes en el menú, mientras la app está abierta leemos el giroscopio y el acelerómetro de tu teléfono para entender tu contexto:', [
            'tu postura (de pie, sentado o acostado);',
            'si vas quieto, caminando o en un vehículo;',
            'si hubo un golpe o una caída fuerte, para ofrecerte ayuda de inmediato.',
          ],
          'Ese contexto se le manda al asistente junto con tu mensaje, para que te responda mejor (por ejemplo, ofrecerte ayuda si detecta un golpe). No guardamos las lecturas crudas del sensor.',
          'Puedes apagarlo cuando quieras en el mismo switch, y en iPhone también quitando el permiso de Movimiento en Ajustes.',
          'Si más adelante la app usa sensores con la app cerrada (por ejemplo, para detectar un accidente), te lo pediremos antes, por separado.',
        ]},
        { t: 'Tus derechos', p: [
          'Puedes acceder, corregir, cancelar u oponerte al uso de tus datos como dice el Aviso de privacidad, o borrar tu cuenta y sus datos desde "Eliminar mi cuenta" en el menú.',
        ]},
      ]}
    />
  );
}
