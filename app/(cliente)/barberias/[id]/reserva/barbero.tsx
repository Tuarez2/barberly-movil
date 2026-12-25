// Reserva 2 Barbero (App 2.0, nodo 69:341; T3.7 y T3.10): solo los barberos que ofrecen el servicio
// elegido (RN-23) y "Cualquiera disponible" (RES-02), que reserva sin barberoId (CU-07 A3). Se
// elige uno y Continuar abre el paso 3.
import { useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { Redirect, useNavigation, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import {
  FlatList,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type StyleProp,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useFreno } from '@/utilidades/freno';
import { useSigueEnfocada } from '@/utilidades/usar-sigue-enfocada';
import { urlArchivo } from '@/api/cliente';
import type { BarberoBarberia, CodigoEstiloCorte } from '@/api/contrato';
import { validarHoraDisponible } from '@/api/disponibilidad';
import { nombreEstiloCorte } from '@/api/portafolio';
import { resumenCalificacionBarbero } from '@/api/resenas';
import { Aviso } from '@/componentes/aviso';
import { BarraInferior } from '@/componentes/barra-inferior';
import { Boton } from '@/componentes/boton';
import { Entrada } from '@/componentes/entrada';
import { Esqueleto } from '@/componentes/esqueleto';
import { FotoTarjeta } from '@/componentes/foto-tarjeta';
import { Icono } from '@/componentes/icono';
import {
  ALTO_OPCION_CUALQUIERA,
  OpcionTarjeta,
  RELLENO_OPCION_BARBERO,
} from '@/componentes/opcion-tarjeta';
import {
  progresoPaso,
  rutaPaso,
  useAvisoReserva,
  useEstadoReserva,
} from '@/reserva/estado-reserva';
import {
  irDirectoAResumenConPilaEnOrden,
  type NavegadorConReset,
} from '@/reserva/navegacion-reserva';
import { ContenidoConsultas, PantallaPaso, VolverAElegir } from '@/reserva/pantalla-paso';
import { useSeleccionReserva } from '@/reserva/seleccion-reserva';
import { textos } from '@/textos';
import { conAlfa, espacios, radios, tipografia, useTema } from '@/tema';

const t = textos.reserva.barbero;
// Lo elegido: el id del barbero, CUALQUIERA o nada todavía.
const CUALQUIERA = 'cualquiera';
const SEPARACION_TARJETAS = espacios.espacio3;
const MARGEN_LATERAL = espacios.espacio5;
const PROPORCION_ANCHO_TARJETA = 0.83;
const PROPORCION_RETRATO = 4 / 3;
const ALTO_ESQUELETO_DATOS = espacios.espacio7 + espacios.espacio4;
const COLUMNAS_PORTAFOLIO = 3;
const SEPARACION_MINIATURAS = espacios.espacioIcono;

export default function ReservaBarbero() {
  const estado = useEstadoReserva();
  if (estado.barberoFijo) {
    return (
      <Redirect href={rutaPaso('servicio', { ...estado, servicioId: null, iniciaEn: null })} />
    );
  }
  return <SeleccionarBarbero />;
}

function SeleccionarBarbero() {
  const router = useRouter();
  const frenar = useFreno();
  const vigilarFoco = useSigueEnfocada();
  const navegacion = useNavigation();
  const clienteConsultas = useQueryClient();
  const [validandoHora, setValidandoHora] = useState(false);
  const validandoRef = useRef(false);
  const { width } = useWindowDimensions();
  const margenes = useSafeAreaInsets();
  const anchoVentana = width - margenes.left - margenes.right;
  const anchoUtil = anchoVentana - MARGEN_LATERAL * 2;
  const anchoTarjeta = Math.round(anchoUtil * PROPORCION_ANCHO_TARJETA);
  // El contenido del paso conserva su margen. Solo el carrusel llega hasta el área segura.
  const margenCarrusel = {
    marginLeft: margenes.left - MARGEN_LATERAL,
    marginRight: margenes.right - MARGEN_LATERAL,
  };
  // "Reservar de nuevo": el barbero de la cita anterior ya no está o no ofrece el servicio.
  const aviso = useAvisoReserva();
  const { estado, servicios, barberos, servicio, ofrecen } = useSeleccionReserva(true);
  const claveInicial = `${estado.cambiar ?? ''}:${estado.barberoId ?? ''}`;
  // D-141: «Cualquiera disponible» sale marcada al entrar, salvo que se vuelva con «Cambiar» o que el
  // barbero anterior ya no esté. Quien vuelve a cambiar de barbero con «Cualquiera» la ve como estaba.
  const sinEleccionPrevia = !estado.cambiar && aviso !== 'barbero-no-disponible';
  const inicialBarbero =
    estado.barberoId ?? (sinEleccionPrevia || estado.cambiar === 'barbero' ? CUALQUIERA : null);
  const [seleccion, setSeleccion] = useState<{ clave: string; valor: string | null } | null>(null);
  const elegido = seleccion?.clave === claveInicial ? seleccion.valor : inicialBarbero;
  const setElegido = (valor: string | null) => setSeleccion({ clave: claveInicial, valor });
  const barberoElegido = ofrecen.find((barbero) => barbero.id === elegido);
  const cualquiera = elegido === CUALQUIERA && ofrecen.length > 0;
  const hayEleccion = cualquiera || barberoElegido !== undefined;
  const indiceInicial = Math.max(
    0,
    ofrecen.findIndex((barbero) => barbero.id === estado.barberoId),
  );
  const subtitulo = servicio
    ? t.resumenServicio(servicio.nombre, textos.detalleBarberia.duracion(servicio.duracionMinutos))
    : undefined;

  const continuar = async () => {
    if (!hayEleccion || validandoRef.current) return;
    const barberoId = barberoElegido?.id ?? null;
    // T10.132: al cambiar barbero (o servicio con cambio de barbero) desde el Resumen, si la hora
    // previa sigue libre y sin cruce propio con el barbero elegido, vuelve directo al Resumen
    // rearmando la pila en orden; si no, abre Fecha y hora con el aviso correspondiente.
    if (
      (estado.cambiar === 'barbero' || estado.cambiar === 'servicio') &&
      estado.servicioId &&
      estado.fecha &&
      estado.iniciaEn
    ) {
      validandoRef.current = true;
      setValidandoHora(true);
      const sigueEnfocada = vigilarFoco();
      try {
        const resultado = await validarHoraDisponible(
          clienteConsultas,
          estado.barberiaId,
          {
            servicioId: estado.servicioId,
            ...(barberoId ? { barberoId } : {}),
            fecha: estado.fecha,
            considerarMisCitas: true,
          },
          estado.iniciaEn,
        );
        // D-140: quien regresó mientras se comprobaba no es llevado a otra pantalla.
        if (!sigueEnfocada()) return;
        if (resultado === 'libre') {
          const estadoResumen = {
            ...estado,
            barberoId,
            cambiar: null,
          };
          const reseteado = irDirectoAResumenConPilaEnOrden(
            navegacion as unknown as NavegadorConReset,
            estadoResumen,
            estado.fecha,
          );
          if (!reseteado)
            frenar(() => router.push(rutaPaso('resumen', { ...estadoResumen, fecha: null })));
          return;
        }
        if (resultado === 'no-disponible') {
          const destino = rutaPaso('fecha-hora', {
            ...estado,
            barberoId,
            iniciaEn: null,
            cambiar: null,
          });
          frenar(() =>
            router.push({ ...destino, params: { ...destino.params, avisoHora: 'barbero' } }),
          );
          return;
        }
        // Error de red o servidor: ir a Fecha y hora con fecha y hora preseleccionadas, sin aviso.
        frenar(() =>
          router.push(
            rutaPaso('fecha-hora', {
              ...estado,
              barberoId,
              cambiar: null,
            }),
          ),
        );
        return;
      } finally {
        validandoRef.current = false;
        setValidandoHora(false);
      }
    }
    frenar(() =>
      router.push(
        rutaPaso('fecha-hora', {
          ...estado,
          barberoId,
          cambiar: null,
        }),
      ),
    );
  };

  const listo = servicio !== undefined && ofrecen.length > 0;
  const progreso = progresoPaso(2, estado.sinPasoServicio);

  return (
    <PantallaPaso
      paso={progreso.paso}
      totalPasos={progreso.totalPasos}
      titulo={[t.titulo[0], { texto: t.titulo[1] }]}
      subtitulo={subtitulo ? { icono: 'tijera', texto: subtitulo } : undefined}
      hayEleccion={Boolean(estado.servicioId || hayEleccion)}
      testID="reserva-barbero"
      pie={
        listo ? (
          <BarraInferior
            testID="barra-barbero"
            etiqueta={hayEleccion ? t.tuBarbero : undefined}
            valor={cualquiera ? t.cualquiera : barberoElegido?.nombreVisible}
          >
            <Boton
              etiqueta={textos.reserva.continuar}
              deshabilitado={!hayEleccion}
              cargando={validandoHora}
              etiquetaEnCurso={textos.enCurso.comprobando}
              alPresionar={() => void continuar()}
              testID="boton-continuar"
            />
          </BarraInferior>
        ) : undefined
      }
    >
      <ContenidoConsultas
        consultas={servicio ? [servicios, barberos] : [servicios]}
        cargando={t.cargando}
        esqueleto={<EsqueletoBarberos ancho={anchoTarjeta} margenCarrusel={margenCarrusel} />}
      >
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
          return (
            <>
              {aviso === 'barbero-no-disponible' ? (
                <Aviso
                  tipo="informacion"
                  mensaje={textos.reserva.deNuevo.barberoNoDisponible}
                  testID="aviso-barbero-no-disponible"
                />
              ) : null}
              <Entrada>
                <OpcionTarjeta
                  titulo={t.cualquiera}
                  estiloVisual="cualquiera"
                  detalle={t.cualquieraDetalle}
                  avatar={<AvatarCualquiera />}
                  seleccionada={cualquiera}
                  alPresionar={() => setElegido(CUALQUIERA)}
                  testID="fila-cualquiera"
                />
              </Entrada>
              <Entrada indice={1} estilo={margenCarrusel}>
                <CarruselBarberos
                  key={anchoVentana}
                  barberos={ofrecen}
                  elegido={elegido}
                  alElegir={setElegido}
                  estiloAsesor={estado.estilo ?? undefined}
                  indiceInicial={indiceInicial}
                  anchoVentana={anchoVentana}
                  anchoTarjeta={anchoTarjeta}
                />
              </Entrada>
            </>
          );
        }}
      </ContenidoConsultas>
    </PantallaPaso>
  );
}

function CarruselBarberos({
  barberos,
  elegido,
  alElegir,
  estiloAsesor,
  indiceInicial,
  anchoVentana,
  anchoTarjeta,
}: {
  barberos: BarberoBarberia[];
  elegido: string | null;
  alElegir: (id: string) => void;
  estiloAsesor?: CodigoEstiloCorte;
  indiceInicial: number;
  anchoVentana: number;
  anchoTarjeta: number;
}) {
  const { colores } = useTema();
  const [indice, setIndice] = useState(indiceInicial);
  const total = barberos.length;
  const varios = total > 1;
  const paso = anchoTarjeta + SEPARACION_TARJETAS;
  const margenInicio = varios ? MARGEN_LATERAL : (anchoVentana - anchoTarjeta) / 2;
  // El último profesional se alinea al mismo margen que el primero al completar el gesto.
  const margenFinal = anchoVentana - anchoTarjeta - margenInicio;
  const posicion = Math.min(indice + 1, total);

  const alDesplazar = ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
    const siguiente = Math.round(nativeEvent.contentOffset.x / paso);
    setIndice(Math.min(total - 1, Math.max(0, siguiente)));
  };

  return (
    <View style={estilos.bloqueCarrusel}>
      <FlatList
        horizontal
        testID="carrusel-barberos"
        data={barberos}
        keyExtractor={(barbero) => barbero.id}
        extraData={elegido}
        ItemSeparatorComponent={SeparadorTarjetas}
        initialScrollIndex={indiceInicial > 0 ? indiceInicial : undefined}
        contentOffset={indiceInicial > 0 ? { x: indiceInicial * paso, y: 0 } : undefined}
        getItemLayout={(_datos, indiceTarjeta) => ({
          index: indiceTarjeta,
          length: anchoTarjeta,
          offset: margenInicio + indiceTarjeta * paso,
        })}
        scrollEnabled={varios}
        snapToOffsets={
          varios ? barberos.map((_barbero, posicionTarjeta) => posicionTarjeta * paso) : undefined
        }
        decelerationRate="fast"
        disableIntervalMomentum
        showsHorizontalScrollIndicator={false}
        onScroll={varios ? alDesplazar : undefined}
        scrollEventThrottle={32}
        contentContainerStyle={[
          estilos.carrusel,
          { paddingLeft: margenInicio, paddingRight: margenFinal },
        ]}
        renderItem={({ item }) => (
          <View style={{ width: anchoTarjeta }}>
            <OpcionBarbero
              ancho={anchoTarjeta}
              barbero={item}
              estiloAsesor={estiloAsesor}
              seleccionada={elegido === item.id}
              alPresionar={() => alElegir(item.id)}
            />
          </View>
        )}
      />
      {varios ? (
        <Text
          accessibilityLabel={t.posicionAccesible(posicion, total)}
          style={[tipografia.ayuda, estilos.posicion, { color: colores.colorTextoSecundario }]}
          testID="posicion-carrusel-barberos"
        >
          {t.posicionCarrusel(posicion, total)}
        </Text>
      ) : null}
    </View>
  );
}

interface PropiedadesOpcionBarbero {
  ancho: number;
  barbero: BarberoBarberia;
  estiloAsesor?: CodigoEstiloCorte;
  seleccionada: boolean;
  alPresionar: () => void;
}

// Barbero con su foto o inicial, calificación, miniaturas del portafolio y etiqueta de estilo
// cuando llega desde el asesor (BUS-07, D-57, D-74).
function OpcionBarbero({
  ancho,
  barbero,
  estiloAsesor,
  seleccionada,
  alPresionar,
}: PropiedadesOpcionBarbero) {
  const { colores } = useTema();
  const calificacion = resumenCalificacionBarbero(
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
  const miniaturas = (barbero.miniaturasPortafolio ?? []).slice(0, COLUMNAS_PORTAFOLIO);
  // El padding se compensa cuando cambia el grosor del borde de selección.
  const anchoInterior = ancho - 2 * (RELLENO_OPCION_BARBERO + 1);
  const anchoMiniatura =
    (anchoInterior - (COLUMNAS_PORTAFOLIO - 1) * SEPARACION_MINIATURAS) / COLUMNAS_PORTAFOLIO;
  const tienePie = etiquetaEstilo !== null || miniaturas.length > 0;

  return (
    <OpcionTarjeta
      titulo={barbero.nombreVisible}
      meta={calificacion.texto}
      metaAtenuada={!calificacion.conPromedio}
      metaTestID="calificacion-barbero"
      estiloVisual="barbero"
      cabecera={
        <FotoTarjeta
          urls={[barbero.urlFoto, ...miniaturas.map((foto) => foto.url)]}
          estilo={estilos.retrato}
          testID="foto-barbero"
          respaldo={
            <View
              style={[estilos.centro, estilos.retrato, { backgroundColor: colores.colorFondo }]}
            >
              <Text style={[tipografia.tituloEstado, { color: colores.colorTinta }]}>
                {barbero.nombreVisible.trim().charAt(0).toUpperCase()}
              </Text>
            </View>
          }
        />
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
              <Text style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}>
                {t.susTrabajos}
              </Text>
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
                        width: anchoMiniatura,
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

// Círculo con ícono de personas para "Cualquiera disponible" (el destello se reserva para la IA).
function AvatarCualquiera() {
  const { colores } = useTema();
  return (
    <View
      style={[StyleSheet.absoluteFill, estilos.centro, { backgroundColor: colores.colorFondo }]}
    >
      <Icono nombre="usuarios" color={colores.colorTinta} tamano={22} />
    </View>
  );
}

function SeparadorTarjetas() {
  return <View style={estilos.separadorTarjetas} />;
}

function EsqueletoBarberos({
  ancho,
  margenCarrusel,
}: {
  ancho: number;
  margenCarrusel: StyleProp<ViewStyle>;
}) {
  const alto = Math.round(ancho / PROPORCION_RETRATO) + ALTO_ESQUELETO_DATOS;
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={t.cargando}
      testID="esqueleto-reserva"
      style={estilos.esqueleto}
    >
      <Esqueleto alto={ALTO_OPCION_CUALQUIERA} radio={radios.radioOpcion} />
      <View style={[estilos.filaEsqueletos, margenCarrusel]}>
        <Esqueleto ancho={ancho} alto={alto} radio={radios.radioOpcion} />
        <Esqueleto ancho={ancho} alto={alto} radio={radios.radioOpcion} />
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  bloqueCarrusel: { gap: espacios.espacio1 },
  carrusel: { alignItems: 'flex-start' },
  posicion: { alignSelf: 'center', fontVariant: ['tabular-nums'] },
  separadorTarjetas: { width: SEPARACION_TARJETAS },
  esqueleto: { gap: espacios.espacio3 },
  filaEsqueletos: {
    flexDirection: 'row',
    gap: SEPARACION_TARJETAS,
    overflow: 'hidden',
    paddingLeft: MARGEN_LATERAL,
  },
  centro: { alignItems: 'center', justifyContent: 'center' },
  retrato: { aspectRatio: PROPORCION_RETRATO, borderRadius: radios.radioBoton },
  etiquetaEstilo: {
    alignSelf: 'flex-start',
    borderRadius: radios.radioHora,
    paddingHorizontal: espacios.espacio2,
    paddingVertical: espacios.espacio1,
  },
  filaMiniaturas: {
    flexDirection: 'row',
    gap: SEPARACION_MINIATURAS,
  },
  miniatura: {
    borderRadius: radios.radioChico,
    borderWidth: 1,
    aspectRatio: 1,
  },
});
