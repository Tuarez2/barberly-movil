// Barra de pestañas real del barbero para Expo Router Tabs (App 2.0, NavBarbero 77:1022; T8.2):
// Hoy, Semana y Perfil son pestañas reales; El botón + abre las acciones de agenda.
import { useRouter } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/tabs';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { esFechaValida } from '@/agenda/agenda';
import { rutaBloquear } from '@/agenda/bloqueos';
import { useEnLinea } from '@/api/conexion';
import { textos } from '@/textos';
import { espacios, tipografia, useTema } from '@/tema';

import { FilaOpcion } from './fila-opcion';
import { HojaInferior } from './hoja-inferior';
import { ALTO_NAV_BARBERO, NavBarbero, type SeccionBarbero } from './nav-barbero';

const ALTO_VELO_BASE = ALTO_NAV_BARBERO + espacios.espacio5 + espacios.espacio6;
// Espacio que el contenido deja libre abajo para no quedar tapado por la barra flotante ni su
// velo: alto de barra (68) + margen inferior (24) + holgura superior (48) = 140; cada pantalla
// suma margenes.bottom (zona segura).
export const MARGEN_NAV_BARBERO = ALTO_NAV_BARBERO + espacios.espacio5 + espacios.espacio7;

type PestanaBarbero = Exclude<SeccionBarbero, 'agregar'>;
const SECCIONES: readonly PestanaBarbero[] = ['hoy', 'semana', 'perfil'];

function esPestanaBarbero(nombre: string | undefined): nombre is PestanaBarbero {
  return SECCIONES.includes(nombre as PestanaBarbero);
}

export function BarraNavBarbero({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const router = useRouter();
  const { colores } = useTema();
  const margenes = useSafeAreaInsets();
  const enLinea = useEnLinea();
  const [agregando, setAgregando] = useState(false);
  const parametros = state.routes[state.index]?.params as { fecha?: unknown } | undefined;
  const fecha = esFechaValida(parametros?.fecha) ? parametros.fecha : undefined;
  const nombreActivo = state.routes[state.index]?.name;
  const seccion: PestanaBarbero = esPestanaBarbero(nombreActivo) ? nombreActivo : 'hoy';

  const alElegir = (destino: SeccionBarbero) => {
    if (destino === 'agregar') {
      setAgregando(true);
      return;
    }
    const ruta = state.routes.find((item) => item.name === destino);
    if (!ruta) return;
    const evento = emitter.emit({
      type: 'tabPress',
      target: ruta.key,
      canPreventDefault: true,
    });
    if (!evento.defaultPrevented) {
      navigateToTab(ruta.key);
    }
  };

  // Emitir tabPress en la pestaña activa permite que useScrollToTop suba su lista al inicio.
  const alReelegir = (destino: SeccionBarbero) => {
    if (destino === 'agregar') return;
    const ruta = state.routes.find((item) => item.name === destino);
    if (!ruta) return;
    emitter.emit({
      type: 'tabPress',
      target: ruta.key,
      canPreventDefault: true,
    });
  };

  const altoVelo = margenes.bottom + ALTO_VELO_BASE;

  return (
    <View pointerEvents="box-none" style={[estilos.contenedor, { height: altoVelo }]}>
      <View pointerEvents="none" style={[estilos.velo, { height: altoVelo }]}>
        <Svg width="100%" height="100%">
          <Defs>
            <LinearGradient id="velo-barbero" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={colores.colorFondo} stopOpacity={0} />
              <Stop offset="0.5" stopColor={colores.colorFondo} stopOpacity={0.95} />
              <Stop offset="1" stopColor={colores.colorFondo} stopOpacity={1} />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#velo-barbero)" />
        </Svg>
      </View>
      <View style={[estilos.nav, { bottom: margenes.bottom + espacios.espacio5 }]}>
        <NavBarbero seccion={seccion} alElegir={alElegir} alReelegir={alReelegir} />
      </View>
      {agregando ? (
        <HojaInferior
          visible
          alCerrar={() => setAgregando(false)}
          etiquetaCerrar={textos.agenda.premium.cerrarAcciones}
          testID="hoja-acciones-agenda"
        >
          <Text
            accessibilityRole="header"
            style={[tipografia.tituloHoja, { color: colores.colorTinta }]}
          >
            {textos.agenda.premium.acciones}
          </Text>
          <FilaOpcion
            primera
            icono="calendario"
            etiqueta={textos.agenda.registrarCita}
            alPresionar={
              enLinea
                ? () => {
                    setAgregando(false);
                    router.push({
                      pathname: '/(barbero)/agenda/citas/nueva',
                      params: fecha ? { fecha } : {},
                    });
                  }
                : undefined
            }
          />
          <FilaOpcion
            icono="reloj"
            etiqueta={textos.agenda.premium.pausa}
            alPresionar={
              enLinea
                ? () => {
                    setAgregando(false);
                    router.navigate({
                      pathname: '/(barbero)/agenda/(pestanas)/hoy',
                      params: { pausa: String(Date.now()) },
                    });
                  }
                : undefined
            }
          />
          <FilaOpcion
            icono="candado"
            etiqueta={textos.agenda.bloquearHorario}
            alPresionar={
              enLinea
                ? () => {
                    setAgregando(false);
                    router.push(rutaBloquear(fecha ? { fecha } : {}));
                  }
                : undefined
            }
          />
        </HojaInferior>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  contenedor: { bottom: 0, left: 0, position: 'absolute', right: 0 },
  velo: { bottom: 0, left: 0, position: 'absolute', right: 0 },
  nav: { left: espacios.espacio5, position: 'absolute', right: espacios.espacio5 },
});
