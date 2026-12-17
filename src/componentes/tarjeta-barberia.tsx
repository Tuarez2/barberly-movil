import { Image } from 'expo-image';
import { type ComponentRef, useRef } from 'react';
import { type DimensionValue, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { urlArchivo } from '@/api/cliente';
import type { BarberiaListada } from '@/api/contrato';
import { resumenCalificacion } from '@/api/resenas';
import { entradaPortada, type MarcoPortada } from '@/explorar/transicion-portada';
import { textos } from '@/textos';
import { colores as paleta, espacios, movimiento, radios, tipografia, useTema } from '@/tema';
import { horaLocal } from '@/utilidades/fechas';
import { haptica } from '@/utilidades/haptica';

import { Esqueleto } from './esqueleto';
import { PortadaVacia } from './fila-barberia';
import { Icono } from './icono';

interface PropiedadesTarjetaBarberia {
  barberia: BarberiaListada;
  alPresionar: (marco?: MarcoPortada) => void;
  medirPortada?: boolean;
  ancho?: DimensionValue;
  portadaRecta?: boolean;
  // Corazón de favorita (BUS-09); sin esta función no se muestra (p. ej. "Dónde hacértelo").
  alAlternarFavorita?: (barberia: BarberiaListada) => void;
}

export const ANCHO_TARJETA_BARBERIA = 240;
const ALTO_FOTO = 150;
const TAMANO_PUNTO = 6;
// 40 px + hitSlop = 44 pt de área táctil.
const TAMANO_CORAZON = 40;
// Corte diagonal de 9° sobre la foto (Figma 53:40).
const CORTE = { alto: 60, ancho: 320, izquierda: -17, arriba: 125, giro: '-9deg' } as const;

// "★ 4.8 (12) · 1,2 km": con ubicación y coordenadas, la distancia; si no, la dirección (D-58).
export function lineaBarberia(barberia: BarberiaListada): string {
  const calificacion = resumenCalificacion(barberia.calificacionPromedio, barberia.totalResenas);
  const lugar =
    barberia.distanciaKm === null
      ? barberia.direccion
      : textos.explorar.distancia(barberia.distanciaKm);
  return `${calificacion.texto} · ${lugar}`;
}

// Barbería en Explorar (App 2.0, Figma 53:38, BUS-01, D-58): foto con el corte diagonal de 9°, píldora
// "Libre hoy HH:MM" (en la hora de la barbería) o el estado, corazón de favorita, y una línea con
// estrellas y distancia o dirección.
export function TarjetaBarberia({
  barberia,
  alPresionar,
  ancho = ANCHO_TARJETA_BARBERIA,
  medirPortada = false,
  portadaRecta = false,
  alAlternarFavorita,
}: PropiedadesTarjetaBarberia) {
  const { colores } = useTema();
  const coloresFoto = portadaRecta ? paleta.oscuro : colores;
  const reducir = useReducedMotion();
  const foto = useRef<ComponentRef<typeof View>>(null);
  const escala = useSharedValue(1);
  const pausada = !barberia.visibleParaClientes;
  const libre =
    !pausada && barberia.proximoHorarioHoy
      ? textos.explorar.libreHoyHora(horaLocal(barberia.proximoHorarioHoy, barberia.zonaHoraria))
      : null;
  const estado = pausada
    ? textos.explorar.cerradaTemporalmente
    : barberia.abierta
      ? textos.explorar.abierta
      : textos.explorar.cerrada;
  const calificacion = resumenCalificacion(barberia.calificacionPromedio, barberia.totalResenas);
  const etiquetaFavorita = barberia.esFavorita
    ? textos.explorar.quitarFavorita
    : textos.explorar.agregarFavorita;
  const colorFavorita = portadaRecta ? coloresFoto.colorTextoPrimario : colores.colorPrimario;

  const estiloAnimado = useAnimatedStyle(() => ({ transform: [{ scale: escala.get() }] }));
  const animarA = (valor: number) => {
    if (!reducir) escala.set(withSpring(valor, movimiento.resorteSuave));
  };

  return (
    <Animated.View style={[{ width: ancho }, estiloAnimado]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={textos.explorar.etiquetaFila(
          barberia.nombre,
          barberia.direccion,
          libre ?? estado,
        )}
        accessibilityHint={textos.explorar.pistaFila}
        testID={`tarjeta-barberia-${barberia.id}`}
        onPressIn={() => animarA(movimiento.escalaPresionado)}
        onPressOut={() => animarA(1)}
        onPress={() => {
          haptica.toque();
          const vista = foto.current;
          if (
            medirPortada &&
            barberia.urlPortada &&
            !reducir &&
            entradaPortada.modo === 'expansion' &&
            vista
          ) {
            vista.measureInWindow((x, y, anchoFoto, alto) =>
              alPresionar(anchoFoto > 0 && alto > 0 ? { x, y, ancho: anchoFoto, alto } : undefined),
            );
          } else {
            alPresionar();
          }
        }}
        style={[
          estilos.tarjeta,
          portadaRecta && estilos.tarjetaPortadaRecta,
          { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
        ]}
      >
        <View ref={foto} collapsable={false} style={estilos.foto}>
          {barberia.urlPortada ? (
            <Image
              accessible={false}
              source={{ uri: urlArchivo(barberia.urlPortada) }}
              cachePolicy="disk"
              contentFit="cover"
              transition={reducir ? 0 : movimiento.duracionBase}
              style={[StyleSheet.absoluteFill, { backgroundColor: colores.colorFondo }]}
              testID="portada-barberia"
            />
          ) : (
            <PortadaVacia alto={ALTO_FOTO} nombre={barberia.nombre} />
          )}
          {portadaRecta ? null : (
            <View style={[estilos.corte, { backgroundColor: colores.colorSuperficie }]} />
          )}
          <View
            style={[
              estilos.insignia,
              portadaRecta
                ? [
                    estilos.insigniaPortadaRecta,
                    {
                      backgroundColor: coloresFoto.colorSuperficie,
                      borderColor: coloresFoto.colorBorde,
                    },
                  ]
                : { backgroundColor: colores.colorTinta },
            ]}
          >
            <View
              style={[
                estilos.punto,
                {
                  backgroundColor:
                    !pausada && (libre || barberia.abierta)
                      ? coloresFoto.colorExito
                      : coloresFoto.colorTextoSecundario,
                },
              ]}
            />
            <Text
              style={[
                tipografia.ayuda,
                estilos.textoInsignia,
                portadaRecta && estilos.textoInsigniaPortadaRecta,
                { color: portadaRecta ? coloresFoto.colorTinta : colores.colorFondo },
              ]}
              numberOfLines={portadaRecta ? 2 : undefined}
            >
              {libre ?? estado}
            </Text>
          </View>
        </View>
        <View style={[estilos.info, portadaRecta && estilos.infoPortadaRecta]}>
          <Text numberOfLines={1} style={[tipografia.tituloTarjeta, { color: colores.colorTinta }]}>
            {barberia.nombre}
          </Text>
          <View style={estilos.meta}>
            <Text
              testID="calificacion-barberia"
              numberOfLines={1}
              style={[
                tipografia.detalle,
                estilos.direccion,
                {
                  color: calificacion.esNueva ? colores.colorTextoSecundario : colores.colorTinta,
                },
              ]}
            >
              {lineaBarberia(barberia)}
            </Text>
          </View>
        </View>
      </Pressable>
      {alAlternarFavorita ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={etiquetaFavorita}
          accessibilityState={{ selected: barberia.esFavorita }}
          hitSlop={espacios.espacio1}
          onPress={() => {
            haptica.toque();
            alAlternarFavorita(barberia);
          }}
          style={[
            estilos.corazon,
            { backgroundColor: coloresFoto.colorSuperficie },
            portadaRecta && { borderColor: coloresFoto.colorBorde, borderWidth: 1 },
          ]}
          testID={`favorita-${barberia.id}`}
        >
          <Icono
            nombre="corazon"
            color={barberia.esFavorita ? colorFavorita : coloresFoto.colorTinta}
            relleno={barberia.esFavorita ? colorFavorita : 'none'}
            tamano={20}
          />
        </Pressable>
      ) : null}
    </Animated.View>
  );
}

// Misma forma que la tarjeta mientras carga (D-26).
export function EsqueletoTarjetaBarberia({
  ancho = ANCHO_TARJETA_BARBERIA,
  portadaRecta = false,
}: {
  ancho?: DimensionValue;
  portadaRecta?: boolean;
}) {
  const { colores } = useTema();
  return (
    <View
      style={[
        estilos.tarjeta,
        portadaRecta && estilos.tarjetaPortadaRecta,
        { width: ancho, backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
      ]}
      testID="esqueleto-tarjeta-barberia"
    >
      <Esqueleto alto={ALTO_FOTO} radio={0} />
      <View style={[estilos.info, portadaRecta && estilos.infoPortadaRecta]}>
        <Esqueleto ancho="70%" alto={20} />
        <Esqueleto ancho="50%" alto={14} />
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  tarjeta: { borderRadius: radios.radioOpcion, borderWidth: 1, overflow: 'hidden' },
  tarjetaPortadaRecta: { borderRadius: radios.radioTicket },
  foto: { height: ALTO_FOTO, overflow: 'hidden', width: '100%' },
  corte: {
    height: CORTE.alto,
    left: CORTE.izquierda,
    position: 'absolute',
    top: CORTE.arriba,
    transform: [{ rotate: CORTE.giro }],
    width: CORTE.ancho,
  },
  insignia: {
    alignItems: 'center',
    borderRadius: radios.radioTotal,
    flexDirection: 'row',
    gap: espacios.espacioIcono,
    left: espacios.espacio3,
    paddingHorizontal: espacios.espacioCompacto,
    paddingVertical: espacios.espacioIcono,
    position: 'absolute',
    top: espacios.espacio3,
  },
  insigniaPortadaRecta: { borderWidth: 1, maxWidth: '65%' },
  corazon: {
    alignItems: 'center',
    borderRadius: radios.radioTotal,
    height: TAMANO_CORAZON,
    justifyContent: 'center',
    position: 'absolute',
    right: espacios.espacio3,
    top: espacios.espacio3,
    width: TAMANO_CORAZON,
  },
  punto: { borderRadius: TAMANO_PUNTO / 2, height: TAMANO_PUNTO, width: TAMANO_PUNTO },
  textoInsignia: { fontFamily: tipografia.detalleFuerte.fontFamily },
  textoInsigniaPortadaRecta: { flexShrink: 1 },
  info: {
    gap: espacios.espacio1,
    paddingBottom: espacios.espacio4,
    paddingHorizontal: espacios.espacio4,
    paddingTop: espacios.espacio1,
  },
  infoPortadaRecta: { paddingTop: espacios.espacioCompacto },
  meta: { alignItems: 'center', flexDirection: 'row', gap: espacios.espacioIcono },
  direccion: { flexShrink: 1, fontFamily: tipografia.ayuda.fontFamily },
});
