// Lógica pura del escaneo guiado (D-103, IA-02, RN-27): decide, a partir de números (rostro, yaw,
// posición, brillo y tiempo), si se puede disparar y qué indicación mostrar. No toca la cámara ni
// guarda nada: lo que entra son lecturas y lo que sale es un diagnóstico, así que se prueba con
// datos simulados. Los umbrales son iniciales y se ajustan en el teléfono (D-103).
import { type CajaPixeles, cajaAVista, centroDeCaja, type CuadroRostro } from './vista';

export type PoseEscaneo = 'frente' | 'perfil';

// Lado hacia el que gira la persona en el perfil tres cuartos (D-103): vale cualquiera de los dos, el
// que gire primero. El signo del yaw de ML Kit depende de la cámara frontal espejada: se calibra con
// el panel de desarrollo (SIGNO_YAW_IZQUIERDA).
export type LadoPerfil = 'izquierda' | 'derecha';

export interface ConfigEscaneo {
  // Frente: el giro debe ser menor que este valor (grados), para no aceptar una cara girada.
  frente: { giroMaximo: number };
  // Perfil: el giro, hacia cualquiera de los dos lados, debe ser de al menos este valor (grados);
  // no hay tope: vale mientras el detector siga encontrando la cara (T10.83).
  perfil: { giroMinimo: number };
  // Cuántos grados puede moverse el yaw entre dos lecturas y seguir contando como «estable».
  saltoMaximoYaw: number;
  // Tiempo que las condiciones deben cumplirse seguidas antes de disparar.
  estableMs: number;
  // Sin captura en este tiempo se ofrece «Tomar las fotos manualmente» (plan B).
  esperaManualMs: number;
  // Luminancia media 0–255 dentro del óvalo por debajo de la cual no se dispara.
  brilloMinimo: number;
  // Zona central de la vista previa donde debe caer el centro del rostro (fracción del ancho y del
  // alto, 0–1): 0,65 = el 65 % central. No hace falta encajar en una guía fija.
  zonaCentral: number;
  // Alto del rostro respecto al alto de la vista: fuera de este rango, muy lejos o muy cerca.
  tamanoMinimo: number;
  tamanoMaximo: number;
}

function valoresIniciales(): ConfigEscaneo {
  return {
    frente: { giroMaximo: 10 },
    perfil: { giroMinimo: 20 },
    saltoMaximoYaw: 4,
    estableMs: 600,
    esperaManualMs: 20_000,
    brilloMinimo: 70,
    zonaCentral: 0.65,
    tamanoMinimo: 0.25,
    tamanoMaximo: 0.8,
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
  | 'tamanoMinimo'
  | 'tamanoMaximo';

export const UMBRALES_AJUSTABLES: Record<
  UmbralAjustable,
  { nombre: string; paso: number; unidad: string }
> = {
  frenteGiroMaximo: { nombre: 'Frente <', paso: 1, unidad: '°' },
  perfilGiroMinimo: { nombre: 'Perfil desde', paso: 1, unidad: '°' },
  saltoMaximoYaw: { nombre: 'Salto máx.', paso: 1, unidad: '°' },
  estableMs: { nombre: 'Estable', paso: 100, unidad: ' ms' },
  brilloMinimo: { nombre: 'Brillo mín.', paso: 5, unidad: '' },
  zonaCentral: { nombre: 'Zona central', paso: 0.05, unidad: '' },
  tamanoMinimo: { nombre: 'Tamaño mín.', paso: 0.05, unidad: '' },
  tamanoMaximo: { nombre: 'Tamaño máx.', paso: 0.05, unidad: '' },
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

// Por debajo de este giro (grados) todavía no se sabe hacia qué lado gira (y no se muestra flecha).
export const GIRO_PARA_SABER_LADO = 8;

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
  if (narizDesvio !== null && Math.abs(narizDesvio) >= DESVIO_NARIZ_MINIMO) {
    return narizDesvio < 0 ? 'izquierda' : 'derecha';
  }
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
  // Marca de tiempo en que empezó esta pose (para el plan B de 20 s).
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
  | 'giraMas'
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
    giroVisto: null,
    giroVistoEn: ahora,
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
// incluirlo), perfil desde `giroMinimo` sin tope (`maximo` es null).
export function rangoGiro(pose: PoseEscaneo): { minimo: number; maximo: number | null } {
  if (pose === 'frente') return { minimo: 0, maximo: CONFIG_ESCANEO.frente.giroMaximo };
  return { minimo: CONFIG_ESCANEO.perfil.giroMinimo, maximo: null };
}

// Cuánto tiempo (ms) tras un giro grande se atribuye a «giró demasiado» que la cara desaparezca.
export const PERDIDA_POR_GIRO_MS = 1500;

function indicacionDeYaw(pose: PoseEscaneo, yaw: number): Indicacion | null {
  const giro = Math.abs(yaw);
  if (pose === 'frente') return giro < CONFIG_ESCANEO.frente.giroMaximo ? null : 'mirarFrente';
  // Aún sin girar: «a un lado»; ya girando pero sin llegar: «un poco más».
  if (giro < CONFIG_ESCANEO.perfil.giroMinimo) {
    return giro >= GIRO_PARA_SABER_LADO ? 'giraMas' : 'girarLado';
  }
  return null;
}

// Una pasada del escaneo: devuelve el estado siguiente y el diagnóstico. `ahora` en milisegundos.
export function evaluarEscaneo(
  previo: EstadoEscaneo,
  lectura: LecturaEscaneo,
  ahora: number,
): { estado: EstadoEscaneo; diagnostico: Diagnostico } {
  // Recuerda el último giro con la cara a la vista (para distinguir «giró demasiado» de «no hay cara»).
  const estado: EstadoEscaneo =
    lectura.rostros === 1 && lectura.yaw !== null
      ? { ...previo, giroVisto: Math.abs(lectura.yaw), giroVistoEn: ahora }
      : previo;
  const ofrecerManual = ahora - estado.desde >= CONFIG_ESCANEO.esperaManualMs;

  const ladoGiro =
    estado.pose === 'perfil' && lectura.yaw !== null
      ? ladoDeGiro(lectura.yaw, estado.trasera, lectura.narizDesvio ?? null)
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
  if (lectura.rostros === 0) {
    // De perfil, perder la cara justo tras un giro grande es haber girado demasiado.
    const giroDemasiado =
      estado.pose === 'perfil' &&
      estado.giroVisto !== null &&
      estado.giroVisto >= CONFIG_ESCANEO.perfil.giroMinimo &&
      ahora - estado.giroVistoEn <= PERDIDA_POR_GIRO_MS;
    return sinCumplir(giroDemasiado ? 'giraMenos' : 'sinRostro');
  }
  if (lectura.rostros > 1) return sinCumplir('variosRostros');

  const { yaw, centroX, centroY, tamano } = lectura;
  if (yaw === null || centroX === null || centroY === null || tamano === null) {
    return sinCumplir('sinRostro');
  }
  if (tamano < CONFIG_ESCANEO.tamanoMinimo) return sinCumplir('acercar');
  if (tamano > CONFIG_ESCANEO.tamanoMaximo) return sinCumplir('alejar');
  // El centro del rostro dentro de la zona central de la vista previa (no de una guía fija).
  const mitadZona = CONFIG_ESCANEO.zonaCentral / 2;
  if (Math.abs(centroX - 0.5) > mitadZona || Math.abs(centroY - 0.5) > mitadZona) {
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
