// "Reservar de nuevo" / "Reservar otra vez" (RES-07 a RES-10, D-59): lo comparten el Historial de
// Mis citas y el Detalle de cita. Antes de abrir Reserva 3 Fecha y hora comprueba que la barbería
// siga visible y que el servicio y el barbero de la cita sigan disponibles, con GET /barberias/:id,
// /servicios y /barberos; si la caché de TanStack Query ya los tiene no se piden otra vez. Si algo
// cambió, abre el paso que corresponde con un aviso. La fecha nunca se preselecciona.
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';

import {
  claveBarberia,
  claveBarberos,
  claveServicios,
  listarBarberosBarberia,
  listarServiciosBarberia,
  obtenerBarberia,
} from '@/api/barberias';
import { ErrorApi } from '@/api/cliente';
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

export function useReservarDeNuevo() {
  const router = useRouter();
  const clienteConsultas = useQueryClient();
  // Un ref y no solo el estado: dos toques en el mismo fotograma ven el mismo estado.
  const enCurso = useRef(false);
  const [cargandoId, setCargandoId] = useState<string | null>(null);
  const [mensaje, setMensaje] = useState<string | null>(null);

  const reservar = async (cita: CitaParaReservar) => {
    if (enCurso.current) return;
    enCurso.current = true;
    setCargandoId(cita.id ?? cita.barberia.id);
    setMensaje(null);
    const barberiaId = cita.barberia.id;
    try {
      // ensureQueryData devuelve lo que ya está en la caché y solo pide lo que falta.
      await clienteConsultas.ensureQueryData({
        queryKey: claveBarberia(barberiaId),
        queryFn: () => obtenerBarberia(barberiaId),
      });
      const [servicios, barberos] = await Promise.all([
        clienteConsultas.ensureQueryData({
          queryKey: claveServicios(barberiaId),
          queryFn: () => listarServiciosBarberia(barberiaId),
        }),
        clienteConsultas.ensureQueryData({
          queryKey: claveBarberos(barberiaId),
          queryFn: () => listarBarberosBarberia(barberiaId),
        }),
      ]);
      const base = { barberiaId, servicioId: null, barberoId: null };
      if (!servicios.some((servicio) => servicio.id === cita.servicio.id)) {
        router.push(rutaPaso('servicio', base, 'servicio-no-disponible'));
        return;
      }
      const conServicio = { ...base, servicioId: cita.servicio.id };
      const barbero = barberos.find((b) => b.id === cita.barbero.id);
      if (!barbero?.servicios.includes(cita.servicio.id)) {
        router.push(rutaPaso('barbero', conServicio, 'barbero-no-disponible'));
        return;
      }
      router.push(rutaPaso('fecha-hora', { ...conServicio, barberoId: barbero.id }));
    } catch (error) {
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
