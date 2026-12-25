// Pestañas reales del barbero con el menú flotante compartido (77:1022, D-100).
// backBehavior="initialRoute": el botón atrás de Android en Semana o Perfil vuelve a Hoy.
import { Tabs } from 'expo-router';

import { BarraAgenda } from '@/agenda/barra-agenda';
import { ProveedorAlturaNav } from '@/componentes/marco-nav-flotante';
import { useTransicionPestanas } from '@/componentes/transicion-pestanas';
import { useTema } from '@/tema';

export const unstable_settings = {
  anchor: 'hoy',
};

export default function LayoutPestanasBarbero() {
  const { colores } = useTema();
  const transicion = useTransicionPestanas();

  return (
    <ProveedorAlturaNav>
      <Tabs
        backBehavior="initialRoute"
        tabBar={(props) => <BarraAgenda {...props} />}
        screenOptions={({ route }) => ({
          headerShown: false,
          sceneStyle: { backgroundColor: colores.colorFondo },
          ...transicion(route.name),
        })}
      >
        <Tabs.Screen name="hoy" />
        <Tabs.Screen name="semana" />
        <Tabs.Screen name="perfil" />
      </Tabs>
    </ProveedorAlturaNav>
  );
}
