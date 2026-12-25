import { DMSans_400Regular } from '@expo-google-fonts/dm-sans/400Regular';
import { DMSans_500Medium } from '@expo-google-fonts/dm-sans/500Medium';
import { DMSans_600SemiBold } from '@expo-google-fonts/dm-sans/600SemiBold';
import { DMSans_700Bold } from '@expo-google-fonts/dm-sans/700Bold';
import { Fraunces_600SemiBold } from '@expo-google-fonts/fraunces/600SemiBold';
import { Fraunces_600SemiBold_Italic } from '@expo-google-fonts/fraunces/600SemiBold_Italic';
import { Fraunces_700Bold } from '@expo-google-fonts/fraunces/700Bold';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { useFonts } from 'expo-font';
import { Stack, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { useReducedMotion } from 'react-native-reanimated';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { crearClienteConsultas } from '@/api/cliente-consultas';
import { useMonitorConexion } from '@/api/conexion';
import {
  crearPersisterCache,
  debePersistirConsulta,
  MAX_EDAD_CACHE_MS,
  obtenerBusterCache,
} from '@/api/persistencia-cache';
import { ProveedorAvisoBreve } from '@/componentes/aviso-breve';
import { AnimacionCorte } from '@/componentes/inicio/animacion-corte';
import { DURACION_SEGURO_SPLASH } from '@/componentes/inicio/constantes-corte';
import {
  type DestinoInicio,
  ProveedorInicio,
  useInicio,
} from '@/componentes/inicio/contexto-inicio';
import { TemaNavegacion } from '@/componentes/tema-navegacion';
import {
  useAperturaAvisos,
  useRefrescoBandejaAlVolver,
} from '@/notificaciones/usar-apertura-avisos';
import { perfilNecesitaCompletar } from '@/sesion/perfil-requerido';
import { ProveedorSesion, useSesion } from '@/sesion/proveedor-sesion';
import { ProveedorTema, useTema } from '@/tema';

SplashScreen.preventAutoHideAsync();

export default function LayoutRaiz() {
  return (
    <SafeAreaProvider>
      <KeyboardProvider>
        <ProveedorTema>
          <ContenidoLayout />
        </ProveedorTema>
      </KeyboardProvider>
    </SafeAreaProvider>
  );
}

function ContenidoLayout() {
  const { modo, colores, listo: temaListo } = useTema();
  const reducir = useReducedMotion();
  const [clienteConsultas] = useState(crearClienteConsultas);
  const [persister] = useState(() => crearPersisterCache());
  const promesaOcultarNativoRef = useRef<Promise<void> | null>(null);
  const [fuentesListas, errorFuentes] = useFonts({
    DMSans_400Regular,
    DMSans_500Medium,
    DMSans_600SemiBold,
    DMSans_700Bold,
    Fraunces_600SemiBold,
    Fraunces_600SemiBold_Italic,
    Fraunces_700Bold,
  });

  const opcionesPersistencia = useMemo(
    () => ({
      persister,
      maxAge: MAX_EDAD_CACHE_MS,
      buster: obtenerBusterCache(),
      dehydrateOptions: { shouldDehydrateQuery: debePersistirConsulta },
    }),
    [persister],
  );

  const fuentesCargadas = fuentesListas || errorFuentes !== null;

  const ocultarSplashNativo = useCallback((): Promise<void> => {
    if (!promesaOcultarNativoRef.current) {
      promesaOcultarNativoRef.current = Promise.resolve()
        .then(() => SplashScreen.hideAsync())
        .then(() => undefined)
        .catch(() => undefined);
    }
    return promesaOcultarNativoRef.current;
  }, []);

  // Seguro global de 8 s incluso si la lectura del tema se trabara antes de montar el overlay.
  useEffect(() => {
    const temporizador = setTimeout(() => {
      if (!promesaOcultarNativoRef.current) {
        if (__DEV__) {
          console.warn('[inicio] Seguro global de 8 s: se oculta el splash nativo.');
        }
        void ocultarSplashNativo();
      }
    }, DURACION_SEGURO_SPLASH);
    return () => clearTimeout(temporizador);
  }, [ocultarSplashNativo]);

  // Solo esperamos la preferencia de tema (~5 ms en almacenamiento local) para que el cuadro 0
  // coincida con el modo claro/oscuro real; fuentes y sesión cargan en paralelo con la animación.
  if (!temaListo) return null;

  return (
    <PersistQueryClientProvider client={clienteConsultas} persistOptions={opcionesPersistencia}>
      <ProveedorSesion>
        <ProveedorInicio fuentesListas={fuentesCargadas} temaListo={temaListo}>
          <ProveedorAvisoBreve>
            <View style={[estilos.raiz, { backgroundColor: colores.colorFondo }]}>
              <ObservadorInicio />
              <MonitorConexion />
              <RefrescoBandeja />
              {Platform.OS !== 'web' && <AperturaAvisos />}
              <StatusBar style={modo === 'oscuro' ? 'light' : 'dark'} />
              <TemaNavegacion>
                <Stack
                  screenOptions={{
                    headerShown: false,
                    animation: reducir ? 'none' : 'fade_from_bottom',
                    contentStyle: { backgroundColor: colores.colorFondo },
                  }}
                />
              </TemaNavegacion>
              <OverlayCorte alOcultarNativo={ocultarSplashNativo} />
            </View>
          </ProveedorAvisoBreve>
        </ProveedorInicio>
      </ProveedorSesion>
    </PersistQueryClientProvider>
  );
}

function ObservadorInicio() {
  const { estado, perfil, activa, eleccionUsoPendiente, errorPerfil } = useSesion();
  const { reportarSesionResuelta } = useInicio();
  const segmentos: string[] = useSegments();

  useEffect(() => {
    if (estado === 'cargando') return;
    if (estado === 'sin-sesion') {
      reportarSesionResuelta('bienvenida');
      return;
    }
    if (estado === 'sin-conexion' || errorPerfil) {
      reportarSesionResuelta('otro');
      return;
    }
    if (estado === 'con-sesion') {
      if (!perfil) return;
      if (perfilNecesitaCompletar(perfil) || !perfil.terminosVigentes || eleccionUsoPendiente) {
        reportarSesionResuelta('otro');
        return;
      }
      if (activa === undefined) return;
      // Si se abrió un enlace profundo en cliente (p. ej. /barberias/[id]), no aterriza como Explorar.
      const esSubrutaProfunda =
        segmentos[0] === '(cliente)' && segmentos[1] !== undefined && segmentos[1] !== '(pestanas)';
      const destino: Exclude<DestinoInicio, 'pendiente'> =
        activa === null && !esSubrutaProfunda ? 'explorar' : 'otro';
      reportarSesionResuelta(destino);
    }
  }, [
    activa,
    eleccionUsoPendiente,
    errorPerfil,
    estado,
    perfil,
    reportarSesionResuelta,
    segmentos,
  ]);

  return null;
}

function OverlayCorte({ alOcultarNativo }: { alOcultarNativo: () => Promise<void> }) {
  const {
    splashActivo,
    appLista,
    destino,
    marcoLogoDestino,
    iniciarFaseTransicion,
    finalizarSplash,
  } = useInicio();

  if (!splashActivo) return null;

  return (
    <AnimacionCorte
      appLista={appLista}
      destino={destino}
      marcoLogoDestino={marcoLogoDestino}
      alPintarPrimerCuadro={alOcultarNativo}
      alIniciarTransicion={iniciarFaseTransicion}
      alTerminar={finalizarSplash}
    />
  );
}

// NOT-02: dentro de la sesión, para saber el rol al abrir un aviso.
function AperturaAvisos() {
  useAperturaAvisos();
  return null;
}

function RefrescoBandeja() {
  useRefrescoBandejaAlVolver();
  return null;
}

// D-73: vigila GET /api/v1/salud mientras la app está sin conexión y en primer plano.
function MonitorConexion() {
  useMonitorConexion();
  return null;
}

const estilos = StyleSheet.create({
  raiz: { flex: 1 },
});
