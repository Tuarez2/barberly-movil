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

  constructor(alVencer: () => void) {
    this.alVencer = alVencer;
    this.temporizador = setTimeout(() => this.vencer(), LIMITE_ANALISIS_MS);
  }

  get senal(): AbortSignal {
    return this.control.signal;
  }

  // Android detiene los temporizadores en segundo plano: el limite se comprueba tambien con el reloj.
  vigente = (): boolean => {
    if (Date.now() >= this.limite) this.vencer();
    return !this.control.signal.aborted;
  };

  descartar(): void {
    clearTimeout(this.temporizador);
    this.control.abort();
  }

  terminar(): void {
    clearTimeout(this.temporizador);
  }

  private vencer(): void {
    if (this.control.signal.aborted) return;
    this.descartar();
    this.alVencer();
  }
}

export type FaseAnalisis =
  { tipo: 'libre' } | { tipo: 'analizando'; fotos: FotosAsesor } | { tipo: 'vencido' };

const LIBRE: FaseAnalisis = { tipo: 'libre' };

interface OpcionesEnvio<D> {
  consultar: (envio: EnvioAnalisis) => Promise<D>;
  alResponder: (datos: D) => void;
  alFallar: (error: unknown) => void;
}

export function useIntentoAnalisis() {
  const [fase, setFase] = useState<FaseAnalisis>(LIBRE);
  const actual = useRef<Intento | null>(null);
  const originales = useRef<string[]>([]);

  const borrarOriginales = useCallback(() => {
    borrarTemporales(originales.current);
    originales.current = [];
  }, []);

  // Cancela el intento en curso, si lo hay, y borra sus fotos.
  const descartar = useCallback(() => {
    actual.current?.descartar();
    actual.current = null;
    borrarOriginales();
    setFase(LIBRE);
  }, [borrarOriginales]);

  useEffect(
    () => () => {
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

  // Un segundo toque con un intento en curso no hace nada.
  const enviar = <D>(
    fotos: FotosAsesor,
    { consultar, alResponder, alFallar }: OpcionesEnvio<D>,
  ) => {
    if (actual.current) return;
    const intento = new Intento(() => {
      actual.current = null;
      borrarOriginales();
      setFase({ tipo: 'vencido' });
    });
    actual.current = intento;
    originales.current = POSES_ASESOR.flatMap((pose) => fotos[pose] ?? []);
    setFase({ tipo: 'analizando', fotos });
    // La respuesta de un intento cancelado, vencido o anterior se ignora por completo.
    const esElActual = () => actual.current === intento && intento.vigente();
    const cerrar = () => {
      intento.terminar();
      actual.current = null;
      borrarOriginales();
      setFase(LIBRE);
    };
    void consultar({ fotos, intento }).then(
      (datos) => {
        if (!esElActual()) return;
        cerrar();
        alResponder(datos);
      },
      (error: unknown) => {
        if (!esElActual()) return;
        cerrar();
        alFallar(error);
      },
    );
  };

  return { fase, enviar, descartar, enCurso };
}
