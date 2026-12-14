// Abre el destino de un aviso tocado, desde el push o la bandeja (E4B.L, D-80).
// - Avisos de bloqueo al propietario: el panel web en Feriados y cierres; sin EXPO_PUBLIC_URL_PANEL
//   muestra el aviso de que la gestión vive en el panel web (el aviso ya se marcó leído, D-84).
// - Citas: antes de navegar se pide la cita; si responde NO_ENCONTRADO, no navega y muestra un aviso
//   corto. Otros errores (sin conexión) navegan igual: la pantalla los muestra con su reintento.
import type { QueryClient } from '@tanstack/react-query';
import type { Href } from 'expo-router';

import { claveCita, claveCitaPersonal, obtenerCita, obtenerCitaPersonal } from '@/api/citas';
import { ErrorApi } from '@/api/cliente';
import { textos } from '@/textos';
import { abrirEnlacePanel } from '@/utilidades/panel-web';

import { abreElPanel, citaDeAviso, destinoDeAviso } from './push';

export const RUTA_PANEL_BLOQUEOS = '/horarios/cierres';

interface OpcionesAbrirAviso {
  clienteConsultas: QueryClient;
  navegar: (destino: Href) => void;
  avisar: (mensaje: string) => void;
}

async function citaExiste(
  clienteConsultas: QueryClient,
  citaId: string,
  comoBarbero: boolean,
): Promise<boolean> {
  try {
    if (comoBarbero) {
      await clienteConsultas.fetchQuery({
        queryKey: claveCitaPersonal(citaId),
        queryFn: () => obtenerCitaPersonal(citaId),
      });
    } else {
      await clienteConsultas.fetchQuery({
        queryKey: claveCita(citaId),
        queryFn: () => obtenerCita(citaId),
      });
    }
    return true;
  } catch (error) {
    return !(error instanceof ErrorApi && error.codigo === 'NO_ENCONTRADO');
  }
}

export async function abrirDestinoAviso(
  datos: unknown,
  comoBarbero: boolean,
  { clienteConsultas, navegar, avisar }: OpcionesAbrirAviso,
): Promise<void> {
  if (abreElPanel(datos)) {
    // T10.48 (D-84): sin EXPO_PUBLIC_URL_PANEL (o si el navegador no abre) se muestra el aviso
    // existente de que la gestión vive en el panel web, nunca silencio ni una pantalla rota.
    const abierto = await abrirEnlacePanel(RUTA_PANEL_BLOQUEOS).catch(() => false);
    if (!abierto) avisar(textos.avisoPanel);
    return;
  }
  const destino = destinoDeAviso(datos, comoBarbero);
  if (!destino) return;
  const citaId = citaDeAviso(datos, comoBarbero);
  if (citaId && !(await citaExiste(clienteConsultas, citaId, comoBarbero))) {
    avisar(textos.notificaciones.destinoNoExiste);
    return;
  }
  navegar(destino);
}
