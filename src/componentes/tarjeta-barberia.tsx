import { Image } from 'expo-image';
import { type DimensionValue, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';

import { urlArchivo } from '@/api/cliente';
import type { BarberiaListada } from '@/api/contrato';
import { resumenCalificacion } from '@/api/resenas';
import {
  estadoBarberia,
  estaDisponibleAhora,
  etiquetaAccesibleBarberia,
  lineaBarberiaSinCortes,
} from '@/explorar/tarjeta';
import { textos } from '@/textos';
import { espacios, movimiento, radios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

import { Esqueleto } from './esqueleto';
import { PortadaVacia } from './fila-barberia';
import { Icono } from './icono';
import { Presionable, useEscalaResorte } from './presion';

interface PropiedadesTarjetaBarberia {
  barberia: BarberiaListada;
  alPresionar: () => void;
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

// Barbería en Explorar (App 2.0, Figma 53:38, BUS-01, D-58): foto con el corte diagonal de 9°, píldora
// "Libre hoy HH:MM" (en la hora de la barbería) o el estado, corazón de favorita, y una línea con
// estrellas y distancia o dirección.
export function TarjetaBarberia({
  barberia,
  alPresionar,
  ancho = ANCHO_TARJETA_BARBERIA,
  portadaRecta = false,
  alAlternarFavorita,
}: PropiedadesTarjetaBarberia) {
  const { colores } = useTema();
  const reducir = useReducedMotion();
  const presion = useEscalaResorte();
  const urlPortada = barberia.urlPortada;
  const estado = estadoBarberia(barberia);
  const calificacion = resumenCalificacion(barberia.calificacionPromedio, barberia.totalResenas);
  const etiquetaFavorita = barberia.esFavorita
    ? textos.explorar.quitarFavorita
    : textos.explorar.agregarFavorita;

  return (
    <View style={{ width: ancho }}>
      <Presionable
        estiloPresion={presion.estilo}
        accessibilityRole="button"
        accessibilityLabel={etiquetaAccesibleBarberia(barberia, estado)}
        accessibilityHint={textos.explorar.pistaFila}
        testID={`tarjeta-barberia-${barberia.id}`}
        onPressIn={presion.alEntrar}
        onPressOut={presion.alSalir}
        onPress={() => {
          haptica.toque();
          if (portadaRecta && urlPortada) {
            void Image.prefetch(urlArchivo(urlPortada), 'disk').catch(() => undefined);
          }
          alPresionar();
        }}
        estilo={[
          estilos.tarjeta,
          portadaRecta && estilos.tarjetaPortadaRecta,
          { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
        ]}
      >
        <View style={estilos.foto}>
          {urlPortada ? (
            <Image
              accessible={false}
              source={{ uri: urlArchivo(urlPortada) }}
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
              portadaRecta && estilos.insigniaPortadaRecta,
              { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
            ]}
          >
            <View
              style={[
                estilos.punto,
                {
                  backgroundColor: estaDisponibleAhora(barberia)
                    ? colores.colorExito
                    : colores.colorTextoSecundario,
                },
              ]}
            />
            <Text
              style={[
                tipografia.ayuda,
                estilos.textoInsignia,
                portadaRecta && estilos.textoInsigniaPortadaRecta,
                { color: colores.colorTinta },
              ]}
              numberOfLines={portadaRecta ? 2 : undefined}
            >
              {estado}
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
              numberOfLines={2}
              style={[
                tipografia.detalle,
                estilos.direccion,
                {
                  color: calificacion.esNueva ? colores.colorTextoSecundario : colores.colorTinta,
                },
              ]}
            >
              {lineaBarberiaSinCortes(barberia)}
            </Text>
          </View>
        </View>
      </Presionable>
      {alAlternarFavorita ? (
        // La capa acompaña la escala de la tarjeta sin tocar su zona táctil.
        <Animated.View pointerEvents="box-none" style={[StyleSheet.absoluteFill, presion.estilo]}>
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
              { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
            ]}
            testID={`favorita-${barberia.id}`}
          >
            <Icono
              nombre="corazon"
              color={barberia.esFavorita ? colores.colorTextoPrimario : colores.colorTinta}
              relleno={barberia.esFavorita ? colores.colorTextoPrimario : 'none'}
              tamano={20}
            />
          </Pressable>
        </Animated.View>
      ) : null}
    </View>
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
    borderWidth: 1,
    flexDirection: 'row',
    gap: espacios.espacioIcono,
    left: espacios.espacio3,
    paddingHorizontal: espacios.espacioCompacto,
    paddingVertical: espacios.espacioIcono,
    position: 'absolute',
    top: espacios.espacio3,
  },
  insigniaPortadaRecta: { maxWidth: '65%' },
  corazon: {
    alignItems: 'center',
    borderRadius: radios.radioTotal,
    borderWidth: 1,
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
