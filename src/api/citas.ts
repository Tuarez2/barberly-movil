// Citas del cliente (RES-05 a RES-07, T3.8). POST /citas con claveIdempotencia (D2): repetir la
// misma clave no crea otra cita, así un doble toque o un reintento tras un corte de red son seguros.
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { claveBarberia } from './barberias';
import { ErrorApi, pedir } from './cliente';
import type { Cita, EntradaCrearCita } from './contrato';

export const CLAVE_CITAS = ['citas'] as const;

export function claveCita(id: string) {
  return [...CLAVE_CITAS, id] as const;
}

export async function crearCita(entrada: EntradaCrearCita): Promise<Cita> {
  const { datos } = await pedir<Cita>('/citas', {
    metodo: 'POST',
    cuerpo: entrada,
    autenticado: true,
  });
  return datos;
}

// La cita recién creada, tal como la dejó useCrearCita en la caché. GET /citas/:id no existe hasta
// E2.D: si no está (por ejemplo, al abrir el éxito desde un enlace), da undefined y no se pide nada.
// Se congela al montar para que la limpieza de la caché no la quite de una pantalla ya abierta.
export function useCitaEnCache(id: string): Cita | undefined {
  const clienteConsultas = useQueryClient();
  const [cita] = useState(() => clienteConsultas.getQueryData<Cita>(claveCita(id)));
  return cita;
}

// Rechazos de negocio de POST /citas: la cita no se creó y repetir no sirve (el resumen ofrece
// otra hora, otro servicio o barbero, o volver). Los demás (red, INTERNO) se reintentan con la
// misma clave.
export const CODIGOS_RECHAZO = new Set([
  'HORARIO_OCUPADO',
  'HORARIO_PASADO',
  'ANTICIPACION_INSUFICIENTE',
  'FECHA_DEMASIADO_LEJANA',
  'FUERA_DE_HORARIO',
  'BARBERO_NO_DISPONIBLE',
  'CRUCE_DEL_CLIENTE',
  'LIMITE_DE_CITAS',
  'RECURSO_INACTIVO',
  'SERVICIO_NO_OFRECIDO',
  'NO_ENCONTRADO',
]);

export function useCrearCita() {
  const clienteConsultas = useQueryClient();
  const invalidarDisponibilidad = (barberiaId: string) =>
    clienteConsultas.invalidateQueries({
      queryKey: [...claveBarberia(barberiaId), 'disponibilidad'],
    });

  return useMutation({
    mutationFn: crearCita,
    // Sin await: la recarga de la disponibilidad no debe demorar la navegación.
    onSuccess: (cita, entrada) => {
      clienteConsultas.setQueryData(claveCita(cita.id), cita);
      // No se invalida ['citas'] entero: la cita recién guardada se refrescaría sin necesidad.
      void invalidarDisponibilidad(entrada.barberiaId);
      void clienteConsultas.invalidateQueries({ queryKey: [...CLAVE_CITAS, 'mias'] });
    },
    onError: (error, entrada) => {
      // El horario ya no está libre (u otra regla cambió): la disponibilidad guardada no sirve.
      if (error instanceof ErrorApi && CODIGOS_RECHAZO.has(error.codigo)) {
        void invalidarDisponibilidad(entrada.barberiaId);
      }
    },
  });
}
