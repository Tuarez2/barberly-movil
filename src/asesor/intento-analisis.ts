// D-129: un intento de analisis a la vez, con su cancelacion y su limite de 45 s desde que se toca
// «Analizar». Es el dueño de las fotos originales desde el envio (RN-27); las copias comprimidas
// las borra el propio envio.
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import {
  borrarTemporales,
  type ControlIntento,
  type EnvioAnalisis,
  type FotosAsesor,
  POSES_ASESOR,
} from '@/api/asesor';
import { falloDe, type FalloAnalisis } from '@/asesor/error-analisis';

export const LIMITE_ANALISIS_MS = 45_000;

class Intento implements ControlIntento {
  private readonly control = new AbortController();
  private readonly limite = Date.now() + LIMITE_ANALISIS_MS;
  private readonly temporizador: ReturnType<typeof setTimeout>;
  private readonly alVencer: () => void;
  private respondido = false;

  constructor(alVencer: () => void) {
    this.alVencer = alVencer;
    this.temporizador = setTimeout(() => this.vencer(), LIMITE_ANALISIS_MS);
  }

  get senal(): AbortSignal {
    return this.control.signal;
  }

  // Android detiene los temporizadores en segundo plano: el limite se comprueba tambien con el reloj.
  vigente = (): boolean => {
    if (!this.respondido && Date.now() >= this.limite) this.vencer();
    return !this.control.signal.aborted;
  };

  descartar(): void {
    clearTimeout(this.temporizador);
    this.control.abort();
  }

  // Con la respuesta en la mano el límite deja de correr.
  terminar(): void {
    this.respondido = true;
    clearTimeout(this.temporizador);
  }

  get terminado(): boolean {
    return this.respondido;
  }

  private vencer(): void {
    if (this.control.signal.aborted) return;
    this.descartar();
    this.alVencer();
  }
}

export type FaseAnalisis =
  | { tipo: 'libre' }
  // `enviada`: copia comprimida de frente que ya va camino de la API. `listo`: hay respuesta y se
  // muestran los pasos completos. `abiertos`: ya se abrieron los resultados encima. `sinFoto`: los
  // resultados esperan a que vuelva el foco y la foto ya no se pinta (RN-27).
  | {
      tipo: 'analizando';
      fotos: FotosAsesor;
      enviada: string | null;
      listo: boolean;
      abiertos: boolean;
      sinFoto: boolean;
    }
  // Error con salida. `fotos` es null cuando ya no se puede reintentar con las mismas.
  | { tipo: 'fallo'; fallo: FalloAnalisis; fotos: FotosAsesor | null };

const LIBRE: FaseAnalisis = { tipo: 'libre' };

interface OpcionesEnvio<D> {
  consultar: (envio: EnvioAnalisis) => Promise<D>;
  // Milisegundos con los pasos completos a la vista antes de `alResponder`.
  pausa: (datos: D) => number;
  // Devuelve true si abre resultados (ahora o al volver): la pantalla se queda hasta `soltar`.
  alResponder: (datos: D) => boolean;
  // Tambien al vencer los 45 s, sin error.
  alFallar: (error?: unknown) => void;
}

export function useIntentoAnalisis() {
  const [fase, setFase] = useState<FaseAnalisis>(LIBRE);
  const actual = useRef<Intento | null>(null);
  const originales = useRef<string[]>([]);
  const enPausa = useRef<ReturnType<typeof setTimeout>>(undefined);

  const borrarOriginales = useCallback(() => {
    borrarTemporales(originales.current);
    originales.current = [];
  }, []);

  const enFallo = useRef(false);

  // Cancela el intento en curso, si lo hay, cierra el error y borra las fotos.
  const descartar = useCallback(() => {
    clearTimeout(enPausa.current);
    actual.current?.descartar();
    actual.current = null;
    enFallo.current = false;
    borrarOriginales();
    setFase(LIBRE);
  }, [borrarOriginales]);

  useEffect(
    () => () => {
      clearTimeout(enPausa.current);
      actual.current?.descartar();
      actual.current = null;
      borrarOriginales();
    },
    [borrarOriginales],
  );

  const marcarAbiertos = useCallback(
    () =>
      setFase((previa) => (previa.tipo === 'analizando' ? { ...previa, abiertos: true } : previa)),
    [],
  );
  const quitarFoto = useCallback(
    () =>
      setFase((previa) => (previa.tipo === 'analizando' ? { ...previa, sinFoto: true } : previa)),
    [],
  );
  // Deja la pantalla de analisis una vez abiertos los resultados. Antes de eso no hace nada.
  const soltar = useCallback(
    () => setFase((previa) => (previa.tipo === 'analizando' && previa.abiertos ? LIBRE : previa)),
    [],
  );

  // En segundo plano el analisis sigue; al volver se comprueba el limite. En la pantalla de error,
  // pasar a segundo plano borra las fotos (RN-27).
  useEffect(() => {
    const suscripcion = AppState.addEventListener('change', (estado) => {
      if (estado === 'active') actual.current?.vigente();
      // Android detiene el segundo de espera: la foto pintada no espera a la vuelta (RN-27).
      if (estado === 'background') soltar();
      // Con la respuesta ya recibida no se reintenta: las originales no esperan a que acabe la pausa.
      if (estado === 'background' && actual.current?.terminado) borrarOriginales();
      if (estado === 'background' && enFallo.current) {
        borrarOriginales();
        setFase((previa) => (previa.tipo === 'fallo' ? { ...previa, fotos: null } : previa));
      }
    });
    return () => suscripcion.remove();
  }, [borrarOriginales, soltar]);

  // Muestra el error. Las fotos se conservan para reintentar, salvo con el tope de intentos o si la
  // app ya esta en segundo plano.
  const fallar = (fotos: FotosAsesor, fallo: FalloAnalisis) => {
    const conservar = fallo.causa !== 'tope' && AppState.currentState !== 'background';
    if (!conservar) borrarOriginales();
    enFallo.current = true;
    setFase({ tipo: 'fallo', fallo, fotos: conservar ? fotos : null });
  };

  const enCurso = useCallback(() => actual.current !== null, []);
  // Hay algo que descartar: un análisis sin respuesta o un error a la vista. Con la respuesta ya
  // recibida (el análisis cuenta) no hay nada que cancelar.
  const cancelable = useCallback(
    () => enFallo.current || (actual.current !== null && !actual.current.terminado),
    [],
  );

  // Un segundo toque con un intento en curso no hace nada.
  const enviar = <D>(
    fotos: FotosAsesor,
    { consultar, pausa, alResponder, alFallar }: OpcionesEnvio<D>,
  ) => {
    if (actual.current) return;
    const intento = new Intento(() => {
      actual.current = null;
      fallar(fotos, { causa: 'tiempo' });
      alFallar();
    });
    actual.current = intento;
    enFallo.current = false;
    originales.current = POSES_ASESOR.flatMap((pose) => fotos[pose] ?? []);
    const analizando = {
      tipo: 'analizando',
      fotos,
      enviada: null,
      listo: false,
      abiertos: false,
      sinFoto: false,
    } as const;
    setFase(analizando);
    let enviada: string | null = null;
    // La respuesta de un intento cancelado, vencido o anterior se ignora por completo.
    const esElActual = () => actual.current === intento && intento.vigente();
    const cerrar = () => {
      intento.terminar();
      actual.current = null;
      borrarOriginales();
    };
    const alEnviar = (frente: string) => {
      if (actual.current !== intento) return;
      enviada = frente;
      setFase({ ...analizando, enviada });
    };
    void consultar({ fotos, intento, alEnviar }).then(
      (datos) => {
        if (!esElActual()) return;
        intento.terminar();
        const completa = { ...analizando, enviada, listo: true };
        const terminar = () => {
          cerrar();
          // Antes de `alResponder`, que marca los resultados como abiertos.
          setFase(completa);
          if (!alResponder(datos)) setFase(LIBRE);
        };
        const espera = pausa(datos);
        if (espera <= 0) {
          terminar();
          return;
        }
        setFase(completa);
        enPausa.current = setTimeout(terminar, espera);
      },
      (error: unknown) => {
        if (!esElActual()) return;
        const fallo = falloDe(error);
        if (fallo) {
          intento.terminar();
          actual.current = null;
          fallar(fotos, fallo);
        } else {
          cerrar();
          setFase(LIBRE);
        }
        alFallar(error);
      },
    );
  };

  return { fase, enviar, descartar, enCurso, cancelable, marcarAbiertos, quitarFoto, soltar };
}
