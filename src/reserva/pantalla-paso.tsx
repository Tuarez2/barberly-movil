// Marco común de los pasos de la reserva (T3.7): encabezado con pasos, contenido desplazable y los
// estados de carga, error y barbería no disponible de las consultas que usa cada paso.
import type { UseQueryResult } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Children, isValidElement, type ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ErrorApi } from '@/api/cliente';
import { Aviso } from '@/componentes/aviso';
import { Boton } from '@/componentes/boton';
import { EncabezadoReserva } from '@/componentes/encabezado-reserva';
import { Entrada } from '@/componentes/entrada';
import { Esqueleto } from '@/componentes/esqueleto';
import { rutaPaso, TOTAL_PASOS, useEstadoReserva } from '@/reserva/estado-reserva';
import { textos } from '@/textos';
import { mensajeDeError } from '@/textos/errores';
import { espacios, radios, tipografia, useTema } from '@/tema';

interface PropiedadesPantallaPaso {
  paso: number;
  titulo: string;
  subtitulo?: string;
  testID: string;
  children: ReactNode;
}

export function PantallaPaso({
  paso,
  titulo,
  subtitulo,
  testID,
  children,
}: PropiedadesPantallaPaso) {
  const { colores } = useTema();
  const margenes = useSafeAreaInsets();
  const volver = useVolverReserva();

  return (
    <View style={[estilos.pantalla, { backgroundColor: colores.colorFondo }]}>
      <ScrollView
        testID={testID}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          estilos.contenido,
          {
            paddingTop: margenes.top + espacios.espacio2,
            paddingBottom: margenes.bottom + espacios.espacio5,
          },
        ]}
      >
        <EncabezadoReserva
          paso={paso}
          total={TOTAL_PASOS}
          titulo={titulo}
          subtitulo={subtitulo}
          alVolver={volver}
        />
        {children}
      </ScrollView>
    </View>
  );
}

// Volver regresa al paso anterior; si el paso se abrió sin historial, al detalle de la barbería.
export function useVolverReserva() {
  const router = useRouter();
  const { barberiaId } = useEstadoReserva();
  return () =>
    router.canGoBack()
      ? router.back()
      : router.replace({ pathname: '/(cliente)/barberias/[id]', params: { id: barberiaId } });
}

const CODIGOS_NO_DISPONIBLE = new Set(['NO_ENCONTRADO', 'DATOS_INVALIDOS']);

interface PropiedadesConsultas {
  consultas: UseQueryResult<unknown>[];
  cargando: string;
  children: () => ReactNode;
}

// Muestra el contenido solo cuando todas las consultas tienen datos.
export function ContenidoConsultas({ consultas, cargando, children }: PropiedadesConsultas) {
  const volver = useVolverReserva();
  // NO_ENCONTRADO o DATOS_INVALIDOS (un id mal formado en el enlace): reintentar no cambia nada.
  const noEncontrada = consultas.some(
    (c) => c.error instanceof ErrorApi && CODIGOS_NO_DISPONIBLE.has(c.error.codigo),
  );
  const fallida = consultas.find((c) => c.isError && c.data === undefined);

  if (noEncontrada) {
    return (
      <View style={estilos.estado} testID="barberia-no-disponible">
        <Aviso tipo="informacion" mensaje={textos.detalleBarberia.noDisponibleTitulo} />
        <Boton etiqueta={textos.volver} tipo="secundario" alPresionar={volver} />
      </View>
    );
  }

  if (fallida) {
    return (
      <View style={estilos.estado} testID="error-reserva">
        <Aviso mensaje={mensajeDeError(fallida.error)} />
        <Boton
          etiqueta={textos.reserva.reintentar}
          tipo="secundario"
          cargando={consultas.some((c) => c.isFetching)}
          alPresionar={() => {
            for (const c of consultas) if (c.isError) void c.refetch();
          }}
          testID="boton-reintentar"
        />
      </View>
    );
  }

  if (consultas.some((c) => c.data === undefined)) return <EsqueletoLista etiqueta={cargando} />;

  return <>{children()}</>;
}

// Tarjeta con filas separadas por una línea fina, como en el detalle de la barbería.
export function ListaTarjeta({ children }: { children: ReactNode }) {
  const { colores } = useTema();
  return (
    <View
      style={[
        estilos.tarjeta,
        { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
      ]}
    >
      {/* Children.toArray da a cada fila la clave de su elemento (id del servicio o barbero). */}
      {Children.toArray(children).map((hijo, indice) => (
        <Entrada
          key={isValidElement(hijo) && hijo.key !== null ? hijo.key : indice}
          indice={indice}
        >
          <View style={[indice > 0 && estilos.separador, { borderTopColor: colores.colorBorde }]}>
            {hijo}
          </View>
        </Entrada>
      ))}
    </View>
  );
}

interface PropiedadesVolverAElegir {
  // Paso al que se vuelve: se borra lo elegido desde ahí en adelante.
  paso: 'servicio' | 'barbero' | 'fecha-hora';
  texto: string;
  testID: string;
}

const ETIQUETA_VOLVER = {
  servicio: textos.reserva.barbero.otroServicio,
  barbero: textos.reserva.barbero.otroBarbero,
  'fecha-hora': textos.reserva.fechaHora.otraHora,
} as const;

// Lo elegido ya no vale (servicio inactivo, barbero sin ese servicio, una hora que falta o un
// enlace manipulado).
export function VolverAElegir({ paso, texto, testID }: PropiedadesVolverAElegir) {
  const router = useRouter();
  const estado = useEstadoReserva();
  const destino = {
    ...estado,
    servicioId: paso === 'servicio' ? null : estado.servicioId,
    barberoId: paso === 'fecha-hora' ? estado.barberoId : null,
    iniciaEn: null,
  };
  return (
    <View style={estilos.estado} testID={testID}>
      <MensajeVacio texto={texto} />
      <Boton
        etiqueta={ETIQUETA_VOLVER[paso]}
        tipo="secundario"
        alPresionar={() => router.replace(rutaPaso(paso, destino))}
      />
    </View>
  );
}

export function MensajeVacio({ texto, testID }: { texto: string; testID?: string }) {
  const { colores } = useTema();
  return (
    <Text testID={testID} style={[tipografia.cuerpo, { color: colores.colorTextoSecundario }]}>
      {texto}
    </Text>
  );
}

function EsqueletoLista({ etiqueta }: { etiqueta: string }) {
  const { colores } = useTema();
  return (
    <View
      accessible
      accessibilityLabel={etiqueta}
      accessibilityRole="progressbar"
      testID="esqueleto-reserva"
      style={[
        estilos.tarjeta,
        estilos.tarjetaEsqueleto,
        { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
      ]}
    >
      {[0, 1, 2].map((fila) => (
        <View key={fila} style={estilos.filaEsqueleto}>
          <Esqueleto ancho="60%" alto={tipografia.cuerpoFuerte.lineHeight} />
          <Esqueleto ancho="35%" alto={tipografia.textoChico.lineHeight} />
        </View>
      ))}
    </View>
  );
}

const estilos = StyleSheet.create({
  pantalla: { flex: 1 },
  contenido: { gap: espacios.espacio5, paddingHorizontal: espacios.espacio4 },
  estado: { gap: espacios.espacio4 },
  tarjeta: {
    borderRadius: radios.radioTarjeta,
    borderWidth: 1,
    paddingHorizontal: espacios.espacio4,
  },
  tarjetaEsqueleto: { gap: espacios.espacio4, paddingVertical: espacios.espacio4 },
  filaEsqueleto: { gap: espacios.espacio2 },
  separador: { borderTopWidth: StyleSheet.hairlineWidth },
});
