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
  // muestran los pasos completos un momento antes de abrir los resultados.
  | { tipo: 'analizando'; fotos: FotosAsesor; enviada: string | null; listo: boolean }
  | { tipo: 'vencido' };

const LIBRE: FaseAnalisis = { tipo: 'libre' };

interface OpcionesEnvio<D> {
  consultar: (envio: EnvioAnalisis) => Promise<D>;
  // Milisegundos con los pasos completos a la vista antes de `alResponder`.
  pausa: (datos: D) => number;
  alResponder: (datos: D) => void;
  alFallar: (error: unknown) => void;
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

  // Cancela el intento en curso, si lo hay, y borra sus fotos.
  const descartar = useCallback(() => {
    clearTimeout(enPausa.current);
    actual.current?.descartar();
    actual.current = null;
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

  // En segundo plano el analisis sigue; al volver se comprueba el limite.
  useEffect(() => {
    const suscripcion = AppState.addEventListener('change', (estado) => {
      if (estado === 'active') actual.current?.vigente();
    });
    return () => suscripcion.remove();
  }, []);

  const enCurso = useCallback(() => actual.current !== null, []);
  // Con la respuesta ya recibida (el análisis cuenta) no hay nada que cancelar.
  const cancelable = useCallback(() => actual.current !== null && !actual.current.terminado, []);

  // Un segundo toque con un intento en curso no hace nada.
  const enviar = <D>(
    fotos: FotosAsesor,
    { consultar, pausa, alResponder, alFallar }: OpcionesEnvio<D>,
  ) => {
    if (actual.current) return;
    const intento = new Intento(() => {
      actual.current = null;
      borrarOriginales();
      setFase({ tipo: 'vencido' });
    });
    actual.current = intento;
    originales.current = POSES_ASESOR.flatMap((pose) => fotos[pose] ?? []);
    const analizando = { tipo: 'analizando', fotos, enviada: null, listo: false } as const;
    setFase(analizando);
    let enviada: string | null = null;
    // La respuesta de un intento cancelado, vencido o anterior se ignora por completo.
    const esElActual = () => actual.current === intento && intento.vigente();
    const cerrar = () => {
      intento.terminar();
      actual.current = null;
      borrarOriginales();
      setFase(LIBRE);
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
        const terminar = () => {
          cerrar();
          alResponder(datos);
        };
        const espera = pausa(datos);
        if (espera <= 0) {
          terminar();
          return;
        }
        setFase({ ...analizando, enviada, listo: true });
        enPausa.current = setTimeout(terminar, espera);
      },
      (error: unknown) => {
        if (!esElActual()) return;
        cerrar();
        alFallar(error);
      },
    );
  };

  return { fase, enviar, descartar, enCurso, cancelable };
}
