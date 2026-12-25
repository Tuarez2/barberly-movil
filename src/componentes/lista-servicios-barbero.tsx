// Servicios activos que ofrece un barbero, para elegir uno (sin disponibilidad). La comparten
// «Cambiar servicio» (O6, D-83) y el servicio realizado al completar (RN-CS-C, D-105).
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { useBarberosBarberia, useServiciosBarberia } from '@/api/barberias';
import { centavos } from '@/api/citas';
import type { ServicioBarberia } from '@/api/contrato';
import { Aviso } from '@/componentes/aviso';
import { Boton } from '@/componentes/boton';
import { Esqueleto } from '@/componentes/esqueleto';
import { Icono } from '@/componentes/icono';
import { textos } from '@/textos';
import { mensajeDeError } from '@/textos/errores';
import { coloresDeSeleccion, espacios, radios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

const t = textos.detalleCita.cambiarServicio;
// D-143: la lista usa hasta esta parte del alto de la ventana.
const PARTE_DE_VENTANA = 0.45;
const ALTO_DESVANECIDO = 40;
const TAMANO_MARCA = 18;

export interface OpcionesServicio {
  opciones: ServicioBarberia[];
  cargando: boolean;
  error: unknown;
  reintentar: () => void;
}

// Los servicios de la barbería que el barbero ofrece (si no se encuentra al barbero, todos).
export function useOpcionesServicio(barberiaId: string, barberoId: string): OpcionesServicio {
  const servicios = useServiciosBarberia(barberiaId);
  const barberos = useBarberosBarberia(barberiaId);

  const opciones = useMemo(() => {
    const listaServicios = servicios.data ?? [];
    const barbero = (barberos.data ?? []).find((b) => b.id === barberoId);
    if (!barbero) return listaServicios;
    const ofrecidos = new Set(barbero.servicios);
    return listaServicios.filter((servicio) => ofrecidos.has(servicio.id));
  }, [servicios.data, barberos.data, barberoId]);

  return {
    opciones,
    cargando: servicios.isPending || barberos.isPending,
    error: servicios.isError ? servicios.error : barberos.isError ? barberos.error : null,
    reintentar: () => {
      void servicios.refetch();
      void barberos.refetch();
    },
  };
}

interface PropiedadesListaServicios {
  estado: OpcionesServicio;
  // El servicio de la cita: lleva la etiqueta y, salvo `permitirActual`, no se puede elegir.
  servicioActualId: string;
  etiquetaActual?: string;
  permitirActual?: boolean;
  elegidoId: string | null;
  alElegir: (servicio: ServicioBarberia) => void;
  anticipoPagado: string | null;
  // Texto bajo un servicio con precio menor que el anticipo pagado (RN-36); ese servicio no se elige.
  notaAnticipo: (anticipo: string) => string;
  bloqueado?: boolean;
}

export function ListaServiciosBarbero({
  estado,
  servicioActualId,
  etiquetaActual = t.actual,
  permitirActual = false,
  elegidoId,
  alElegir,
  anticipoPagado,
  notaAnticipo,
  bloqueado = false,
}: PropiedadesListaServicios) {
  const { colores } = useTema();
  const anticipoCentavos = anticipoPagado ? centavos(anticipoPagado) : 0;
  const { height: altoVentana } = useWindowDimensions();
  const seleccion = coloresDeSeleccion(colores);
  const [medidas, setMedidas] = useState({ visible: 0, contenido: 0, desplazado: 0 });
  const medir = (nuevas: Partial<typeof medidas>) =>
    setMedidas((antes) => ({ ...antes, ...nuevas }));
  // Queda algo por debajo de lo que se ve.
  const hayMas = medidas.contenido - medidas.visible - medidas.desplazado > 1;

  if (estado.cargando) {
    return (
      <View
        accessibilityLabel={t.cargando}
        accessibilityRole="progressbar"
        style={estilos.lista}
        testID="esqueleto-cambiar-servicio"
      >
        <Esqueleto alto={64} radio={radios.radioOpcion} />
        <Esqueleto alto={64} radio={radios.radioOpcion} />
      </View>
    );
  }
  if (estado.error) {
    return (
      <View style={estilos.lista} testID="error-carga-servicios">
        <Aviso mensaje={mensajeDeError(estado.error)} />
        <Boton
          etiqueta={t.reintentar}
          tipo="secundario"
          alPresionar={estado.reintentar}
          testID="boton-reintentar-servicios"
        />
      </View>
    );
  }
  if (estado.opciones.length === 0) {
    return (
      <Text
        style={[tipografia.textoChico, { color: colores.colorTextoSecundario }]}
        testID="sin-opciones-servicio"
      >
        {t.sinOpciones}
      </Text>
    );
  }
  return (
    <View>
      <ScrollView
        // Va dentro del desplazamiento de la hoja: en Android hay que pedirlo.
        nestedScrollEnabled
        style={{ maxHeight: altoVentana * PARTE_DE_VENTANA }}
        contentContainerStyle={estilos.lista}
        scrollEventThrottle={16}
        onScroll={({ nativeEvent }) => medir({ desplazado: nativeEvent.contentOffset.y })}
        onLayout={({ nativeEvent }) => medir({ visible: nativeEvent.layout.height })}
        onContentSizeChange={(_ancho, contenido) => medir({ contenido })}
        testID="lista-servicios-barbero"
      >
        {estado.opciones.map((servicio) => {
          const esActual = servicio.id === servicioActualId;
          const superaAnticipo =
            anticipoCentavos > 0 && centavos(servicio.precio) < anticipoCentavos;
          const deshabilitado = (esActual && !permitirActual) || superaAnticipo || bloqueado;
          const marcado = elegidoId === servicio.id;
          const duracion = textos.detalleBarberia.duracion(servicio.duracionMinutos);
          const precio = textos.detalleBarberia.precio(servicio.precio);

          return (
            <Pressable
              key={servicio.id}
              accessibilityRole="radio"
              accessibilityState={{ selected: marcado, disabled: deshabilitado }}
              disabled={deshabilitado}
              onPress={() => {
                haptica.toque();
                alElegir(servicio);
              }}
              testID={`opcion-servicio-${servicio.id}`}
              style={[
                estilos.opcion,
                {
                  backgroundColor: colores.colorSuperficie,
                  borderColor: marcado ? seleccion.borde : colores.colorBorde,
                  opacity: deshabilitado ? 0.55 : 1,
                },
                // D-141: lo elegido va en tinta; el borde de 2 no mueve el contenido.
                marcado && estilos.opcionElegida,
              ]}
            >
              <View style={estilos.filaOpcion}>
                <Text
                  style={[
                    tipografia.cuerpoFuerte,
                    estilos.nombreOpcion,
                    { color: colores.colorTinta },
                  ]}
                >
                  {servicio.nombre}
                </Text>
                {esActual ? (
                  <Text style={[tipografia.etiqueta, { color: colores.colorTextoSecundario }]}>
                    {etiquetaActual}
                  </Text>
                ) : null}
                {marcado ? (
                  <Icono
                    nombre="check"
                    color={seleccion.borde}
                    tamano={TAMANO_MARCA}
                    testID="marca-seleccion"
                  />
                ) : null}
              </View>
              <Text
                style={[
                  tipografia.textoChico,
                  estilos.cifra,
                  { color: colores.colorTextoSecundario },
                ]}
              >
                {textos.detalleBarberia.precioDuracion(precio, duracion)}
              </Text>
              {superaAnticipo && anticipoPagado ? (
                <Text
                  style={[tipografia.ayuda, { color: colores.colorError }]}
                  testID={`nota-anticipo-${servicio.id}`}
                >
                  {notaAnticipo(anticipoPagado)}
                </Text>
              ) : null}
            </Pressable>
          );
        })}
      </ScrollView>
      {hayMas ? (
        <View pointerEvents="none" style={estilos.desvanecido} testID="desvanecido-servicios">
          <Svg width="100%" height="100%">
            <Defs>
              <LinearGradient id="desvanecido-inferior" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={colores.colorFondo} stopOpacity={0} />
                <Stop offset="1" stopColor={colores.colorFondo} stopOpacity={1} />
              </LinearGradient>
            </Defs>
            <Rect width="100%" height="100%" fill="url(#desvanecido-inferior)" />
          </Svg>
        </View>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  desvanecido: { bottom: 0, height: ALTO_DESVANECIDO, left: 0, position: 'absolute', right: 0 },
  lista: { gap: espacios.espacio2 },
  opcion: {
    borderRadius: radios.radioOpcion,
    borderWidth: 1,
    gap: espacios.espacio1,
    paddingHorizontal: espacios.espacio4,
    paddingVertical: espacios.espacio3,
  },
  opcionElegida: {
    borderWidth: 2,
    paddingHorizontal: espacios.espacio4 - 1,
    paddingVertical: espacios.espacio3 - 1,
  },
  filaOpcion: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacio2,
    justifyContent: 'space-between',
  },
  nombreOpcion: { flex: 1 },
  cifra: { fontVariant: ['tabular-nums'] },
});
