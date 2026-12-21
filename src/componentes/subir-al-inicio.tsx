// Sube la lista o scroll de la pestaña activa al inicio al volver a tocarla (T8.2) y permite
// ejecutar una acción adicional (p. ej. volver a la semana actual en Semana, D-113) solo cuando
// la pestaña ya estaba enfocada. En pruebas aisladas sin NavigationContainer no registra nada.
import { useScrollToTop } from 'expo-router';
import { NavigationContext } from 'expo-router/react-navigation';
import { useContext, useEffect, useRef, type RefObject } from 'react';

interface NavegacionConTabPress {
  addListener?: (evento: string, receptor: () => void) => (() => void) | undefined;
  isFocused?: () => boolean;
}

function ConectorSubirAlInicio({ referencia }: { referencia: RefObject<unknown> }) {
  useScrollToTop(referencia as never);
  return null;
}

export function SubirAlInicio({ referencia }: { referencia: RefObject<unknown> }) {
  const navegacion = useContext(NavigationContext);
  if (!navegacion || typeof useScrollToTop !== 'function') return null;
  return <ConectorSubirAlInicio referencia={referencia} />;
}

// Escucha el evento `tabPress` que emite MarcoNavFlotante y ejecuta `alRetocar` únicamente si esta
// pantalla ya estaba enfocada antes del toque (nunca al llegar desde otra pestaña o volver de un hijo).
export function useAlRetocarPestana(alRetocar: () => void): void {
  const navegacion = useContext(NavigationContext) as NavegacionConTabPress | undefined;
  const alRetocarRef = useRef(alRetocar);

  useEffect(() => {
    alRetocarRef.current = alRetocar;
  }, [alRetocar]);

  useEffect(() => {
    if (!navegacion || typeof navegacion.addListener !== 'function') return;
    return navegacion.addListener('tabPress', () => {
      if (navegacion.isFocused?.()) alRetocarRef.current();
    });
  }, [navegacion]);
}
