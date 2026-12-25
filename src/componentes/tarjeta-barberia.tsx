import { Image } from 'expo-image';
import { type DimensionValue, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';

import { urlArchivo } from '@/api/cliente';
import type { BarberiaListada } from '@/api/contrato';
import { estadoBarberia, estaDisponibleAhora, etiquetaAccesibleBarberia } from '@/explorar/tarjeta';
import { textos } from '@/textos';
import { espacios, movimiento, radios, tipografia, useTema } from '@/tema';
import { useAlApoyar } from '@/utilidades/al-apoyar';
import { haptica } from '@/utilidades/haptica';

import { Esqueleto } from './esqueleto';
import { PortadaVacia } from './fila-barberia';
import { Icono } from './icono';
import { LineasBarberia, RenglonEsqueleto } from './lineas-barberia';
import { Presionable, useEscalaResorte } from './presion';

interface PropiedadesTarjetaBarberia {
  barberia: BarberiaListada;
  alPresionar: () => void;
  // D-142: empieza a pedir los datos de la barbería al apoyar el dedo.
  alApoyar?: () => void;
  ancho?: DimensionValue;
  portadaRecta?: boolean;
  // Corazón de favorita (BUS-09); sin esta función no se muestra (p. ej. "Dónde hacértelo").
  alAlternarFavorita?: (barberia: BarberiaListada) => void;
  // D-144: reloj de la pantalla, para que «hoy» y «mañana» cambien a medianoche.
  ahora?: Date;
}

export const ANCHO_TARJETA_BARBERIA = 240;
const ALTO_FOTO = 150;
const TAMANO_PUNTO = 6;
// 40 px + hitSlop = 44 pt de área táctil.
const TAMANO_CORAZON = 40;
// La misma letra en la tarjeta y en su esqueleto, para que midan lo mismo.
const ESTILO_LINEA = [tipografia.detalle, { fontFamily: tipografia.ayuda.fontFamily }];
// Corte diagonal de 9° sobre la foto (Figma 53:40).
const CORTE = { alto: 60, ancho: 320, izquierda: -17, arriba: 125, giro: '-9deg' } as const;

// Barbería en Explorar (App 2.0, Figma 53:38, BUS-01, D-58): foto con el corte diagonal de 9°, píldora
// "Libre hoy HH:MM" (en la hora de la barbería) o el estado, corazón de favorita, el nombre y dos
// líneas: estrellas con precio, y distancia o dirección (D-140).
export function TarjetaBarberia({
  barberia,
  alPresionar,
  alApoyar,
  ancho = ANCHO_TARJETA_BARBERIA,
  portadaRecta = false,
  alAlternarFavorita,
  ahora,
}: PropiedadesTarjetaBarberia) {
  const { colores } = useTema();
  const reducir = useReducedMotion();
  const presion = useEscalaResorte();
  const apoyo = useAlApoyar(alApoyar);
  const urlPortada = barberia.urlPortada;
  const estado = estadoBarberia(barberia, ahora);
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
        onPressIn={() => {
          presion.alEntrar();
          apoyo.apoyar();
        }}
        onPressOut={() => {
          presion.alSalir();
          apoyo.soltar();
        }}
        onPress={() => {
          haptica.toque();
          apoyo.pulsar();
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
                  backgroundColor: estaDisponibleAhora(barberia, ahora)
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
          <LineasBarberia barberia={barberia} estilo={ESTILO_LINEA} />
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
        <RenglonEsqueleto estilo={tipografia.tituloTarjeta} ancho="70%" alto={18} />
        <RenglonEsqueleto estilo={ESTILO_LINEA} ancho="50%" alto={12} />
        <RenglonEsqueleto estilo={ESTILO_LINEA} ancho="40%" alto={12} />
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
});
