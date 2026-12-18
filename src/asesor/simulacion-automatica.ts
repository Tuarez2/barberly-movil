// Simulación automática del asesor (D-102, IA-10, RN-27, RN-IA-B): tras el análisis, la app pide
// una sola vez por consultaId la simulación del primer corte recomendado. La clave vive solo en la
// memoria del proceso (nunca la foto ni la imagen) y se reclama ANTES de pedir, así que volver a la
// pantalla, volver a mostrarla o reintentar no repite la petición ni descuenta dos veces.
const MAXIMO_CONSULTAS_RECORDADAS = 50;

const reclamadas = new Set<string>();

// true solo la primera vez que se reclama ese análisis; las siguientes veces, false.
export function reclamarSimulacionAutomatica(consultaId: string): boolean {
  if (reclamadas.has(consultaId)) return false;
  reclamadas.add(consultaId);
  if (reclamadas.size > MAXIMO_CONSULTAS_RECORDADAS) {
    const masAntigua = reclamadas.values().next().value;
    if (masAntigua !== undefined) reclamadas.delete(masAntigua);
  }
  return true;
}

// Solo para pruebas.
export function olvidarSimulacionesAutomaticas(): void {
  reclamadas.clear();
}
