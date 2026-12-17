import { DMSans_400Regular } from '@expo-google-fonts/dm-sans/400Regular';
import { DMSans_500Medium } from '@expo-google-fonts/dm-sans/500Medium';
import { DMSans_600SemiBold } from '@expo-google-fonts/dm-sans/600SemiBold';
import { DMSans_700Bold } from '@expo-google-fonts/dm-sans/700Bold';
import { Fraunces_600SemiBold } from '@expo-google-fonts/fraunces/600SemiBold';
import { Fraunces_600SemiBold_Italic } from '@expo-google-fonts/fraunces/600SemiBold_Italic';
import { Fraunces_700Bold } from '@expo-google-fonts/fraunces/700Bold';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useState } from 'react';
import { Platform } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { crearClienteConsultas } from '@/api/cliente-consultas';
import { useMonitorConexion } from '@/api/conexion';
import {
  crearPersisterCache,
  debePersistirConsulta,
  MAX_EDAD_CACHE_MS,
  obtenerBusterCache,
} from '@/api/persistencia-cache';
import { ProveedorAvisoBreve } from '@/componentes/aviso-breve';
import {
  useAperturaAvisos,
  useRefrescoBandejaAlVolver,
} from '@/notificaciones/usar-apertura-avisos';
import { ProveedorSesion } from '@/sesion/proveedor-sesion';
import { ProveedorTema, useTema } from '@/tema';

SplashScreen.preventAutoHideAsync();

export default function LayoutRaiz() {
  return (
    <ProveedorTema>
      <ContenidoLayout />
    </ProveedorTema>
  );
}

function ContenidoLayout() {
  const { modo, colores, listo: temaListo } = useTema();
  const reducir = useReducedMotion();
  const [clienteConsultas] = useState(crearClienteConsultas);
  const [persister] = useState(() => crearPersisterCache());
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

  const listo = (fuentesListas || errorFuentes !== null) && temaListo;

  useEffect(() => {
    if (listo) SplashScreen.hideAsync();
  }, [listo]);

  if (!listo) return null;

  return (
    <PersistQueryClientProvider client={clienteConsultas} persistOptions={opcionesPersistencia}>
      <ProveedorSesion>
        <ProveedorAvisoBreve>
          <MonitorConexion />
          <RefrescoBandeja />
          {Platform.OS !== 'web' && <AperturaAvisos />}
          <StatusBar style={modo === 'oscuro' ? 'light' : 'dark'} />
          <Stack
            screenOptions={{
              headerShown: false,
              animation: reducir ? 'none' : 'fade_from_bottom',
              contentStyle: { backgroundColor: colores.colorFondo },
            }}
          />
        </ProveedorAvisoBreve>
      </ProveedorSesion>
    </PersistQueryClientProvider>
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
