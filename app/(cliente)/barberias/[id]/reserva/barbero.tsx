// Reserva 2 Barbero (App 2.0, nodo 69:341; T3.7 y T3.10): solo los barberos que ofrecen el servicio
// elegido (RN-23) y "Cualquiera disponible" (RES-02), que reserva sin barberoId (CU-07 A3). Se
// elige uno y Continuar abre el paso 3.
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { urlArchivo } from '@/api/cliente';
import type { BarberoBarberia, CodigoEstiloCorte } from '@/api/contrato';
import { nombreEstiloCorte } from '@/api/portafolio';
import { resumenCalificacion } from '@/api/resenas';
import { BarraInferior } from '@/componentes/barra-inferior';
import { Aviso } from '@/componentes/aviso';
import { Boton } from '@/componentes/boton';
import { Icono } from '@/componentes/icono';
import { OpcionTarjeta } from '@/componentes/opcion-tarjeta';
import { rutaPaso, useAvisoReserva } from '@/reserva/estado-reserva';
import {
  ContenidoConsultas,
  ListaOpciones,
  PantallaPaso,
  VolverAElegir,
} from '@/reserva/pantalla-paso';
import { useSeleccionReserva } from '@/reserva/seleccion-reserva';
import { textos } from '@/textos';
import { conAlfa, espacios, movimiento, radios, tipografia, useTema } from '@/tema';

const t = textos.reserva.barbero;
// Lo elegido: el id del barbero, CUALQUIERA o nada todavía.
const CUALQUIERA = 'cualquiera';

export default function ReservaBarbero() {
  const router = useRouter();
  // "Reservar de nuevo": el barbero de la cita anterior ya no está o no ofrece el servicio.
  const aviso = useAvisoReserva();
  const { estado, servicios, barberos, servicio, ofrecen } = useSeleccionReserva();
  const [elegido, setElegido] = useState<string | null>(estado.barberoId);
  const barberoElegido = ofrecen.find((barbero) => barbero.id === elegido);
  const hayEleccion = elegido === CUALQUIERA || barberoElegido !== undefined;
  const subtitulo = servicio
    ? t.resumenServicio(servicio.nombre, textos.detalleBarberia.duracion(servicio.duracionMinutos))
    : undefined;

  const continuar = () => {
    if (!hayEleccion) return;
    // Sin barberoId = Cualquiera disponible.
    router.push(rutaPaso('fecha-hora', { ...estado, barberoId: barberoElegido?.id ?? null }));
  };

  const listo = servicio !== undefined && ofrecen.length > 0;

  return (
    <PantallaPaso
      paso={2}
      titulo={[t.titulo[0], { texto: t.titulo[1] }]}
      subtitulo={subtitulo ? { icono: 'tijera', texto: subtitulo } : undefined}
      hayEleccion={Boolean(estado.servicioId || hayEleccion)}
      testID="reserva-barbero"
      pie={
        listo ? (
          <BarraInferior
            testID="barra-barbero"
            etiqueta={hayEleccion ? t.tuBarbero : undefined}
            valor={
              elegido === CUALQUIERA ? t.cualquiera : (barberoElegido?.nombreVisible ?? undefined)
            }
          >
            <Boton
              etiqueta={textos.reserva.continuar}
              deshabilitado={!hayEleccion}
              alPresionar={continuar}
              testID="boton-continuar"
            />
          </BarraInferior>
        ) : undefined
      }
    >
      <ContenidoConsultas consultas={[servicios, barberos]} cargando={t.cargando}>
        {() => {
          // El servicio ya no está activo (o el enlace no lo trae): se vuelve a elegir. En este paso
          // un barberoId en la ruta no importa: aquí se elige de nuevo.
          if (!servicio) {
            return (
              <VolverAElegir
                paso="servicio"
                texto={t.servicioNoDisponible}
                testID="servicio-no-disponible"
              />
            );
          }
          if (ofrecen.length === 0) {
            return <VolverAElegir paso="servicio" texto={t.sinBarberos} testID="sin-barberos" />;
          }
          const nombres = new Map(servicios.data?.map((s) => [s.id, s.nombre]));
          return (
            <>
              {aviso === 'barbero-no-disponible' ? (
                <Aviso
                  tipo="informacion"
                  mensaje={textos.reserva.deNuevo.barberoNoDisponible}
                  testID="aviso-barbero-no-disponible"
                />
              ) : null}
              <ListaOpciones>
                {[
                  <OpcionTarjeta
                    key={CUALQUIERA}
                    titulo={t.cualquiera}
                    detalle={t.cualquieraDetalle}
                    avatar={<AvatarCualquiera />}
                    seleccionada={elegido === CUALQUIERA}
                    alPresionar={() => setElegido(CUALQUIERA)}
                    testID="fila-cualquiera"
                  />,
                  ...ofrecen.map((barbero) => (
                    <OpcionBarbero
                      key={barbero.id}
                      barbero={barbero}
                      estiloAsesor={estado.estilo ?? undefined}
                      servicios={barbero.servicios
                        .map((id) => nombres.get(id))
                        .filter((nombre): nombre is string => nombre !== undefined)}
                      seleccionada={elegido === barbero.id}
                      alPresionar={() => setElegido(barbero.id)}
                    />
                  )),
                ]}
              </ListaOpciones>
            </>
          );
        }}
      </ContenidoConsultas>
    </PantallaPaso>
  );
}

interface PropiedadesOpcionBarbero {
  barbero: BarberoBarberia;
  estiloAsesor?: CodigoEstiloCorte;
  servicios: string[];
  seleccionada: boolean;
  alPresionar: () => void;
}

// Barbero con su foto o inicial, calificación, miniaturas del portafolio y etiqueta de estilo
// cuando llega desde el asesor (BUS-07, D-57, D-74).
function OpcionBarbero({
  barbero,
  estiloAsesor,
  servicios,
  seleccionada,
  alPresionar,
}: PropiedadesOpcionBarbero) {
  const { colores } = useTema();
  const reducir = useReducedMotion();
  const calificacion = resumenCalificacion(
    barbero.calificacionPromedio,
    barbero.totalResenas,
    textos.detalleBarberia.barberoNuevo,
  );
  const etiquetaEstilo =
    estiloAsesor !== undefined && barbero.cantidadTrabajosEstilo !== undefined
      ? textos.portafolio.trabajosDeEstilo(
          barbero.cantidadTrabajosEstilo,
          nombreEstiloCorte(estiloAsesor),
        )
      : null;
  const miniaturas = (barbero.miniaturasPortafolio ?? []).slice(0, 3);
  const tienePie = etiquetaEstilo !== null || miniaturas.length > 0;

  return (
    <OpcionTarjeta
      titulo={barbero.nombreVisible}
      meta={calificacion.texto}
      metaAtenuada={calificacion.esNueva}
      metaTestID="calificacion-barbero"
      detalle={servicios.join(' · ') || undefined}
      inicial={barbero.urlFoto ? undefined : barbero.nombreVisible.trim().charAt(0).toUpperCase()}
      avatar={
        barbero.urlFoto ? (
          <Image
            accessible={false}
            source={{ uri: urlArchivo(barbero.urlFoto) }}
            cachePolicy="disk"
            contentFit="cover"
            transition={reducir ? 0 : movimiento.duracionBase}
            style={[StyleSheet.absoluteFill, { backgroundColor: colores.colorFondo }]}
            testID="foto-barbero"
          />
        ) : undefined
      }
      pie={
        tienePie ? (
          <>
            {etiquetaEstilo ? (
              <View
                style={[
                  estilos.etiquetaEstilo,
                  {
                    backgroundColor:
                      (barbero.cantidadTrabajosEstilo ?? 0) > 0
                        ? conAlfa(colores.colorAcento, 0.16)
                        : colores.colorFondo,
                  },
                ]}
                testID={`trabajos-estilo-${barbero.id}`}
              >
                <Text
                  style={[
                    tipografia.ayudaFuerte,
                    {
                      color:
                        (barbero.cantidadTrabajosEstilo ?? 0) > 0
                          ? colores.colorAcentoTexto
                          : colores.colorTextoSecundario,
                    },
                  ]}
                >
                  {etiquetaEstilo}
                </Text>
              </View>
            ) : null}
            {miniaturas.length > 0 ? (
              <View style={estilos.filaMiniaturas} testID={`miniaturas-barbero-${barbero.id}`}>
                {miniaturas.map((foto) => (
                  <Image
                    key={foto.id}
                    accessible={false}
                    source={{ uri: urlArchivo(foto.url) }}
                    cachePolicy="disk"
                    contentFit="cover"
                    style={[
                      estilos.miniatura,
                      {
                        backgroundColor: colores.colorFondo,
                        borderColor: colores.colorBorde,
                      },
                    ]}
                    testID={`miniatura-barbero-${foto.id}`}
                  />
                ))}
              </View>
            ) : null}
          </>
        ) : undefined
      }
      seleccionada={seleccionada}
      alPresionar={alPresionar}
      testID={`fila-barbero-${barbero.id}`}
    />
  );
}

// Círculo dorado con el destello (Figma 69:383).
function AvatarCualquiera() {
  const { colores } = useTema();
  return (
    <View
      style={[StyleSheet.absoluteFill, estilos.centro, { backgroundColor: colores.colorAcento }]}
    >
      <Icono nombre="destello" color={colores.colorTinta} tamano={22} />
    </View>
  );
}

const TAMANO_MINIATURA = espacios.espacio7 + espacios.espacio2;

const estilos = StyleSheet.create({
  centro: { alignItems: 'center', justifyContent: 'center' },
  etiquetaEstilo: {
    alignSelf: 'flex-start',
    borderRadius: radios.radioHora,
    paddingHorizontal: espacios.espacio2,
    paddingVertical: espacios.espacio1,
  },
  filaMiniaturas: {
    flexDirection: 'row',
    gap: espacios.espacio2,
  },
  miniatura: {
    borderRadius: radios.radioHora,
    borderWidth: 1,
    height: TAMANO_MINIATURA,
    width: TAMANO_MINIATURA,
  },
});
