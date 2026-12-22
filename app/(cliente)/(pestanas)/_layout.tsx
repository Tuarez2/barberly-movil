// Pestañas reales del cliente con el menú flotante compartido (70:842, D-100).
// backBehavior="initialRoute": el botón atrás de Android en otra pestaña vuelve a Explorar.
// D-115: el invitado ve las mismas cuatro pestañas; Mis citas, Asesor y Perfil abren la hoja de crear
// cuenta sin cambiar de pestaña. Sin consentimiento de «volver» y sin consultas privadas.
import { Tabs } from 'expo-router';
import { useReducedMotion } from 'react-native-reanimated';

import { MarcoNavFlotante, ProveedorAlturaNav } from '@/componentes/marco-nav-flotante';
import { PESTANAS_CLIENTE } from '@/componentes/pestanas-por-rol';
import { ConsentimientoVolver } from '@/notificaciones/consentimiento-volver';
import { usePedirCuenta } from '@/sesion/pedir-cuenta';
import { useSesion } from '@/sesion/proveedor-sesion';
import { movimiento, useTema } from '@/tema';

export const unstable_settings = {
  anchor: 'explorar',
};

export default function LayoutPestanasCliente() {
  const { colores } = useTema();
  const reducir = useReducedMotion();
  const { invitado } = useSesion();
  const pedirCuenta = usePedirCuenta();

  return (
    <ProveedorAlturaNav>
      <Tabs
        backBehavior="initialRoute"
        tabBar={(props) => (
          <MarcoNavFlotante
            {...props}
            pestanas={PESTANAS_CLIENTE}
            alIntentar={
              invitado
                ? (seccion) =>
                    seccion === 'citas' || seccion === 'asesor' || seccion === 'perfil'
                      ? pedirCuenta(seccion)
                      : false
                : undefined
            }
          />
        )}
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
      {invitado ? null : <ConsentimientoVolver />}
    </ProveedorAlturaNav>
  );
}
