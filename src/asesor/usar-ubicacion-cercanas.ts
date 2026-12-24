// La ubicación de «Dónde hacértelo» (D-135, RN-BUS-A). Con el permiso ya concedido se espera la
// posición hasta `ESPERA_UBICACION_MS` para que la lista salga ordenada; si tarda más, la lista sale
// por precio y no se mueve sola: la posición se guarda y se aplica al tocar «Ver las más cercanas».
// Sin permiso, ese botón lo pide. Las coordenadas viven solo en memoria.
import { useCallback, useEffect, useRef, useState } from 'react';

import { MENSAJES_UBICACION } from '@/explorar/mensajes-ubicacion';
import {
  type Coordenadas,
  obtenerUbicacion,
  obtenerUbicacionSiHayPermiso,
} from '@/utilidades/ubicacion';

export const ESPERA_UBICACION_MS = 1500;

export function useUbicacionCercanas() {
  const [esperando, setEsperando] = useState(true);
  const [coordenadas, setCoordenadas] = useState<Coordenadas | null>(null);
  const [pidiendo, setPidiendo] = useState(false);
  const [aviso, setAviso] = useState<string | undefined>();
  const tardia = useRef<Coordenadas | null>(null);
  const pidiendoRef = useRef(false);
  const montada = useRef(true);

  useEffect(() => {
    montada.current = true;
    let vencida = false;
    const temporizador = setTimeout(() => {
      vencida = true;
      setEsperando(false);
    }, ESPERA_UBICACION_MS);
    void obtenerUbicacionSiHayPermiso().then((resultado) => {
      if (!montada.current) return;
      clearTimeout(temporizador);
      if (resultado.estado === 'ok') {
        if (vencida) tardia.current = resultado.coordenadas;
        else setCoordenadas(resultado.coordenadas);
      }
      setEsperando(false);
    });
    return () => {
      montada.current = false;
      clearTimeout(temporizador);
    };
  }, []);

  const verCercanas = useCallback(async () => {
    if (pidiendoRef.current) return;
    setAviso(undefined);
    if (tardia.current) {
      setCoordenadas(tardia.current);
      return;
    }
    pidiendoRef.current = true;
    setPidiendo(true);
    const resultado = await obtenerUbicacion();
    pidiendoRef.current = false;
    if (!montada.current) return;
    setPidiendo(false);
    if (resultado.estado === 'ok') setCoordenadas(resultado.coordenadas);
    else setAviso(MENSAJES_UBICACION[resultado.estado]);
  }, []);

  return { esperando, coordenadas, pidiendo, aviso, verCercanas };
}
