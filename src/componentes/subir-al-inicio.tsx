// Sube la lista o scroll de la pestaña activa al inicio al volver a tocarla (T8.2).
// En pruebas unitarias aisladas sin NavigationContainer no registra nada para no fallar.
import { useScrollToTop } from 'expo-router';
import { NavigationContext } from 'expo-router/react-navigation';
import { useContext, type RefObject } from 'react';

function ConectorSubirAlInicio({ referencia }: { referencia: RefObject<unknown> }) {
  useScrollToTop(referencia as never);
  return null;
}

export function SubirAlInicio({ referencia }: { referencia: RefObject<unknown> }) {
  const navegacion = useContext(NavigationContext);
  if (!navegacion || typeof useScrollToTop !== 'function') return null;
  return <ConectorSubirAlInicio referencia={referencia} />;
}
