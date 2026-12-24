// D-136: las instrucciones de las fotos se muestran una sola vez por cuenta en este teléfono. Solo se
// guarda que ya se vieron (nada de fotos ni datos del rostro, RN-27). La marca vive también en memoria
// para que las dos pantallas del asesor (pestaña y barbería) la compartan al instante.
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';

import { almacenSesion } from '@/api/almacen-sesion';

const vistas = new Set<string>();
const oyentes = new Set<() => void>();

function suscribir(oyente: () => void) {
  oyentes.add(oyente);
  return () => {
    oyentes.delete(oyente);
  };
}

// `vista` es null mientras se lee lo guardado.
export function useGuiaFotos(usuarioId: string | undefined): {
  vista: boolean | null;
  marcarVista: () => void;
} {
  const marcada = useSyncExternalStore(suscribir, () =>
    usuarioId ? vistas.has(usuarioId) : false,
  );
  const [leida, setLeida] = useState<{ id: string; vista: boolean } | null>(null);

  useEffect(() => {
    if (!usuarioId || marcada) return undefined;
    let vigente = true;
    void almacenSesion.guiaFotosVista(usuarioId).then((vista) => {
      if (vigente) setLeida({ id: usuarioId, vista });
    });
    return () => {
      vigente = false;
    };
  }, [marcada, usuarioId]);

  const marcarVista = useCallback(() => {
    if (!usuarioId) return;
    vistas.add(usuarioId);
    for (const oyente of oyentes) oyente();
    void almacenSesion.marcarGuiaFotosVista(usuarioId);
  }, [usuarioId]);

  return {
    vista: marcada ? true : leida && leida.id === usuarioId ? leida.vista : null,
    marcarVista,
  };
}
