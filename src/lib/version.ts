import Constants from 'expo-constants';
import * as Updates from 'expo-updates';

/**
 * Qué versión está probando quien tiene la app puesta.
 *
 * Con la app en prueba cerrada, «no me funciona» y «a mí sí» suelen ser la
 * misma app en dos versiones distintas: la tienda sirve el binario que tenga
 * publicado, y encima las correcciones llegan por el aire y se aplican en el
 * siguiente arranque en frío. Sin un sitio donde mirarlo no hay forma de saber
 * cuál de las dos cosas estás viendo.
 *
 * Así que esto se enseña en Cuenta, en un renglón pequeño y al final. Lo
 * importante es la fecha: es la del paquete que está corriendo ahora mismo, no
 * la del día que se compiló el que venía dentro.
 */

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/** El día, escrito a mano: `Intl` no está garantizado en todos los Android. */
function elDia(cuando: Date | null): string {
  if (!cuando) return '';
  return `${cuando.getDate()} ${MESES[cuando.getMonth()]} ${cuando.getFullYear()}`;
}

export type Version = {
  /** El renglón que se ve siempre. */
  linea: string;
  /** Lo que aparece al tocarlo, para cuando hay que preguntar por teléfono. */
  detalle: string;
};

export function laVersion(): Version {
  // `expoConfig` es lo que se compiló; `runtimeVersion` es lo que decide qué
  // actualizaciones le valen a este binario. Aquí son el mismo número, pero el
  // segundo es el que nunca falta.
  const numero = Constants.expoConfig?.version ?? Updates.runtimeVersion ?? '—';

  if (__DEV__ || !Updates.isEnabled) {
    return { linea: `Versión ${numero}`, detalle: 'Corriendo desde el ordenador, sin actualizaciones.' };
  }

  const dia = elDia(Updates.createdAt);
  const linea = dia ? `Versión ${numero} · ${dia}` : `Versión ${numero}`;

  if (Updates.isEmbeddedLaunch) {
    return {
      linea,
      detalle: 'La que venía con la instalación. Lo más nuevo entra al cerrar la app del todo y volver a abrirla.',
    };
  }

  // De las actualizaciones por el aire basta el principio del identificador:
  // es lo que hay que leer en voz alta para saber si dos móviles van iguales.
  const cual = Updates.updateId ? Updates.updateId.slice(0, 8) : '';
  return {
    linea,
    detalle: `Actualizada por el aire${cual ? ` (${cual})` : ''}${Updates.channel ? ` · canal ${Updates.channel}` : ''}.`,
  };
}
