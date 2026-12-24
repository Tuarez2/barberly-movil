import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';
import {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { urlArchivo } from '@/api/cliente';
import type { BarberiaListada } from '@/api/contrato';
import { estadoBarberia, estaDisponibleAhora, etiquetaAccesibleBarberia } from '@/explorar/tarjeta';
import { textos } from '@/textos';
import { espacios, fuentes, movimiento, radios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

import { Esqueleto } from './esqueleto';
import { EtiquetaEstado } from './etiqueta-estado';
import { LineasBarberia, RenglonEsqueleto } from './lineas-barberia';
import { Presionable } from './presion';

interface PropiedadesFilaBarberia {
  barberia: BarberiaListada;
  alPresionar: () => void;
}

const ALTO_PORTADA = 136;
// La misma letra en la tarjeta y en su esqueleto, para que midan lo mismo.
const ESTILO_LINEA = [tipografia.ayudaFuerte, { fontVariant: ['tabular-nums' as const] }];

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

// Tarjeta de una barbería (Figma 3:30, BUS-01): portada, nombre, estado y las dos líneas de D-140.
export function FilaBarberia({ barberia, alPresionar }: PropiedadesFilaBarberia) {
  const { colores } = useTema();
  const reducir = useReducedMotion();
  const escala = useSharedValue(1);
  const estado = estadoBarberia(barberia);

  const estiloAnimado = useAnimatedStyle(() => ({ transform: [{ scale: escala.get() }] }));

  const animarA = (valor: number) => {
    if (!reducir) escala.set(withSpring(valor, movimiento.resorteSuave));
  };

  return (
    <Presionable
      accessibilityRole="button"
      accessibilityLabel={etiquetaAccesibleBarberia(barberia, estado)}
      accessibilityHint={textos.explorar.pistaFila}
      testID={`fila-barberia-${barberia.id}`}
      onPressIn={() => animarA(movimiento.escalaPresionado)}
      onPressOut={() => animarA(1)}
      onPress={() => {
        haptica.toque();
        alPresionar();
      }}
      estilo={[
        estilos.tarjeta,
        { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
      ]}
      estiloPresion={estiloAnimado}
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
            tono={estaDisponibleAhora(barberia) ? 'exito' : 'neutro'}
          />
        </View>
        <View style={estilos.lineas}>
          <LineasBarberia barberia={barberia} estilo={ESTILO_LINEA} />
        </View>
      </View>
    </Presionable>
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
        <RenglonEsqueleto estilo={tipografia.subtitulo} ancho="60%" alto={18} />
        <View style={estilos.lineas}>
          <RenglonEsqueleto estilo={ESTILO_LINEA} ancho="50%" alto={12} />
          <RenglonEsqueleto estilo={ESTILO_LINEA} ancho="40%" alto={12} />
        </View>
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
  lineas: { gap: espacios.espacio1 },
});
