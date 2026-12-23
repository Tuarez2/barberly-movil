// Vida de lo que el asesor guarda en memoria mientras el cliente sigue en su flujo (D-103, T10.81,
// RN-27): la foto del rostro, la imagen de «Pruébatelo» y la simulación elegida para reservar. Todo
// vive solo en memoria y se descarta junto: al salir del asesor, al cerrar sesión o tras 10 minutos en
// segundo plano. Cada almacén se registra aquí al cargarse, así quien descarta (la sesión) no importa
// los almacenes pesados.
import { AppState } from 'react-native';

// Tiempo máximo en segundo plano antes de descartarlo todo.
export const MAXIMO_SEGUNDO_PLANO_MS = 10 * 60 * 1000;

const descartes = new Set<() => void>();

// Un almacén se anota para que `descartarFlujoAsesor` lo vacíe.
export function registrarDescarteDelFlujo(descartar: () => void): void {
  descartes.add(descartar);
}

export function descartarFlujoAsesor(): void {
  for (const descartar of descartes) descartar();
}

// Mientras hay resultados (o a punto de abrirse): pasados 10 minutos en segundo plano se descarta
// todo. En segundo plano el temporizador puede no correr, así que se comprueba también al volver.
export function vigilarSegundoPlano(): () => void {
  let desde: number | null = null;
  let temporizador: ReturnType<typeof setTimeout> | null = null;
  const parar = () => {
    if (temporizador) clearTimeout(temporizador);
    temporizador = null;
  };
  const contar = () => {
    if (desde === null) desde = Date.now();
    parar();
    temporizador = setTimeout(descartarFlujoAsesor, MAXIMO_SEGUNDO_PLANO_MS);
  };
  // D-129: el análisis sigue en segundo plano, así que los resultados pueden montarse ya allí.
  if (AppState.currentState === 'background') contar();
  const suscripcion = AppState.addEventListener('change', (estado) => {
    if (estado === 'background') {
      contar();
    } else if (estado === 'active') {
      parar();
      if (desde !== null && Date.now() - desde >= MAXIMO_SEGUNDO_PLANO_MS) descartarFlujoAsesor();
      desde = null;
    }
  });
  return () => {
    parar();
    suscripcion.remove();
  };
}
