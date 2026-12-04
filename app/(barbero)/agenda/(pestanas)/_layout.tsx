// Pestañas reales del barbero con NavBarbero (App 2.0, Figma 77:1022; T8.2).
// backBehavior="initialRoute": el botón atrás de Android en Semana o Perfil vuelve a Hoy.
import { Tabs } from 'expo-router';
import { useReducedMotion } from 'react-native-reanimated';

import { BarraNavBarbero } from '@/componentes/marco-nav-barbero';
import { movimiento, useTema } from '@/tema';

export const unstable_settings = {
  initialRouteName: 'hoy',
};

export default function LayoutPestanasBarbero() {
  const { colores } = useTema();
  const reducir = useReducedMotion();

  return (
    <Tabs
      backBehavior="initialRoute"
      tabBar={(props) => <BarraNavBarbero {...props} />}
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
  );
}
