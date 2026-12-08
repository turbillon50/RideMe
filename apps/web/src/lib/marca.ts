// Configuración de marca y operador. Para vender la app en marca blanca, el comprador cambia estos datos
// (o sus variables de entorno) y todo el texto legal, avisos y la app se ajustan solos. Vulcano, 8-dic-2026.
const e = (k: string, d: string) => (process.env[k] && String(process.env[k]).trim()) || d;

export const MARCA = {
  app: e('NEXT_PUBLIC_MARCA_APP', 'RideMe'),
  dominio: e('NEXT_PUBLIC_MARCA_DOMINIO', 'rideme.ink'),
  ciudad: e('NEXT_PUBLIC_MARCA_CIUDAD', 'Mérida, Yucatán'),
  operador: e('NEXT_PUBLIC_MARCA_OPERADOR', 'Colectivo Mass, S.A. de C.V.'),
  domicilio: e('NEXT_PUBLIC_MARCA_DOMICILIO', 'Av. Paseo de la Reforma 389, piso 19, Col. Juárez, Cuauhtémoc, C.P. 06600, Ciudad de México'),
  correoPrivacidad: e('NEXT_PUBLIC_MARCA_CORREO_PRIVACIDAD', 'privacidad@rideme.ink'),
  correoSoporte: e('NEXT_PUBLIC_MARCA_CORREO_SOPORTE', 'soporte@rideme.ink'),
  jurisdiccion: e('NEXT_PUBLIC_MARCA_JURISDICCION', 'Mérida, Yucatán'),
  cuotaSemanal: Number(e('NEXT_PUBLIC_CUOTA_SEMANAL', '200')),
  cuotaServicio: Number(e('NEXT_PUBLIC_CUOTA_SERVICIO', '10')),
};

/** Sube la versión cuando cambie el texto: se vuelve a pedir la aceptación. */
export const LEGAL_VERSION = '2026-12-08';
export const LEGAL_FECHA = '8 de diciembre de 2026';
