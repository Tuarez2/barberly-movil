import { useNavigation } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { type LayoutChangeEvent, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { textos } from '@/textos';
import { espacios, movimiento, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

import { Icono } from './icono';

interface PropiedadesEncabezadoPaso {
  paso: number;
  total: number;
  alVolver: () => void;
  alCerrar?: () => void;
  // Lo que lee el lector de pantalla en la X; por defecto «Cerrar reserva».
  etiquetaCerrar?: string;
  // Mientras se guarda (crear la cita, subir la foto) no se puede volver ni cerrar.
  deshabilitado?: boolean;
}

interface EventoTransicion {
  data?: { closing?: boolean };
}

interface NavegacionPaso {
  addListener?: (
    evento: 'transitionEnd' | 'focus',
    oyente: (evento?: EventoTransicion) => void,
  ) => (() => void) | void;
}

const TAMANO_ATRAS = 40;
const ALTO_BARRA = 10;
// Rayas de "poste de barbero" (Figma 65:314): 6 de ancho, una cada 16, inclinadas 35°.
const ANCHO_RAYA = 6;
const PASO_RAYA = 16;
const ALTO_RAYA = 30;
const GIRO_RAYA = '35deg';
// Desplazamiento exacto en múltiplos de PASO_RAYA al llenar o encoger, más margen extra sin huecos.
const PASOS_RAYA_LLENADO = 2;
const MARGEN_PISTA = PASOS_RAYA_LLENADO * PASO_RAYA + ALTO_RAYA;
const MARGEN_RESPALDO_TRANSICION = 50;
const TOLERANCIA_AVANCE = 1e-6;

const ultimoAvancePorTotal = new Map<number, number>();

export function reiniciarAvancePasosParaPruebas() {
  ultimoAvancePorTotal.clear();
}

function calcularAvanceInicial(paso: number, total: number): number {
  const destino = paso / total;
  const guardado = ultimoAvancePorTotal.get(total);
  const unPaso = 1 / total;
  if (
    guardado !== undefined &&
    Math.abs(Math.abs(guardado - destino) - unPaso) < TOLERANCIA_AVANCE
  ) {
    return guardado;
  }
  return (paso - 1) / total;
}

function useNavegacionOpcional(): NavegacionPaso | null {
  try {
    return useNavigation() as unknown as NavegacionPaso;
  } catch {
    return null;
  }
}

// Encabezado de cada paso de la reserva (App 2.0, Figma 65:314): Volver redondo, "Paso N de 4" y la
// barra con rayas de poste de barbero. Espera al fin de la transición del Stack para animar el
// ancho y el desplazamiento de las rayas; mientras deshabilitado es true, gira en bucle suave.
export function EncabezadoPaso({
  paso,
  total,
  alVolver,
  alCerrar,
  etiquetaCerrar = textos.reserva.salir.cerrar,
  deshabilitado = false,
}: PropiedadesEncabezadoPaso) {
  const { colores } = useTema();
  const reducir = useReducedMotion();
  const navegacion = useNavegacionOpcional();
  const navegacionRef = useRef(navegacion);
  const deshabilitadoRef = useRef(deshabilitado);

  useEffect(() => {
    navegacionRef.current = navegacion;
  }, [navegacion]);

  useEffect(() => {
    deshabilitadoRef.current = deshabilitado;
  }, [deshabilitado]);

  const destino = paso / total;
  const avance = useSharedValue(reducir ? destino : calcularAvanceInicial(paso, total));
  const desplazamientoRayas = useSharedValue(0);
  const [ancho, setAncho] = useState(0);

  useEffect(() => {
    if (reducir) {
      cancelAnimation(avance);
      cancelAnimation(desplazamientoRayas);
      avance.set(destino);
      desplazamientoRayas.set(0);
      ultimoAvancePorTotal.set(total, destino);
      return;
    }

    const nav = navegacionRef.current;
    let animoCiclo = false;
    let temporizador: ReturnType<typeof setTimeout> | null = null;

    const limpiarTemporizador = () => {
      if (temporizador !== null) {
        clearTimeout(temporizador);
        temporizador = null;
      }
    };

    const animarDesde = (desde: number) => {
      if (animoCiclo) return;
      animoCiclo = true;
      limpiarTemporizador();
      ultimoAvancePorTotal.set(total, destino);
      avance.set(
        withTiming(destino, {
          duration: movimiento.duracionLenta,
          easing: movimiento.curvaSalida,
        }),
      );
      if (!deshabilitadoRef.current && Math.abs(destino - desde) > TOLERANCIA_AVANCE) {
        const direccion = destino >= desde ? 1 : -1;
        desplazamientoRayas.set(0);
        desplazamientoRayas.set(
          withTiming(direccion * PASOS_RAYA_LLENADO * PASO_RAYA, {
            duration: movimiento.duracionLenta,
            easing: movimiento.curvaSalida,
          }),
        );
      }
    };

    let inicioCiclo = calcularAvanceInicial(paso, total);
    avance.set(inicioCiclo);

    const programarRespaldo = () => {
      limpiarTemporizador();
      temporizador = setTimeout(() => {
        animarDesde(inicioCiclo);
      }, movimiento.duracionBase + MARGEN_RESPALDO_TRANSICION);
    };

    programarRespaldo();

    const quitarTransicion = nav?.addListener?.('transitionEnd', (evento) => {
      if (evento?.data?.closing) return;
      animarDesde(inicioCiclo);
    });

    const quitarFoco = nav?.addListener?.('focus', () => {
      if (!animoCiclo) return;
      const guardado = ultimoAvancePorTotal.get(total);
      if (guardado === undefined || Math.abs(guardado - destino) < TOLERANCIA_AVANCE) return;
      inicioCiclo = calcularAvanceInicial(paso, total);
      animoCiclo = false;
      avance.set(inicioCiclo);
      programarRespaldo();
    });

    return () => {
      limpiarTemporizador();
      if (typeof quitarTransicion === 'function') quitarTransicion();
      if (typeof quitarFoco === 'function') quitarFoco();
      cancelAnimation(avance);
      cancelAnimation(desplazamientoRayas);
    };
  }, [avance, desplazamientoRayas, destino, paso, reducir, total]);

  useEffect(() => {
    if (!deshabilitado || reducir) {
      return;
    }
    desplazamientoRayas.set(0);
    desplazamientoRayas.set(
      withRepeat(
        withTiming(PASO_RAYA, {
          duration: movimiento.duracionGiroPoste,
          easing: Easing.linear,
        }),
        -1,
        false,
      ),
    );
    return () => {
      cancelAnimation(desplazamientoRayas);
    };
  }, [deshabilitado, desplazamientoRayas, reducir]);

  const estiloAvance = useAnimatedStyle(() => ({ width: `${avance.get() * 100}%` }));
  const estiloRayas = useAnimatedStyle(() => ({
    transform: [{ translateX: desplazamientoRayas.get() }],
  }));
  const etiquetaPaso = textos.reserva.paso(paso, total);
  // Rayas suficientes para cubrir la barra completa más el margen de desplazamiento a ambos lados.
  const rayas = ancho > 0 ? Math.ceil((ancho + MARGEN_PISTA * 2) / PASO_RAYA) : 0;

  return (
    <View style={estilos.encabezado}>
      <View style={estilos.fila}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={textos.volver}
          accessibilityState={{ disabled: deshabilitado }}
          disabled={deshabilitado}
          hitSlop={2}
          testID="boton-volver"
          onPress={() => {
            haptica.toque();
            alVolver();
          }}
          style={({ pressed }) => [
            estilos.atras,
            deshabilitado ? estilos.inactivo : null,
            {
              backgroundColor: pressed ? colores.colorFondo : colores.colorSuperficie,
              borderColor: colores.colorBorde,
            },
          ]}
        >
          <Icono nombre="atras" color={colores.colorTinta} tamano={20} />
        </Pressable>
        <Text
          // La barra de progreso ya lo anuncia.
          accessibilityElementsHidden
          importantForAccessibility="no"
          style={[
            tipografia.detalleFuerte,
            estilos.paso,
            alCerrar ? estilos.pasoCentrado : null,
            { color: colores.colorTextoSecundario },
          ]}
        >
          {etiquetaPaso}
        </Text>
        {alCerrar ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={etiquetaCerrar}
            accessibilityState={{ disabled: deshabilitado }}
            disabled={deshabilitado}
            hitSlop={2}
            testID="boton-cerrar-reserva"
            onPress={() => {
              haptica.toque();
              alCerrar();
            }}
            style={({ pressed }) => [
              estilos.atras,
              deshabilitado ? estilos.inactivo : null,
              {
                backgroundColor: pressed ? colores.colorFondo : colores.colorSuperficie,
                borderColor: colores.colorBorde,
              },
            ]}
          >
            <Icono nombre="cerrar" color={colores.colorTinta} tamano={20} />
          </Pressable>
        ) : null}
      </View>
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={etiquetaPaso}
        accessibilityValue={{ min: 1, max: total, now: paso }}
        onLayout={(evento: LayoutChangeEvent) => setAncho(evento.nativeEvent.layout.width)}
        style={[
          estilos.barra,
          { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
        ]}
        testID="indicador-pasos"
      >
        <Animated.View
          style={[estilos.relleno, { backgroundColor: colores.colorPrimario }, estiloAvance]}
          testID="avance-pasos"
        >
          <Animated.View
            pointerEvents="none"
            style={[estilos.pistaRayas, { width: ancho + MARGEN_PISTA * 2 }, estiloRayas]}
            testID="rayas-pasos"
          >
            {Array.from({ length: rayas }, (_, indice) => (
              <View
                key={indice}
                style={[
                  estilos.raya,
                  {
                    backgroundColor: colores.colorSobrePrimario,
                    left: indice * PASO_RAYA,
                  },
                ]}
              />
            ))}
          </Animated.View>
        </Animated.View>
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  encabezado: { gap: espacios.espacio4 },
  fila: { alignItems: 'center', flexDirection: 'row', gap: espacios.espacio3 },
  atras: {
    alignItems: 'center',
    borderRadius: TAMANO_ATRAS / 2,
    borderWidth: 1,
    height: TAMANO_ATRAS,
    justifyContent: 'center',
    width: TAMANO_ATRAS,
  },
  inactivo: { opacity: 0.5 },
  paso: { flex: 1, textAlign: 'right' },
  pasoCentrado: { textAlign: 'center' },
  barra: {
    borderRadius: ALTO_BARRA / 2,
    borderWidth: 1,
    height: ALTO_BARRA,
    overflow: 'hidden',
  },
  relleno: {
    borderRadius: ALTO_BARRA / 2,
    height: ALTO_BARRA,
    left: -1,
    overflow: 'hidden',
    position: 'absolute',
    top: -1,
  },
  pistaRayas: {
    height: ALTO_RAYA,
    left: -MARGEN_PISTA,
    position: 'absolute',
    top: (ALTO_BARRA - ALTO_RAYA) / 2,
  },
  raya: {
    height: ALTO_RAYA,
    position: 'absolute',
    top: 0,
    transform: [{ rotate: GIRO_RAYA }],
    width: ANCHO_RAYA,
  },
});
