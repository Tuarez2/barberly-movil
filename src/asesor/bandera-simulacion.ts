// La bandera de la simulación solo llega con un resultado: se recuerda la última vista, en memoria,
// para que las pantallas previas al análisis no hablen de simulaciones si está apagada. Es de cada
// usuario (D-36), así que se olvida al cambiar de sesión. Sin imports: la usa también la sesión.
let apagada = false;

export function recordarSimulacionDisponible(disponible: boolean): void {
  apagada = !disponible;
}

export function simulacionDisponibleRecordada(): boolean {
  return !apagada;
}

export function olvidarSimulacionRecordada(): void {
  apagada = false;
}
