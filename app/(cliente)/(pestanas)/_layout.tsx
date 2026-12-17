// Pestañas reales del cliente con el menú flotante compartido (70:842, D-100).
// backBehavior="initialRoute": el botón atrás de Android en otra pestaña vuelve a Explorar.
import { Tabs } from 'expo-router';
import { useReducedMotion } from 'react-native-reanimated';

import { MarcoNavFlotante, ProveedorAlturaNav } from '@/componentes/marco-nav-flotante';
import { PESTANAS_CLIENTE } from '@/componentes/pestanas-por-rol';
import { ConsentimientoVolver } from '@/notificaciones/consentimiento-volver';
import { movimiento, useTema } from '@/tema';

export const unstable_settings = {
  anchor: 'explorar',
};

export default function LayoutPestanasCliente() {
  const { colores } = useTema();
  const reducir = useReducedMotion();

  return (
    <ProveedorAlturaNav>
      <Tabs
        backBehavior="initialRoute"
        tabBar={(props) => <MarcoNavFlotante {...props} pestanas={PESTANAS_CLIENTE} />}
        screenOptions={{
          headerShown: false,
          animation: reducir ? 'none' : 'fade',
          transitionSpec: reducir
            ? undefined
            : {
                animation: 'timing',
                config: { duration: movimiento.duracionRapida },
              },
          sceneStyle: { backgroundColor: colores.colorFondo },
        }}
      >
        <Tabs.Screen name="explorar" />
        <Tabs.Screen name="citas" />
        <Tabs.Screen name="asesor" />
        <Tabs.Screen name="perfil" />
      </Tabs>
      <ConsentimientoVolver />
    </ProveedorAlturaNav>
  );
}
