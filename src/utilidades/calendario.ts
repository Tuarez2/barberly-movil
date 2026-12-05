// "Agregar al calendario" (E4B.H, D-59): abre la pantalla del sistema para crear el evento, con los
// datos ya puestos. No hay acceso de lectura al calendario ni se piden permisos (Android usa un
// intent; iOS 17 o más usa el acceso de solo escritura). `createEventInCalendarAsync` vive en
// `expo-calendar/legacy`: el export raíz lanza un error.
export interface EventoCalendario {
  titulo: string;
  // ISO 8601 UTC reales de la cita.
  inicia: string;
  termina: string;
  zonaHoraria: string;
  ubicacion: string;
  notas: string;
}

export type ResultadoCalendario =
  | 'agregada'
  // La persona cerró la pantalla del sistema sin guardar.
  | 'cancelada'
  // Sin módulo nativo (build vieja o Expo Go sin él) o el sistema no pudo abrir el calendario.
  | 'no-disponible';

type ModuloCalendario = typeof import('expo-calendar/legacy');

// Carga protegida: sin el módulo nativo, expo-calendar lanza al importarse y no debe cerrar la app.
function cargarModulo(): ModuloCalendario | undefined {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-calendar/legacy') as ModuloCalendario;
  } catch {
    return undefined;
  }
}

export async function agregarAlCalendario(evento: EventoCalendario): Promise<ResultadoCalendario> {
  const modulo = cargarModulo();
  if (!modulo) return 'no-disponible';
  try {
    const resultado = await modulo.createEventInCalendarAsync({
      title: evento.titulo,
      startDate: evento.inicia,
      endDate: evento.termina,
      timeZone: evento.zonaHoraria,
      location: evento.ubicacion,
      notes: evento.notas,
    });
    // Android siempre responde "done": no distingue guardar de cancelar.
    return resultado.action === 'canceled' || resultado.action === 'deleted'
      ? 'cancelada'
      : 'agregada';
  } catch {
    return 'no-disponible';
  }
}
