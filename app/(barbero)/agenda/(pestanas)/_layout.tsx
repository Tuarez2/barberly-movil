// Pestañas reales del barbero con el menú flotante compartido (77:1022, D-100).
// backBehavior="initialRoute": el botón atrás de Android en Semana o Perfil vuelve a Hoy.
import { Tabs } from 'expo-router';
import { useReducedMotion } from 'react-native-reanimated';

import { BarraAgenda } from '@/agenda/barra-agenda';
import { ProveedorAlturaNav } from '@/componentes/marco-nav-flotante';
import { movimiento, useTema } from '@/tema';

export const unstable_settings = {
  anchor: 'hoy',
};

export default function LayoutPestanasBarbero() {
  const { colores } = useTema();
  const reducir = useReducedMotion();

  return (
    <ProveedorAlturaNav>
      <Tabs
        backBehavior="initialRoute"
        tabBar={(props) => <BarraAgenda {...props} />}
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
        <Tabs.Screen name="hoy" />
        <Tabs.Screen name="semana" />
        <Tabs.Screen name="perfil" />
      </Tabs>
    </ProveedorAlturaNav>
  );
}
