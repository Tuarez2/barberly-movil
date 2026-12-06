// Pestañas reales del cliente con NavFlotante (App 2.0, Figma 70:842; T8.2).
// backBehavior="initialRoute": el botón atrás de Android en otra pestaña vuelve a Explorar.
import { Tabs } from 'expo-router';
import { useReducedMotion } from 'react-native-reanimated';

import { BarraNavCliente } from '@/componentes/marco-nav-cliente';
import { ConsentimientoVolver } from '@/notificaciones/consentimiento-volver';
import { movimiento, useTema } from '@/tema';

export const unstable_settings = {
  anchor: 'explorar',
};

export default function LayoutPestanasCliente() {
  const { colores } = useTema();
  const reducir = useReducedMotion();

  return (
    <>
      <Tabs
        backBehavior="initialRoute"
        tabBar={(props) => <BarraNavCliente {...props} />}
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
    </>
  );
}
