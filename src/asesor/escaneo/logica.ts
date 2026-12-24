// Lógica pura del escaneo guiado (D-103, IA-02, RN-27): decide, a partir de números (rostro, yaw,
// posición, brillo y tiempo), si se puede disparar y qué indicación mostrar. No toca la cámara ni
// guarda nada: lo que entra son lecturas y lo que sale es un diagnóstico, así que se prueba con
// datos simulados. Los umbrales son iniciales y se ajustan en el teléfono (D-103).
import {
  fallaDeEncuadre,
  type LadoPerfil,
  type PoseEscaneo,
  type ReglasEncuadre,
} from './geometria';
import { type CajaPixeles, cajaAVista, centroDeCaja, type CuadroRostro } from './vista';

// Vale girar hacia cualquiera de los dos lados, el que se gire primero (D-103). El signo del yaw de ML
// Kit depende de la cámara frontal espejada: se calibra con el panel (SIGNO_YAW_IZQUIERDA).
export type { LadoPerfil, PoseEscaneo } from './geometria';

export interface ConfigEscaneo {
  // Frente: el giro debe ser menor que este valor (grados), para no aceptar una cara girada.
  frente: { giroMaximo: number };
  // Foto de lado con la trasera: el giro, hacia cualquiera de los dos lados, debe ser de al menos
  // este valor (grados); no hay tope: vale mientras el detector siga encontrando la cara (T10.83).
  perfil: { giroMinimo: number };
  // Cuántos grados puede moverse el yaw entre dos lecturas y seguir contando como «estable».
  saltoMaximoYaw: number;
  // Tiempo que las condiciones deben cumplirse seguidas antes de disparar.
  estableMs: number;
  // Sin captura en este tiempo, en el paso de lado se ofrece «Revisar mis fotos».
  esperaRevisarMs: number;
  // Luminancia media 0–255 dentro del óvalo por debajo de la cual no se dispara.
  brilloMinimo: number;
  // Encaje en la guía (geometria.ts): ancho de la zona alrededor del centro ideal de la cara, de
  // frente y, a lo ancho, de lado (a 35° la cara está más centrada que a 90°).
  zonaCentral: number;
  zonaCentralLado: number;
  // Alto del rostro respecto al alto de la vista: fuera de este rango, muy lejos o muy cerca.
  tamanoMinimo: number;
  tamanoMaximo: number;
  // Margen sobre la cara para el cabello (proporcional a su alto), parte del recuadro que puede
  // salirse por un costado y espacio tras la cara para la nuca.
  margenCabello: number;
  toleranciaCostado: number;
  espacioNuca: number;
  // Solo de frente: inclinación máxima de la cabeza (grados, valor absoluto de `roll`).
  inclinacionMaxima: number;
  // Foto de lado en selfie, a medio lado (ver `esMedioLado`, D-136): rango del giro, espacio para la
  // nuca, margen a lo alto respecto al rostro ideal (hacia cada lado) y tiempo de estabilidad. El
  // resto del encuadre es el de la silueta, igual que con la trasera.
  selfieGiroMinimo: number;
  selfieGiroMaximo: number;
  selfieNuca: number;
  selfieAlto: number;
  selfieEstableMs: number;
}

function valoresIniciales(): ConfigEscaneo {
  return {
    frente: { giroMaximo: 10 },
    perfil: { giroMinimo: 35 },
    saltoMaximoYaw: 4,
    estableMs: 600,
    esperaRevisarMs: 10_000,
    brilloMinimo: 70,
    zonaCentral: 0.3,
    zonaCentralLado: 0.4,
    tamanoMinimo: 0.35,
    tamanoMaximo: 0.6,
    margenCabello: 0.35,
    toleranciaCostado: 0.1,
    espacioNuca: 0.08,
    inclinacionMaxima: 12,
    selfieGiroMinimo: 25,
    selfieGiroMaximo: 60,
    selfieNuca: 0.04,
    selfieAlto: 0.2,
    selfieEstableMs: 400,
  };
}

// Umbrales vigentes. Solo en builds de desarrollo el panel puede cambiarlos (`ajustarUmbral`).
export const CONFIG_ESCANEO: ConfigEscaneo = valoresIniciales();

export type UmbralAjustable =
  | 'frenteGiroMaximo'
  | 'perfilGiroMinimo'
  | 'saltoMaximoYaw'
  | 'estableMs'
  | 'brilloMinimo'
  | 'zonaCentral'
  | 'zonaCentralLado'
  | 'tamanoMinimo'
  | 'tamanoMaximo'
  | 'margenCabello'
  | 'toleranciaCostado'
  | 'espacioNuca'
  | 'inclinacionMaxima'
  | 'selfieGiroMinimo'
  | 'selfieGiroMaximo'
  | 'selfieNuca'
  | 'selfieAlto'
  | 'selfieEstableMs';

export const UMBRALES_AJUSTABLES: Record<
  UmbralAjustable,
  { nombre: string; paso: number; unidad: string }
> = {
  frenteGiroMaximo: { nombre: 'Frente <', paso: 1, unidad: '°' },
  perfilGiroMinimo: { nombre: 'Trasera lado desde', paso: 1, unidad: '°' },
  saltoMaximoYaw: { nombre: 'Salto máx.', paso: 1, unidad: '°' },
  estableMs: { nombre: 'Estable', paso: 100, unidad: ' ms' },
  brilloMinimo: { nombre: 'Brillo mín.', paso: 5, unidad: '' },
  zonaCentral: { nombre: 'Zona frente', paso: 0.05, unidad: '' },
  zonaCentralLado: { nombre: 'Zona lado', paso: 0.05, unidad: '' },
  tamanoMinimo: { nombre: 'Tamaño mín.', paso: 0.05, unidad: '' },
  tamanoMaximo: { nombre: 'Tamaño máx.', paso: 0.05, unidad: '' },
  margenCabello: { nombre: 'Cabello', paso: 0.05, unidad: '' },
  toleranciaCostado: { nombre: 'Costado', paso: 0.05, unidad: '' },
  espacioNuca: { nombre: 'Trasera nuca', paso: 0.02, unidad: '' },
  inclinacionMaxima: { nombre: 'Inclinación máx.', paso: 1, unidad: '°' },
  selfieGiroMinimo: { nombre: 'Selfie lado desde', paso: 1, unidad: '°' },
  selfieGiroMaximo: { nombre: 'Selfie lado hasta', paso: 1, unidad: '°' },
  selfieNuca: { nombre: 'Selfie nuca', paso: 0.02, unidad: '' },
  selfieAlto: { nombre: 'Selfie alto ±', paso: 0.05, unidad: '' },
  selfieEstableMs: { nombre: 'Selfie estable', paso: 100, unidad: ' ms' },
};

export function leerUmbral(clave: UmbralAjustable): number {
  switch (clave) {
    case 'frenteGiroMaximo':
      return CONFIG_ESCANEO.frente.giroMaximo;
    case 'perfilGiroMinimo':
      return CONFIG_ESCANEO.perfil.giroMinimo;
    default:
      return CONFIG_ESCANEO[clave];
  }
}

// Solo desarrollo: sube o baja un umbral (nunca por debajo de 0). En producción no hace nada.
export function ajustarUmbral(clave: UmbralAjustable, pasos: number): void {
  if (!__DEV__) return;
  // Se redondea a 2 decimales para que 0,65 + 0,05 no dé 0,7000000000000001.
  const valor = Math.max(
    0,
    Math.round((leerUmbral(clave) + pasos * UMBRALES_AJUSTABLES[clave].paso) * 100) / 100,
  );
  switch (clave) {
    case 'frenteGiroMaximo':
      CONFIG_ESCANEO.frente.giroMaximo = valor;
      break;
    case 'perfilGiroMinimo':
      CONFIG_ESCANEO.perfil.giroMinimo = valor;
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

// D-136: si en el teléfono la silueta de la selfie mira al lado contrario, se invierte aquí (con el
// botón del panel de desarrollo para probarlo; este valor inicial para dejarlo fijo).
export const CALIBRACION_LADO = { invertirSelfie: false };

export function invertirSiluetaSelfie(invertir: boolean): void {
  if (!__DEV__) return;
  CALIBRACION_LADO.invertirSelfie = invertir;
}

// Por debajo de este giro (grados) todavía no se sabe hacia qué lado gira.
export const GIRO_PARA_SABER_LADO = 8;
// Lecturas seguidas hacia el otro lado antes de voltear la silueta (y su centro), para que no
// parpadee si el giro vacila.
export const LECTURAS_PARA_VOLTEAR = 3;

// Desvío mínimo de la nariz respecto al centro de la cara (fracción del ancho de la cara) para
// fiarse de ella: con 8° de giro ya pasa de 0,06.
export const DESVIO_NARIZ_MINIMO = 0.04;

// Lado de la PANTALLA hacia donde mira la nariz. Si el detector entrega la nariz y esta se desvía
// con claridad, manda ella (no depende del signo del yaw ni de la cámara); si no, se usa el yaw,
// cuyo signo es el contrario con la trasera.
export function ladoDeGiro(
  yaw: number,
  trasera: boolean,
  narizDesvio: number | null = null,
): LadoPerfil | null {
  if (Math.abs(yaw) < GIRO_PARA_SABER_LADO) return null;
  let izquierda: boolean;
  if (narizDesvio !== null && Math.abs(narizDesvio) >= DESVIO_NARIZ_MINIMO) {
    izquierda = narizDesvio < 0;
  } else {
    izquierda = yaw * SIGNO_YAW_IZQUIERDA * (trasera ? -1 : 1) > 0;
  }
  if (!trasera && CALIBRACION_LADO.invertirSelfie) izquierda = !izquierda;
  return izquierda ? 'izquierda' : 'derecha';
}

export interface LecturaEscaneo {
  // Cuántos rostros ve el detector; solo uno vale.
  rostros: number;
  yaw: number | null;
  // Centro y alto del rostro como fracción del cuadro (0–1), ya en coordenadas del visor.
  centroX: number | null;
  centroY: number | null;
  tamano: number | null;
  // Ancho del recuadro de la cara en la vista (fracción) e inclinación de la cabeza (`roll`, grados).
  anchoCara?: number | null;
  inclinacion?: number | null;
  // Desvío de la nariz respecto al centro de la cara (fracción del ancho; negativo = izquierda de la
  // pantalla); null o ausente si el detector no la entrega.
  narizDesvio?: number | null;
  // Luminancia media 0–255 dentro del óvalo; null si aún no hay medición.
  brillo: number | null;
  // Respaldo con ISO y exposición cuando no hay brillo medido.
  luzRespaldo: 'suficiente' | 'baja' | null;
}

export interface EstadoEscaneo {
  pose: PoseEscaneo;
  // Se escanea con la cámara trasera: el yaw no va en espejo.
  trasera: boolean;
  // Marca de tiempo en que empezó esta pose (para «Revisar mis fotos» a los 10 s).
  desde: number;
  // Desde cuándo se cumplen seguidas todas las condiciones; null si no se cumplen.
  cumpleDesde: number | null;
  ultimoYaw: number | null;
  // Último giro (valor absoluto, grados) con cara visible y cuándo; si la cara se pierde justo después de
  // un giro grande, se pide girar un poco menos.
  giroVisto: number | null;
  giroVistoEn: number;
  // true tras disparar: no se vuelve a disparar hasta reiniciar la pose.
  disparado: boolean;
  // Lado al que mira la silueta (null hasta saberlo) y el que está por confirmarse.
  ladoGuia: LadoPerfil | null;
  ladoCandidato: LadoPerfil | null;
  lecturasCandidato: number;
}

export type Indicacion =
  | 'sinRostro'
  | 'variosRostros'
  | 'sinLuz'
  | 'acercar'
  | 'alejar'
  | 'cabello'
  | 'centrar'
  | 'mirarFrente'
  | 'girarLado'
  | 'giraMas'
  | 'giraMenos'
  | 'enderezar'
  | 'quieto'
  | 'listo';

export interface Diagnostico {
  indicacion: Indicacion;
  // Se puede disparar ahora mismo.
  disparar: boolean;
  // Pasaron 10 s sin captura: ofrecer «Revisar mis fotos» (solo el paso de lado lo usa).
  ofrecerRevisar: boolean;
  // Avance de la estabilidad, 0–1 (para el anillo del disparador).
  progreso: number;
  // En el perfil, lado al que mira la silueta (null si aún no se sabe).
  ladoGiro: LadoPerfil | null;
}

export function estadoInicial(pose: PoseEscaneo, ahora: number, trasera = false) {
  const estado: EstadoEscaneo = {
    pose,
    trasera,
    desde: ahora,
    cumpleDesde: null,
    ultimoYaw: null,
    giroVisto: null,
    giroVistoEn: ahora,
    disparado: false,
    ladoGuia: null,
    ladoCandidato: null,
    lecturasCandidato: 0,
  };
  return estado;
}

export function hayLuz(lectura: Pick<LecturaEscaneo, 'brillo' | 'luzRespaldo'>): boolean {
  if (lectura.brillo !== null) return lectura.brillo >= CONFIG_ESCANEO.brilloMinimo;
  // Sin brillo medido, solo vale un respaldo que diga que hay luz: sin comprobación no se dispara.
  return lectura.luzRespaldo === 'suficiente';
}

// La foto de lado depende de la cámara (D-127, D-136): en selfie es de medio lado, con un giro
// acotado, porque de perfil la persona deja de ver la pantalla; con la trasera, de perfil. La guía es
// la silueta en las dos.
export function esMedioLado(pose: PoseEscaneo | 'nuca', trasera: boolean): boolean {
  return pose === 'perfil' && !trasera;
}

// Rango de giro (grados, en valor absoluto) que vale en la pose: frente de 0 a `giroMaximo` (sin
// incluirlo); de lado desde el mínimo de su cámara y, en selfie, hasta el máximo incluido (con la
// trasera `maximo` es null).
export function rangoGiro(
  pose: PoseEscaneo,
  trasera = false,
): { minimo: number; maximo: number | null } {
  if (pose === 'frente') return { minimo: 0, maximo: CONFIG_ESCANEO.frente.giroMaximo };
  return esMedioLado(pose, trasera)
    ? { minimo: CONFIG_ESCANEO.selfieGiroMinimo, maximo: CONFIG_ESCANEO.selfieGiroMaximo }
    : { minimo: CONFIG_ESCANEO.perfil.giroMinimo, maximo: null };
}

export function reglasDeEncuadre(pose: PoseEscaneo, trasera: boolean): ReglasEncuadre {
  if (!esMedioLado(pose, trasera)) return CONFIG_ESCANEO;
  return {
    ...CONFIG_ESCANEO,
    espacioNuca: CONFIG_ESCANEO.selfieNuca,
    margenAlto: CONFIG_ESCANEO.selfieAlto,
  };
}

// Cuánto tiempo (ms) tras un giro grande se atribuye a «giró demasiado» que la cara desaparezca.
export const PERDIDA_POR_GIRO_MS = 1500;

function indicacionDeYaw(pose: PoseEscaneo, trasera: boolean, yaw: number): Indicacion | null {
  const giro = Math.abs(yaw);
  if (pose === 'frente') return giro < CONFIG_ESCANEO.frente.giroMaximo ? null : 'mirarFrente';
  // Aún sin girar: «a un lado»; ya girando pero sin llegar: «un poco más».
  if (giro < rangoGiro(pose, trasera).minimo) {
    return giro >= GIRO_PARA_SABER_LADO ? 'giraMas' : 'girarLado';
  }
  return null;
}

// Grados con signo entre −180 y 180 (por si el detector entrega 350 en vez de −10).
export function inclinacionNormalizada(roll: number): number {
  return ((((roll + 180) % 360) + 360) % 360) - 180;
}

// El lado de la silueta solo cambia tras varias lecturas seguidas hacia el mismo lado.
function conLado(estado: EstadoEscaneo, lado: LadoPerfil | null): EstadoEscaneo {
  if (lado === null || lado === estado.ladoGuia) {
    return { ...estado, ladoCandidato: null, lecturasCandidato: 0 };
  }
  const lecturas = lado === estado.ladoCandidato ? estado.lecturasCandidato + 1 : 1;
  if (lecturas >= LECTURAS_PARA_VOLTEAR) {
    return { ...estado, ladoGuia: lado, ladoCandidato: null, lecturasCandidato: 0 };
  }
  return { ...estado, ladoCandidato: lado, lecturasCandidato: lecturas };
}

// Una pasada del escaneo: devuelve el estado siguiente y el diagnóstico. `ahora` en milisegundos.
export function evaluarEscaneo(
  previo: EstadoEscaneo,
  lectura: LecturaEscaneo,
  ahora: number,
): { estado: EstadoEscaneo; diagnostico: Diagnostico } {
  // Recuerda el último giro con la cara a la vista (para distinguir «giró demasiado» de «no hay cara»).
  const conGiro: EstadoEscaneo =
    lectura.rostros === 1 && lectura.yaw !== null
      ? { ...previo, giroVisto: Math.abs(lectura.yaw), giroVistoEn: ahora }
      : previo;
  const medioLado = esMedioLado(previo.pose, previo.trasera);
  const lado =
    previo.pose === 'perfil' && lectura.rostros === 1 && lectura.yaw !== null
      ? ladoDeGiro(lectura.yaw, previo.trasera, lectura.narizDesvio ?? null)
      : null;
  const estado = conLado(conGiro, lado);
  const ofrecerRevisar = ahora - estado.desde >= CONFIG_ESCANEO.esperaRevisarMs;
  const ladoGiro = estado.ladoGuia;
  const sinCumplir = (indicacion: Indicacion) => ({
    estado: { ...estado, cumpleDesde: null, ultimoYaw: lectura.yaw },
    diagnostico: { indicacion, disparar: false, ofrecerRevisar, progreso: 0, ladoGiro },
  });

  if (estado.disparado) {
    return {
      estado,
      diagnostico: {
        indicacion: 'listo',
        disparar: false,
        ofrecerRevisar: false,
        progreso: 1,
        ladoGiro,
      },
    };
  }
  // La luz va primero: el detector encuentra el rostro a oscuras, pero la foto no sirve.
  if (!hayLuz(lectura)) return sinCumplir('sinLuz');
  if (lectura.rostros === 0) {
    // De perfil, perder la cara justo tras un giro grande es haber girado demasiado.
    const giroDemasiado =
      estado.pose === 'perfil' &&
      estado.giroVisto !== null &&
      estado.giroVisto >= rangoGiro(estado.pose, estado.trasera).minimo &&
      ahora - estado.giroVistoEn <= PERDIDA_POR_GIRO_MS;
    return sinCumplir(giroDemasiado ? 'giraMenos' : 'sinRostro');
  }
  if (lectura.rostros > 1) return sinCumplir('variosRostros');

  const { yaw, centroX, centroY, tamano } = lectura;
  if (yaw === null || centroX === null || centroY === null || tamano === null) {
    return sinCumplir('sinRostro');
  }
  // D-136: un giro de más se dice antes que cualquier aviso de encuadre.
  const { maximo } = rangoGiro(estado.pose, estado.trasera);
  if (estado.pose === 'perfil' && maximo !== null && Math.abs(yaw) > maximo) {
    return sinCumplir('giraMenos');
  }
  if (tamano < CONFIG_ESCANEO.tamanoMinimo) return sinCumplir('acercar');
  if (tamano > CONFIG_ESCANEO.tamanoMaximo) return sinCumplir('alejar');
  // La cara dentro de la guía y de la foto (geometria.ts). De lado valen las reglas de la silueta en
  // las dos cámaras; la selfie es algo más tolerante a lo alto y con la nuca (D-136).
  const falla = fallaDeEncuadre(
    { cx: centroX, cy: centroY, alto: tamano, ancho: lectura.anchoCara ?? null },
    estado.pose,
    estado.ladoGuia,
    reglasDeEncuadre(estado.pose, estado.trasera),
  );
  if (falla) return sinCumplir(falla);
  const deYaw = indicacionDeYaw(estado.pose, estado.trasera, yaw);
  if (deYaw) return sinCumplir(deYaw);
  const roll = lectura.inclinacion ?? null;
  if (
    estado.pose === 'frente' &&
    roll !== null &&
    Math.abs(inclinacionNormalizada(roll)) > CONFIG_ESCANEO.inclinacionMaxima
  ) {
    return sinCumplir('enderezar');
  }

  // Todo en su sitio: falta que se mantenga quieto el tiempo pedido.
  const salto = estado.ultimoYaw === null ? 0 : Math.abs(yaw - estado.ultimoYaw);
  if (salto > CONFIG_ESCANEO.saltoMaximoYaw) return sinCumplir('quieto');

  const cumpleDesde = estado.cumpleDesde ?? ahora;
  const transcurrido = ahora - cumpleDesde;
  const estableMs = medioLado ? CONFIG_ESCANEO.selfieEstableMs : CONFIG_ESCANEO.estableMs;
  const disparar = transcurrido >= estableMs;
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
      ofrecerRevisar: disparar ? false : ofrecerRevisar,
      progreso: Math.min(1, transcurrido / estableMs),
      ladoGiro,
    },
  };
}

// Pasa a otra pose (o repite la actual): el reloj de los 10 s y la estabilidad empiezan de cero.
export function reiniciarPose(
  estado: EstadoEscaneo,
  pose: PoseEscaneo,
  ahora: number,
): EstadoEscaneo {
  return estadoInicial(pose, ahora, estado.trasera);
}

// Pasa de la caja cruda del detector (en el sistema del cuadro) a la vista previa: centro y alto como
// fracción de la vista, con orientación, espejo y recorte `cover` (ver vista.ts).
export function lecturaDeRostro(
  caja: CajaPixeles,
  cuadro: CuadroRostro,
): Pick<LecturaEscaneo, 'centroX' | 'centroY' | 'tamano'> {
  const enVista = cajaAVista(caja, cuadro);
  if (!enVista) return { centroX: null, centroY: null, tamano: null };
  return { ...centroDeCaja(enVista), tamano: enVista.alto };
}
