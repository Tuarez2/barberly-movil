// Lógica pura del escaneo guiado (D-103, IA-02, RN-27): decide, a partir de números (rostro, yaw,
// posición, brillo y tiempo), si se puede disparar y qué indicación mostrar. No toca la cámara ni
// guarda nada: lo que entra son lecturas y lo que sale es un diagnóstico, así que se prueba con
// datos simulados. Los umbrales son iniciales y se ajustan en el teléfono (D-103).

export type PoseEscaneo = 'frente' | 'perfil';

// Lado al que se gira en el perfil tres cuartos. El signo del yaw de ML Kit depende de la cámara
// frontal espejada: se calibra con el panel de desarrollo (SIGNO_YAW_IZQUIERDA).
export type LadoPerfil = 'izquierda' | 'derecha';

export const CONFIG_ESCANEO = {
  frente: { yawObjetivo: 0, tolerancia: 8 },
  perfil: { yawObjetivo: 45, tolerancia: 10 },
  // Cuántos grados puede moverse el yaw entre dos lecturas y seguir contando como «estable».
  saltoMaximoYaw: 3,
  // Tiempo que las condiciones deben cumplirse seguidas antes de disparar.
  estableMs: 1000,
  // Sin captura en este tiempo se ofrece «Tomar las fotos manualmente» (plan B).
  esperaManualMs: 20_000,
  // Luminancia media 0–255 dentro del óvalo por debajo de la cual no se dispara.
  brilloMinimo: 70,
  // El centro del rostro debe estar cerca del centro del óvalo (fracción del cuadro, 0–1).
  centroTolerancia: 0.12,
  // Alto del rostro respecto al alto del cuadro: fuera de este rango, muy lejos o muy cerca.
  tamanoMinimo: 0.28,
  tamanoMaximo: 0.75,
} as const;

// +1 si un yaw positivo es girar hacia la izquierda de la persona; -1 si es al revés. Con la
// cámara frontal espejada suele ser -1; se confirma en el teléfono.
export const SIGNO_YAW_IZQUIERDA = 1;

export interface LecturaEscaneo {
  // Cuántos rostros ve el detector; solo uno vale.
  rostros: number;
  yaw: number | null;
  // Centro y alto del rostro como fracción del cuadro (0–1), ya en coordenadas del visor.
  centroX: number | null;
  centroY: number | null;
  tamano: number | null;
  // Luminancia media 0–255 dentro del óvalo; null si aún no hay medición.
  brillo: number | null;
  // Respaldo con ISO y exposición cuando no hay brillo medido.
  luzRespaldo: 'suficiente' | 'baja' | null;
}

export interface EstadoEscaneo {
  pose: PoseEscaneo;
  lado: LadoPerfil;
  // Marca de tiempo en que empezó esta pose (para el plan B de 20 s).
  desde: number;
  // Desde cuándo se cumplen seguidas todas las condiciones; null si no se cumplen.
  cumpleDesde: number | null;
  ultimoYaw: number | null;
  // true tras disparar: no se vuelve a disparar hasta reiniciar la pose.
  disparado: boolean;
}

export type Indicacion =
  | 'sinRostro'
  | 'variosRostros'
  | 'sinLuz'
  | 'acercar'
  | 'alejar'
  | 'centrar'
  | 'mirarFrente'
  | 'girarIzquierda'
  | 'girarDerecha'
  | 'giraMenos'
  | 'quieto'
  | 'listo';

export interface Diagnostico {
  indicacion: Indicacion;
  // Se puede disparar ahora mismo.
  disparar: boolean;
  // Pasaron 20 s sin captura: ofrecer el modo manual.
  ofrecerManual: boolean;
  // Avance de la estabilidad, 0–1 (para el anillo del óvalo).
  progreso: number;
}

export function estadoInicial(pose: PoseEscaneo, ahora: number, lado: LadoPerfil = 'izquierda') {
  const estado: EstadoEscaneo = {
    pose,
    lado,
    desde: ahora,
    cumpleDesde: null,
    ultimoYaw: null,
    disparado: false,
  };
  return estado;
}

export function hayLuz(lectura: Pick<LecturaEscaneo, 'brillo' | 'luzRespaldo'>): boolean {
  if (lectura.brillo !== null) return lectura.brillo >= CONFIG_ESCANEO.brilloMinimo;
  // Sin brillo medido, solo vale un respaldo que diga que hay luz: sin comprobación no se dispara.
  return lectura.luzRespaldo === 'suficiente';
}

// Yaw que se espera en la pose, con el signo del lado (la pose de frente no tiene lado).
export function yawObjetivo(pose: PoseEscaneo, lado: LadoPerfil): number {
  if (pose === 'frente') return CONFIG_ESCANEO.frente.yawObjetivo;
  const signo = lado === 'izquierda' ? SIGNO_YAW_IZQUIERDA : -SIGNO_YAW_IZQUIERDA;
  return signo * CONFIG_ESCANEO.perfil.yawObjetivo;
}

function indicacionDeYaw(pose: PoseEscaneo, lado: LadoPerfil, yaw: number): Indicacion | null {
  const objetivo = yawObjetivo(pose, lado);
  const tolerancia = CONFIG_ESCANEO[pose].tolerancia;
  const diferencia = yaw - objetivo;
  if (Math.abs(diferencia) <= tolerancia) return null;
  if (pose === 'frente') return 'mirarFrente';
  // Faltan o sobran grados hacia el lado del perfil.
  const haciaElLado = Math.sign(objetivo) * diferencia;
  if (haciaElLado < 0) return lado === 'izquierda' ? 'girarIzquierda' : 'girarDerecha';
  return 'giraMenos';
}

// Una pasada del escaneo: devuelve el estado siguiente y el diagnóstico. `ahora` en milisegundos.
export function evaluarEscaneo(
  estado: EstadoEscaneo,
  lectura: LecturaEscaneo,
  ahora: number,
): { estado: EstadoEscaneo; diagnostico: Diagnostico } {
  const ofrecerManual = ahora - estado.desde >= CONFIG_ESCANEO.esperaManualMs;

  const sinCumplir = (indicacion: Indicacion) => ({
    estado: { ...estado, cumpleDesde: null, ultimoYaw: lectura.yaw },
    diagnostico: { indicacion, disparar: false, ofrecerManual, progreso: 0 },
  });

  if (estado.disparado) {
    return {
      estado,
      diagnostico: { indicacion: 'listo', disparar: false, ofrecerManual: false, progreso: 1 },
    };
  }
  // La luz va primero: el detector encuentra el rostro a oscuras, pero la foto no sirve.
  if (!hayLuz(lectura)) return sinCumplir('sinLuz');
  if (lectura.rostros === 0) return sinCumplir('sinRostro');
  if (lectura.rostros > 1) return sinCumplir('variosRostros');

  const { yaw, centroX, centroY, tamano } = lectura;
  if (yaw === null || centroX === null || centroY === null || tamano === null) {
    return sinCumplir('sinRostro');
  }
  if (tamano < CONFIG_ESCANEO.tamanoMinimo) return sinCumplir('acercar');
  if (tamano > CONFIG_ESCANEO.tamanoMaximo) return sinCumplir('alejar');
  if (
    Math.abs(centroX - 0.5) > CONFIG_ESCANEO.centroTolerancia ||
    Math.abs(centroY - 0.5) > CONFIG_ESCANEO.centroTolerancia
  ) {
    return sinCumplir('centrar');
  }
  const deYaw = indicacionDeYaw(estado.pose, estado.lado, yaw);
  if (deYaw) return sinCumplir(deYaw);

  // Todo en su sitio: falta que se mantenga quieto el tiempo pedido.
  const salto = estado.ultimoYaw === null ? 0 : Math.abs(yaw - estado.ultimoYaw);
  if (salto > CONFIG_ESCANEO.saltoMaximoYaw) return sinCumplir('quieto');

  const cumpleDesde = estado.cumpleDesde ?? ahora;
  const transcurrido = ahora - cumpleDesde;
  const disparar = transcurrido >= CONFIG_ESCANEO.estableMs;
  const siguiente: EstadoEscaneo = {
    ...estado,
    cumpleDesde,
    ultimoYaw: yaw,
    disparado: disparar,
  };
  return {
    estado: siguiente,
    diagnostico: {
      indicacion: disparar ? 'listo' : 'quieto',
      disparar,
      ofrecerManual: disparar ? false : ofrecerManual,
      progreso: Math.min(1, transcurrido / CONFIG_ESCANEO.estableMs),
    },
  };
}

// Pasa a otra pose (o repite la actual): el reloj del plan B y la estabilidad empiezan de cero.
export function reiniciarPose(
  estado: EstadoEscaneo,
  pose: PoseEscaneo,
  ahora: number,
): EstadoEscaneo {
  return estadoInicial(pose, ahora, estado.lado);
}

// Pasa de la lectura cruda del detector (en píxeles del cuadro) a la fracción que usa la lógica.
export function lecturaDeRostro(
  caja: { x: number; y: number; width: number; height: number },
  cuadro: { ancho: number; alto: number },
): Pick<LecturaEscaneo, 'centroX' | 'centroY' | 'tamano'> {
  return {
    centroX: (caja.x + caja.width / 2) / cuadro.ancho,
    centroY: (caja.y + caja.height / 2) / cuadro.alto,
    tamano: caja.height / cuadro.alto,
  };
}
