// Aviso breve flotante para confirmar acciones (guardar, completar, bloquear, cancelar; D-26).
// Vive en el layout raíz para sobrevivir a `router.back()` / `router.replace()`, respeta
// `useReducedMotion()` y anuncia el mensaje con `AccessibilityInfo.announceForAccessibility`.
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AccessibilityInfo, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInUp, FadeOutUp, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colores, espacios, movimiento, radios, sombras, tipografia } from '@/tema';

import { Icono } from './icono';

export const DURACION_AVISO_BREVE_MS = 2800;
const TAMANO_ICONO = 16;
// D-100: el aviso temporal conserva el contraste de una superficie oscura en ambos temas.
const coloresAviso = colores.oscuro;

interface EstadoAviso {
  id: number;
  mensaje: string;
}

interface ContextoAvisoBreveValor {
  mostrar: (mensaje: string) => void;
}

const ContextoAvisoBreve = createContext<ContextoAvisoBreveValor | null>(null);

function anunciar(mensaje: string): void {
  AccessibilityInfo.announceForAccessibility(mensaje);
}

export function ProveedorAvisoBreve({ children }: { children: ReactNode }) {
  const reducir = useReducedMotion();
  const margenes = useSafeAreaInsets();
  const [aviso, setAviso] = useState<EstadoAviso | null>(null);
  const secuencia = useRef(0);
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);

  const limpiarTemporizador = useCallback(() => {
    if (temporizador.current !== null) {
      clearTimeout(temporizador.current);
      temporizador.current = null;
    }
  }, []);

  useEffect(() => limpiarTemporizador, [limpiarTemporizador]);

  const mostrar = useCallback(
    (mensaje: string) => {
      const texto = mensaje.trim();
      if (!texto) return;
      limpiarTemporizador();
      secuencia.current += 1;
      setAviso({ id: secuencia.current, mensaje: texto });
      anunciar(texto);
      temporizador.current = setTimeout(() => {
        temporizador.current = null;
        setAviso(null);
      }, DURACION_AVISO_BREVE_MS);
    },
    [limpiarTemporizador],
  );

  const valor = useMemo<ContextoAvisoBreveValor>(() => ({ mostrar }), [mostrar]);

  return (
    <ContextoAvisoBreve.Provider value={valor}>
      {children}
      {aviso ? (
        <View
          pointerEvents="none"
          style={[estilos.contenedor, { top: margenes.top + espacios.espacio3 }]}
        >
          <Animated.View
            key={aviso.id}
            accessible
            accessibilityRole="summary"
            accessibilityLiveRegion="polite"
            entering={reducir ? undefined : FadeInUp.duration(movimiento.duracionRapida)}
            exiting={reducir ? undefined : FadeOutUp.duration(movimiento.duracionRapida)}
            style={[
              estilos.aviso,
              sombras.sombraNav,
              {
                backgroundColor: coloresAviso.colorFondo,
                borderColor: coloresAviso.colorBorde,
                shadowColor: coloresAviso.colorVelo,
              },
            ]}
            testID="aviso-breve"
          >
            <Icono nombre="check" color={coloresAviso.colorExito} tamano={TAMANO_ICONO} />
            <Text
              style={[
                tipografia.textoChicoFuerte,
                estilos.texto,
                { color: coloresAviso.colorTinta },
              ]}
            >
              {aviso.mensaje}
            </Text>
          </Animated.View>
        </View>
      ) : null}
    </ContextoAvisoBreve.Provider>
  );
}

// Respaldo seguro cuando una pantalla se monta aislada en pruebas unitarias sin ProveedorAvisoBreve.
const RESPALDO: ContextoAvisoBreveValor = {
  mostrar: (mensaje: string) => {
    const texto = mensaje.trim();
    if (texto) anunciar(texto);
  },
};

export function useAvisoBreve(): ContextoAvisoBreveValor {
  return useContext(ContextoAvisoBreve) ?? RESPALDO;
}

const estilos = StyleSheet.create({
  contenedor: {
    alignItems: 'center',
    left: espacios.espacio5,
    position: 'absolute',
    right: espacios.espacio5,
    zIndex: 100,
  },
  aviso: {
    alignItems: 'center',
    borderRadius: radios.radioTarjeta,
    borderWidth: 1,
    flexDirection: 'row',
    gap: espacios.espacio2,
    maxWidth: 420,
    paddingHorizontal: espacios.espacio4,
    paddingVertical: espacios.espacio3,
  },
  texto: { flexShrink: 1 },
});
