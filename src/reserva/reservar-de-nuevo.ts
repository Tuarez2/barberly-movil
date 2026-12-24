// "Reservar de nuevo" / "Reservar otra vez" (RES-07 a RES-10, D-59): lo comparten el Historial de
// Mis citas y el Detalle de cita. Antes de abrir Reserva 3 Fecha y hora comprueba que la barbería
// siga visible y que el servicio y el barbero de la cita sigan disponibles, con GET /barberias/:id,
// /servicios y /barberos; si la caché de TanStack Query ya los tiene no se piden otra vez. Si algo
// cambió, abre el paso que corresponde con un aviso. La fecha nunca se preselecciona.
import { type QueryClient, useQueryClient } from '@tanstack/react-query';
import { type Href, useRouter } from 'expo-router';
import { useRef, useState } from 'react';

import { useFreno } from '@/utilidades/freno';
import { useSigueEnfocada } from '@/utilidades/usar-sigue-enfocada';
import {
  claveBarberia,
  claveBarberos,
  claveServicios,
  listarBarberosBarberia,
  listarServiciosBarberia,
  obtenerBarberia,
} from '@/api/barberias';
import { ErrorApi } from '@/api/cliente';
import { reintentarConRed } from '@/api/conexion';
import { textos } from '@/textos';
import { mensajeDeError } from '@/textos/errores';

import { rutaPaso } from './estado-reserva';

// Lo que hace falta de la cita (la <cita resumida> y la <cita> del detalle lo traen).
export interface CitaParaReservar {
  // Identifica la fila que muestra la carga; sin él, la barbería.
  id?: string;
  barberia: { id: string };
  servicio: { id: string };
  barbero: { id: string };
}

// D-140: un botón espera estas respuestas: sin reintento ni pausa por falta de red.
const SIN_ESPERA = { retry: false, networkMode: 'always' } as const;

// Comprueba barbería, servicio y barbero con la caché de TanStack Query (D-59) y devuelve el paso
// de reserva correspondiente. Reutilizado por el Historial, Detalle de cita y avisos TOCA_VOLVER.
export async function resolverRutaReservaDeNuevo(
  clienteConsultas: QueryClient,
  datos: { barberiaId: string; servicioId: string; barberoId: string },
): Promise<Href> {
  const { barberiaId, servicioId, barberoId } = datos;
  // ensureQueryData devuelve lo que ya está en la caché y solo pide lo que falta.
  await clienteConsultas.ensureQueryData({
    queryKey: claveBarberia(barberiaId),
    queryFn: () => obtenerBarberia(barberiaId),
    ...SIN_ESPERA,
  });
  const [servicios, barberos] = await Promise.all([
    clienteConsultas.ensureQueryData({
      queryKey: claveServicios(barberiaId),
      queryFn: () => listarServiciosBarberia(barberiaId),
      ...SIN_ESPERA,
    }),
    clienteConsultas.ensureQueryData({
      queryKey: claveBarberos(barberiaId),
      queryFn: () => listarBarberosBarberia(barberiaId),
      ...SIN_ESPERA,
    }),
  ]);
  const base = { barberiaId, servicioId: null, barberoId: null };
  if (!servicios.some((servicio) => servicio.id === servicioId)) {
    return rutaPaso('servicio', base, 'servicio-no-disponible');
  }
  const conServicio = { ...base, servicioId, sinPasoServicio: true };
  const barbero = barberos.find((b) => b.id === barberoId);
  if (!barbero?.servicios.includes(servicioId)) {
    return rutaPaso('barbero', conServicio, 'barbero-no-disponible');
  }
  return rutaPaso('fecha-hora', { ...conServicio, barberoId: barbero.id });
}

export function useReservarDeNuevo() {
  const router = useRouter();
  const frenar = useFreno();
  const vigilarFoco = useSigueEnfocada();
  const clienteConsultas = useQueryClient();
  // Un ref y no solo el estado: dos toques en el mismo fotograma ven el mismo estado.
  const enCurso = useRef(false);
  const [cargandoId, setCargandoId] = useState<string | null>(null);
  const [mensaje, setMensaje] = useState<string | null>(null);

  const reservar = async (cita: CitaParaReservar, sigueVigente?: () => boolean) => {
    if (enCurso.current) return;
    enCurso.current = true;
    setCargandoId(cita.id ?? cita.barberia.id);
    setMensaje(null);
    const sigueEnfocada = vigilarFoco();
    try {
      const ruta = await reintentarConRed(() =>
        resolverRutaReservaDeNuevo(clienteConsultas, {
          barberiaId: cita.barberia.id,
          servicioId: cita.servicio.id,
          barberoId: cita.barbero.id,
        }),
      );
      if (ruta && sigueEnfocada() && sigueVigente?.() !== false) frenar(() => router.push(ruta));
    } catch (error) {
      if (sigueVigente?.() === false) return;
      // La barbería ya no es visible (404): mensaje propio; lo demás, el aviso de siempre.
      setMensaje(
        error instanceof ErrorApi && error.http === 404
          ? textos.reserva.deNuevo.barberiaNoDisponible
          : mensajeDeError(error),
      );
    } finally {
      enCurso.current = false;
      setCargandoId(null);
    }
  };

  return { reservar, cargandoId, mensaje, limpiarMensaje: () => setMensaje(null) };
}
