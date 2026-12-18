// Lógica pura del escaneo guiado (D-103, IA-02, RN-27): decide, a partir de números (rostro, yaw,
// posición, brillo y tiempo), si se puede disparar y qué indicación mostrar. No toca la cámara ni
// guarda nada: lo que entra son lecturas y lo que sale es un diagnóstico, así que se prueba con
// datos simulados. Los umbrales son iniciales y se ajustan en el teléfono (D-103).

export type PoseEscaneo = 'frente' | 'perfil';

// Lado hacia el que gira la persona en el perfil tres cuartos (D-103): vale cualquiera de los dos, el
// que gire primero. El signo del yaw de ML Kit depende de la cámara frontal espejada: se calibra con
// el panel de desarrollo (SIGNO_YAW_IZQUIERDA).
export type LadoPerfil = 'izquierda' | 'derecha';

export interface ConfigEscaneo {
  // Frente: el giro debe ser menor que este valor (grados), para no aceptar una cara girada.
  frente: { giroMaximo: number };
  // Perfil: el giro, hacia cualquiera de los dos lados, debe estar entre estos valores (grados).
  perfil: { giroMinimo: number; giroMaximo: number };
  // Cuántos grados puede moverse el yaw entre dos lecturas y seguir contando como «estable».
  saltoMaximoYaw: number;
  // Tiempo que las condiciones deben cumplirse seguidas antes de disparar.
  estableMs: number;
  // Sin captura en este tiempo se ofrece «Tomar las fotos manualmente» (plan B).
  esperaManualMs: number;
  // Luminancia media 0–255 dentro del óvalo por debajo de la cual no se dispara.
  brilloMinimo: number;
  // El centro del rostro debe estar cerca del centro del óvalo (fracción del cuadro, 0–1).
  centroTolerancia: number;
  // Alto del rostro respecto al alto del cuadro: fuera de este rango, muy lejos o muy cerca.
  tamanoMinimo: number;
  tamanoMaximo: number;
}

function valoresIniciales(): ConfigEscaneo {
  return {
    frente: { giroMaximo: 10 },
    perfil: { giroMinimo: 20, giroMaximo: 40 },
    saltoMaximoYaw: 4,
    estableMs: 600,
    esperaManualMs: 20_000,
    brilloMinimo: 70,
    centroTolerancia: 0.12,
    tamanoMinimo: 0.28,
    tamanoMaximo: 0.75,
  };
}

// Umbrales vigentes. Solo en builds de desarrollo el panel puede cambiarlos (`ajustarUmbral`).
export const CONFIG_ESCANEO: ConfigEscaneo = valoresIniciales();

export type UmbralAjustable =
  | 'frenteGiroMaximo'
  | 'perfilGiroMinimo'
  | 'perfilGiroMaximo'
  | 'saltoMaximoYaw'
  | 'estableMs'
  | 'brilloMinimo';

export const UMBRALES_AJUSTABLES: Record<
  UmbralAjustable,
  { nombre: string; paso: number; unidad: string }
> = {
  frenteGiroMaximo: { nombre: 'Frente <', paso: 1, unidad: '°' },
  perfilGiroMinimo: { nombre: 'Perfil desde', paso: 1, unidad: '°' },
  perfilGiroMaximo: { nombre: 'Perfil hasta', paso: 1, unidad: '°' },
  saltoMaximoYaw: { nombre: 'Salto máx.', paso: 1, unidad: '°' },
  estableMs: { nombre: 'Estable', paso: 100, unidad: ' ms' },
  brilloMinimo: { nombre: 'Brillo mín.', paso: 5, unidad: '' },
};

export function leerUmbral(clave: UmbralAjustable): number {
  switch (clave) {
    case 'frenteGiroMaximo':
      return CONFIG_ESCANEO.frente.giroMaximo;
    case 'perfilGiroMinimo':
      return CONFIG_ESCANEO.perfil.giroMinimo;
    case 'perfilGiroMaximo':
      return CONFIG_ESCANEO.perfil.giroMaximo;
    default:
      return CONFIG_ESCANEO[clave];
  }
}

// Solo desarrollo: sube o baja un umbral (nunca por debajo de 0). En producción no hace nada.
export function ajustarUmbral(clave: UmbralAjustable, pasos: number): void {
  if (!__DEV__) return;
  const valor = Math.max(0, leerUmbral(clave) + pasos * UMBRALES_AJUSTABLES[clave].paso);
  switch (clave) {
    case 'frenteGiroMaximo':
      CONFIG_ESCANEO.frente.giroMaximo = valor;
      break;
    case 'perfilGiroMinimo':
      CONFIG_ESCANEO.perfil.giroMinimo = valor;
      break;
    case 'perfilGiroMaximo':
      CONFIG_ESCANEO.perfil.giroMaximo = valor;
      break;
    default:
      CONFIG_ESCANEO[clave] = valor;
  }
}

// Vuelve a los valores iniciales (desarrollo y pruebas).
export function restaurarUmbrales(): void {
  Object.assign(CONFIG_ESCANEO, valoresIniciales());
}

// +1 si un yaw positivo es girar hacia la izquierda de la persona con la cámara frontal (espejada);
// -1 si es al revés. Con la trasera, que no va en espejo, el signo es el contrario. Solo decide hacia
// dónde apunta la flecha de la guía: el perfil vale hacia cualquiera de los dos lados.
export const SIGNO_YAW_IZQUIERDA = 1;

// Por debajo de este giro (grados) todavía no se sabe hacia qué lado gira.
const GIRO_PARA_SABER_LADO = 5;

export function ladoDeGiro(yaw: number, trasera: boolean): LadoPerfil | null {
  if (Math.abs(yaw) < GIRO_PARA_SABER_LADO) return null;
  const signo = SIGNO_YAW_IZQUIERDA * (trasera ? -1 : 1);
  return yaw * signo > 0 ? 'izquierda' : 'derecha';
}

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
  // Se escanea con la cámara trasera: el yaw no va en espejo.
  trasera: boolean;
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
  | 'girarLado'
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
  // En el perfil, hacia qué lado gira la persona ahora (null si aún no se sabe); para la flecha.
  ladoGiro: LadoPerfil | null;
}

export function estadoInicial(pose: PoseEscaneo, ahora: number, trasera = false) {
  const estado: EstadoEscaneo = {
    pose,
    trasera,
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

// Rango de giro (grados, en valor absoluto) que vale en la pose: frente de 0 a `giroMaximo` (sin
// incluirlo), perfil entre `giroMinimo` y `giroMaximo`.
export function rangoGiro(pose: PoseEscaneo): { minimo: number; maximo: number } {
  if (pose === 'frente') return { minimo: 0, maximo: CONFIG_ESCANEO.frente.giroMaximo };
  return { minimo: CONFIG_ESCANEO.perfil.giroMinimo, maximo: CONFIG_ESCANEO.perfil.giroMaximo };
}

function indicacionDeYaw(pose: PoseEscaneo, yaw: number): Indicacion | null {
  const giro = Math.abs(yaw);
  if (pose === 'frente') return giro < CONFIG_ESCANEO.frente.giroMaximo ? null : 'mirarFrente';
  if (giro < CONFIG_ESCANEO.perfil.giroMinimo) return 'girarLado';
  if (giro > CONFIG_ESCANEO.perfil.giroMaximo) return 'giraMenos';
  return null;
}

// Una pasada del escaneo: devuelve el estado siguiente y el diagnóstico. `ahora` en milisegundos.
export function evaluarEscaneo(
  estado: EstadoEscaneo,
  lectura: LecturaEscaneo,
  ahora: number,
): { estado: EstadoEscaneo; diagnostico: Diagnostico } {
  const ofrecerManual = ahora - estado.desde >= CONFIG_ESCANEO.esperaManualMs;

  const ladoGiro =
    estado.pose === 'perfil' && lectura.yaw !== null
      ? ladoDeGiro(lectura.yaw, estado.trasera)
      : null;
  const sinCumplir = (indicacion: Indicacion) => ({
    estado: { ...estado, cumpleDesde: null, ultimoYaw: lectura.yaw },
    diagnostico: { indicacion, disparar: false, ofrecerManual, progreso: 0, ladoGiro },
  });

  if (estado.disparado) {
    return {
      estado,
      diagnostico: {
        indicacion: 'listo',
        disparar: false,
        ofrecerManual: false,
        progreso: 1,
        ladoGiro,
      },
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
  const deYaw = indicacionDeYaw(estado.pose, yaw);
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
      ladoGiro,
    },
  };
}

// Pasa a otra pose (o repite la actual): el reloj del plan B y la estabilidad empiezan de cero.
export function reiniciarPose(
  estado: EstadoEscaneo,
  pose: PoseEscaneo,
  ahora: number,
): EstadoEscaneo {
  return estadoInicial(pose, ahora, estado.trasera);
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
