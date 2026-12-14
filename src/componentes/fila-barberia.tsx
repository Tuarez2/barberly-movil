import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { urlArchivo } from '@/api/cliente';
import type { BarberiaListada } from '@/api/contrato';
import { resumenCalificacion } from '@/api/resenas';
import { textos } from '@/textos';
import { espacios, fuentes, movimiento, radios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

import { Esqueleto } from './esqueleto';
import { EtiquetaEstado } from './etiqueta-estado';

interface PropiedadesFilaBarberia {
  barberia: BarberiaListada;
  alPresionar: () => void;
}

const ALTO_PORTADA = 136;

function inicialBarberia(nombre?: string): string {
  const primera = nombre?.trim().charAt(0);
  return primera ? primera.toLocaleUpperCase('es') : 'B';
}

// Sin portada: fondo con el color de marca y la inicial de la barbería en Fraunces.
export function PortadaVacia({ alto = ALTO_PORTADA, nombre }: { alto?: number; nombre?: string }) {
  const { colores } = useTema();
  const tamanoLetra = Math.max(36, Math.round(alto * 0.36));
  return (
    <View
      testID="portada-vacia"
      style={[
        estilos.portada,
        estilos.portadaVacia,
        { backgroundColor: colores.colorPrimario, height: alto },
      ]}
    >
      <Text
        accessible={false}
        maxFontSizeMultiplier={1.2}
        style={[
          estilos.inicialPortada,
          { color: colores.colorSobrePrimario, fontSize: tamanoLetra },
        ]}
        testID="inicial-portada"
      >
        {inicialBarberia(nombre)}
      </Text>
    </View>
  );
}

// Tarjeta de una barbería en Explorar (Figma 3:30, BUS-01): portada, nombre, dirección y estado.
export function FilaBarberia({ barberia, alPresionar }: PropiedadesFilaBarberia) {
  const { colores } = useTema();
  const reducir = useReducedMotion();
  const escala = useSharedValue(1);
  const pausada = !barberia.visibleParaClientes;
  const estado = pausada
    ? textos.explorar.cerradaTemporalmente
    : barberia.abierta
      ? textos.explorar.abierta
      : textos.explorar.cerrada;
  const calificacion = resumenCalificacion(barberia.calificacionPromedio, barberia.totalResenas);

  const estiloAnimado = useAnimatedStyle(() => ({ transform: [{ scale: escala.get() }] }));

  const animarA = (valor: number) => {
    if (!reducir) escala.set(withSpring(valor, movimiento.resorteSuave));
  };

  return (
    <Animated.View style={estiloAnimado}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={textos.explorar.etiquetaFila(
          barberia.nombre,
          barberia.direccion,
          estado,
        )}
        accessibilityHint={textos.explorar.pistaFila}
        testID={`fila-barberia-${barberia.id}`}
        onPressIn={() => animarA(movimiento.escalaPresionado)}
        onPressOut={() => animarA(1)}
        onPress={() => {
          haptica.toque();
          alPresionar();
        }}
        style={[
          estilos.tarjeta,
          { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
        ]}
      >
        {barberia.urlPortada ? (
          <Image
            accessible={false}
            source={{ uri: urlArchivo(barberia.urlPortada) }}
            cachePolicy="disk"
            contentFit="cover"
            transition={reducir ? 0 : movimiento.duracionBase}
            style={[estilos.portada, { backgroundColor: colores.colorFondo }]}
            testID="portada-barberia"
          />
        ) : (
          <PortadaVacia nombre={barberia.nombre} />
        )}
        <View style={estilos.datos}>
          <View style={estilos.cabecera}>
            <Text
              numberOfLines={1}
              style={[tipografia.subtitulo, estilos.nombre, { color: colores.colorTinta }]}
            >
              {barberia.nombre}
            </Text>
            <EtiquetaEstado
              texto={estado}
              tono={!pausada && barberia.abierta ? 'exito' : 'neutro'}
            />
          </View>
          <Text
            testID="calificacion-barberia"
            style={[
              tipografia.ayudaFuerte,
              estilos.calificacion,
              {
                color: calificacion.esNueva ? colores.colorTextoSecundario : colores.colorTinta,
              },
            ]}
          >
            {calificacion.texto}
          </Text>
          <Text
            numberOfLines={2}
            style={[tipografia.textoChico, { color: colores.colorTextoSecundario }]}
          >
            {barberia.direccion}
          </Text>
        </View>
      </Pressable>
    </Animated.View>
  );
}

// Misma forma que la tarjeta mientras carga (D-26).
export function EsqueletoFilaBarberia() {
  const { colores } = useTema();
  return (
    <View
      style={[
        estilos.tarjeta,
        { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
      ]}
    >
      <Esqueleto alto={ALTO_PORTADA} radio={0} />
      <View style={estilos.datos}>
        <Esqueleto ancho="60%" alto={20} />
        <Esqueleto ancho="85%" alto={14} />
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  tarjeta: { borderRadius: radios.radioTarjeta, borderWidth: 1, overflow: 'hidden' },
  portada: { height: ALTO_PORTADA, width: '100%' },
  portadaVacia: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  inicialPortada: { fontFamily: fuentes.fraunces600 },
  datos: { gap: espacios.espacio2, padding: espacios.espacio4 },
  cabecera: { alignItems: 'center', flexDirection: 'row', gap: espacios.espacio3 },
  nombre: { flex: 1 },
  calificacion: { fontVariant: ['tabular-nums'] },
});
