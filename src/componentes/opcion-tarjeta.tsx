import { type ReactNode, useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { espacios, movimiento, radios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

import { Icono } from './icono';

interface PropiedadesOpcionTarjeta {
  titulo: string;
  // Dato breve bajo el título (p. ej. "★ 4.8 (12)" o "Nuevo" en Elegir barbero).
  meta?: string;
  metaAtenuada?: boolean;
  metaTestID?: string;
  detalle?: string;
  lineasDetalle?: number;
  valor?: string;
  subvalor?: string;
  // Inicial del avatar (barberos); sin ella no hay avatar.
  inicial?: string;
  // Reemplaza al avatar con la inicial: la foto del barbero o el icono de "Cualquiera disponible".
  // Ocupa el círculo de 48 completo, con su propio fondo.
  avatar?: ReactNode;
  // Contenido adicional debajo de la fila principal (p. ej. miniaturas de portafolio, D-74).
  pie?: ReactNode;
  cabecera?: ReactNode;
  estiloVisual?: 'base' | 'catalogo' | 'cualquiera' | 'barbero';
  seleccionada: boolean;
  deshabilitada?: boolean;
  alPresionar: () => void;
  testID?: string;
}

export const TAMANO_AVATAR = 48;
export const RELLENO_OPCION_BARBERO = espacios.espacio3;
export const ALTO_OPCION_CUALQUIERA = 76;
const TAMANO_RADIO = 22;
const PUNTO_RADIO = 8;

// Opción elegible de la reserva (App 2.0, Figma 65:332): servicio o barbero. Seleccionada lleva
// borde de tinta de 2 y el radio en rojo. D-26: baja a 0,97 al presionar, el punto del radio entra
// con resorte y da un toque háptico al elegir.
export function OpcionTarjeta({
  titulo,
  meta,
  metaAtenuada = false,
  metaTestID,
  detalle,
  lineasDetalle,
  valor,
  subvalor,
  inicial,
  avatar,
  pie,
  cabecera,
  estiloVisual = 'base',
  seleccionada,
  deshabilitada = false,
  alPresionar,
  testID,
}: PropiedadesOpcionTarjeta) {
  const { colores } = useTema();
  const reducir = useReducedMotion();
  const esBarbero = estiloVisual === 'barbero';
  const esCualquiera = estiloVisual === 'cualquiera';
  const opcionProfesional = esBarbero || esCualquiera;
  const relleno = opcionProfesional ? RELLENO_OPCION_BARBERO : espacios.espacio4;
  const colorSeleccion = opcionProfesional ? colores.colorPrimario : colores.colorTinta;
  const colorMeta = esBarbero ? colores.colorAcentoTexto : colores.colorTinta;
  const escala = useSharedValue(1);
  const punto = useSharedValue(seleccionada ? 1 : 0);

  useEffect(() => {
    const destino = seleccionada ? 1 : 0;
    punto.set(reducir ? destino : withSpring(destino, movimiento.resorteFirme));
  }, [punto, reducir, seleccionada]);

  const estiloTarjeta = useAnimatedStyle(() => ({ transform: [{ scale: escala.get() }] }));
  const estiloPunto = useAnimatedStyle(() => ({ transform: [{ scale: punto.get() }] }));

  const animarA = (valorEscala: number) => {
    if (!reducir && !deshabilitada) escala.set(withSpring(valorEscala, movimiento.resorteFirme));
  };

  const etiqueta = [titulo, meta, detalle, valor, subvalor].filter(Boolean).join(', ');

  return (
    <Animated.View style={estiloTarjeta}>
      <Pressable
        accessibilityRole="radio"
        accessibilityLabel={etiqueta}
        accessibilityState={{
          checked: seleccionada,
          selected: seleccionada,
          ...(deshabilitada ? { disabled: true } : {}),
        }}
        disabled={deshabilitada}
        testID={testID}
        onPressIn={() => animarA(movimiento.escalaPresionado)}
        onPressOut={() => animarA(1)}
        onPress={() => {
          if (deshabilitada) return;
          haptica.toque();
          alPresionar();
        }}
        style={[
          estilos.tarjeta,
          esCualquiera && estilos.tarjetaCualquiera,
          {
            backgroundColor: colores.colorSuperficie,
            borderColor: seleccionada ? colorSeleccion : colores.colorBorde,
            borderWidth: seleccionada ? 2 : 1,
            // El borde de 2 no debe mover el contenido.
            padding: seleccionada ? relleno - 1 : relleno,
          },
        ]}
      >
        {cabecera}
        <View style={[estilos.filaPrincipal, opcionProfesional && estilos.filaProfesional]}>
          {avatar ? (
            <View style={[estilos.avatar, estilos.recorte]}>{avatar}</View>
          ) : inicial ? (
            <View
              style={[
                estilos.avatar,
                { backgroundColor: seleccionada ? colores.colorPrimario : colores.colorFondo },
              ]}
            >
              <Text
                style={[
                  tipografia.inicial,
                  { color: seleccionada ? colores.colorSobrePrimario : colores.colorTinta },
                ]}
              >
                {inicial}
              </Text>
            </View>
          ) : null}
          <View style={estilos.textos}>
            <Text style={[TIPOGRAFIA_TITULO[estiloVisual], { color: colores.colorTinta }]}>
              {titulo}
            </Text>
            {meta ? (
              <Text
                testID={metaTestID}
                style={[
                  tipografia.ayudaFuerte,
                  estilos.valor,
                  {
                    color: metaAtenuada ? colores.colorTextoSecundario : colorMeta,
                  },
                ]}
              >
                {meta}
              </Text>
            ) : null}
            {detalle ? (
              <Text
                numberOfLines={lineasDetalle}
                style={[tipografia.detalle, { color: colores.colorTextoSecundario }]}
              >
                {detalle}
              </Text>
            ) : null}
          </View>
          {valor || subvalor ? (
            <View style={estilos.columnaValor}>
              {valor ? (
                <Text
                  style={[tipografia.tituloTarjeta, estilos.valor, { color: colores.colorTinta }]}
                >
                  {valor}
                </Text>
              ) : null}
              {subvalor ? (
                <Text
                  style={[tipografia.ayuda, estilos.valor, { color: colores.colorTextoSecundario }]}
                >
                  {subvalor}
                </Text>
              ) : null}
            </View>
          ) : null}
          <View
            style={[
              estilos.radio,
              {
                backgroundColor: seleccionada ? colores.colorPrimario : colores.colorSuperficie,
                borderColor: seleccionada ? colores.colorPrimario : colores.colorBorde,
              },
            ]}
            testID={seleccionada ? 'radio-seleccionado' : 'radio'}
          >
            {opcionProfesional ? (
              seleccionada && (
                <Animated.View style={estiloPunto}>
                  <Icono
                    nombre="check"
                    color={colores.colorSobrePrimario}
                    tamano={14}
                    testID="marca-seleccion"
                  />
                </Animated.View>
              )
            ) : (
              <Animated.View
                style={[
                  estilos.punto,
                  { backgroundColor: colores.colorSobrePrimario },
                  estiloPunto,
                ]}
              />
            )}
          </View>
        </View>
        {pie ? <View style={estilos.pie}>{pie}</View> : null}
      </Pressable>
    </Animated.View>
  );
}

const TIPOGRAFIA_TITULO = {
  base: tipografia.opcion,
  catalogo: tipografia.titulo,
  barbero: tipografia.tituloTarjeta,
  cualquiera: tipografia.cuerpoFuerte,
};

const estilos = StyleSheet.create({
  tarjeta: {
    borderRadius: radios.radioOpcion,
    gap: espacios.espacio3,
  },
  tarjetaCualquiera: { minHeight: ALTO_OPCION_CUALQUIERA, justifyContent: 'center' },
  filaPrincipal: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacioOpcion,
  },
  filaProfesional: { gap: espacios.espacio3 },
  pie: { gap: espacios.espacio2 },
  avatar: {
    alignItems: 'center',
    borderRadius: TAMANO_AVATAR / 2,
    height: TAMANO_AVATAR,
    justifyContent: 'center',
    width: TAMANO_AVATAR,
  },
  recorte: { overflow: 'hidden' },
  textos: { flex: 1, gap: 2 },
  columnaValor: { alignItems: 'flex-end', gap: 2 },
  valor: { fontVariant: ['tabular-nums'] },
  radio: {
    alignItems: 'center',
    borderRadius: TAMANO_RADIO / 2,
    borderWidth: 2,
    height: TAMANO_RADIO,
    justifyContent: 'center',
    width: TAMANO_RADIO,
  },
  punto: { borderRadius: PUNTO_RADIO / 2, height: PUNTO_RADIO, width: PUNTO_RADIO },
});
