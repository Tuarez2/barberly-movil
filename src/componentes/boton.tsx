import { type ReactNode, useEffect } from 'react';
import { StyleSheet, Text } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { espacios, movimiento, radios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

import { Presionable, TonoPresion, usePresion } from './presion';

interface PropiedadesBoton {
  etiqueta: string;
  // `tinta` (D-119): relleno de tinta, la acción principal que no es reservar ni confirmar.
  // `textoNeutro`: salida discreta en gris. `textoTinta`: texto en tinta, sin fondo ni borde.
  tipo?:
    | 'primario'
    | 'secundario'
    | 'peligro'
    | 'texto'
    | 'textoPeligro'
    | 'tinta'
    | 'textoNeutro'
    | 'textoTinta';
  cargando?: boolean;
  deshabilitado?: boolean;
  // Para botones que abren o cierran algo: lo anuncia el lector de pantalla.
  expandido?: boolean;
  // Cuando varios botones comparten texto (por ejemplo «Cambiar»), el lector necesita más contexto.
  etiquetaAccesible?: string;
  unaLinea?: boolean;
  iconoIzquierdo?: ReactNode;
  iconoDerecho?: ReactNode;
  alPresionar: () => void;
  testID?: string;
}

const ALTURA_BOTON = espacios.espacio7;
const OPACIDAD_PULSO_CARGA = 0.45;
const OPACIDAD_CARGA_ESTATICA = 0.7;

// Figma 8:77 (App 2.0): primario, secundario, peligro y texto. D-26: baja a escala 0,97 con resorte
// firme y da un toque háptico. En carga mantiene el mismo texto y ancho con pulsación suave (sin spinner).
export function Boton({
  etiqueta,
  tipo = 'primario',
  cargando = false,
  deshabilitado = false,
  expandido,
  etiquetaAccesible,
  unaLinea = false,
  iconoIzquierdo,
  iconoDerecho,
  alPresionar,
  testID,
}: PropiedadesBoton) {
  const { colores } = useTema();
  const reducir = useReducedMotion();
  const presion = usePresion();
  const opacidadCarga = useSharedValue(1);
  const inactivo = deshabilitado || cargando;
  const esPrimario = tipo === 'primario';
  const esTinta = tipo === 'tinta';
  const esTexto =
    tipo === 'texto' || tipo === 'textoPeligro' || tipo === 'textoNeutro' || tipo === 'textoTinta';

  useEffect(() => {
    if (!cargando) {
      cancelAnimation(opacidadCarga);
      opacidadCarga.set(1);
      return;
    }
    if (reducir) {
      opacidadCarga.set(OPACIDAD_CARGA_ESTATICA);
      return;
    }
    opacidadCarga.set(
      withRepeat(
        withTiming(OPACIDAD_PULSO_CARGA, {
          duration: movimiento.duracionLenta,
          easing: movimiento.curvaSalida,
        }),
        -1,
        true,
      ),
    );
    return () => cancelAnimation(opacidadCarga);
  }, [cargando, opacidadCarga, reducir]);

  const estiloCarga = useAnimatedStyle(() => ({ opacity: opacidadCarga.get() }));

  const colorTexto = esPrimario
    ? colores.colorSobrePrimario
    : esTinta
      ? colores.colorFondo
      : tipo === 'texto'
        ? colores.colorTextoPrimario
        : tipo === 'textoNeutro'
          ? colores.colorTextoSecundario
          : tipo === 'peligro' || tipo === 'textoPeligro'
            ? colores.colorError
            : colores.colorTinta;

  return (
    <Animated.View style={[estilos.envoltorio, esTexto && estilos.envoltorioTexto]}>
      <Presionable
        accessibilityRole="button"
        accessibilityLabel={etiquetaAccesible ?? etiqueta}
        accessibilityState={{ disabled: inactivo, busy: cargando, expanded: expandido }}
        disabled={inactivo}
        testID={testID}
        onPressIn={presion.alEntrar}
        onPressOut={presion.alSalir}
        onPress={() => {
          if (inactivo) return;
          haptica.toque();
          alPresionar();
        }}
        estiloZona={esTexto ? estilos.zonaTexto : estilos.zona}
        estiloPresion={presion.estilo}
        estilo={[
          estilos.boton,
          esTexto && estilos.botonTexto,
          esPrimario && {
            backgroundColor: colores.colorPrimario,
          },
          esTinta && { backgroundColor: colores.colorTinta },
          (tipo === 'secundario' || tipo === 'peligro') && {
            borderColor: tipo === 'peligro' ? colores.colorError : colores.colorBordeSecundario,
            borderWidth: 1,
          },
          inactivo && !cargando && estilos.inactivo,
        ]}
      >
        <TonoPresion
          presion={presion}
          inverso={esPrimario}
          color={esTinta ? colores.colorFondo : undefined}
          radio={radios.radioBoton}
        />
        <Animated.View style={[estilos.contenido, estiloCarga]}>
          {iconoIzquierdo}
          <Text
            numberOfLines={unaLinea ? 1 : undefined}
            ellipsizeMode={unaLinea ? 'tail' : undefined}
            style={[tipografia.cuerpoFuerte, { color: colorTexto }]}
          >
            {etiqueta}
          </Text>
          {iconoDerecho}
        </Animated.View>
      </Presionable>
    </Animated.View>
  );
}

const estilos = StyleSheet.create({
  envoltorio: { alignSelf: 'stretch' },
  envoltorioTexto: { alignSelf: 'center' },
  contenido: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacio2,
    justifyContent: 'center',
  },
  zona: { alignSelf: 'stretch' },
  zonaTexto: { alignSelf: 'center' },
  boton: {
    alignItems: 'center',
    borderRadius: radios.radioBoton,
    justifyContent: 'center',
    minHeight: ALTURA_BOTON,
    paddingHorizontal: espacios.espacio4,
    paddingVertical: espacios.espacioCompacto,
  },
  botonTexto: {
    minHeight: ALTURA_BOTON,
    paddingHorizontal: espacios.espacio3,
    paddingVertical: espacios.espacioCompacto,
  },
  inactivo: { opacity: 0.5 },
});
