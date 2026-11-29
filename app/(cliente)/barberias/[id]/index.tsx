// Detalle de barbería (App 2.0, nodo 56:132; T2.13 y T2.16): portada con el corte, datos y estado,
// pestañas de servicios, barberos y horario (con la pausa y los cierres próximos), y Reservar fijo
// abajo con el precio desde (BUS-05 a BUS-08, BUS-10, HU-BUS-02, D-26). Acceso propio al asesor de
// estilo (T5.2, IA-01). La API no entrega
// calificación, reseñas ni favoritos: esas partes del diseño no se muestran.
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { type ReactNode, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useBarberia, useBarberosBarberia, useServiciosBarberia } from '@/api/barberias';
import { ErrorApi } from '@/api/cliente';
import type {
  BarberoBarberia,
  DetalleBarberia as Detalle,
  HorarioBarberia,
  ServicioBarberia,
} from '@/api/contrato';
import { Aviso } from '@/componentes/aviso';
import { BarraInferior } from '@/componentes/barra-inferior';
import { Boton } from '@/componentes/boton';
import { CorteDiagonal } from '@/componentes/corte-diagonal';
import { Entrada } from '@/componentes/entrada';
import { Esqueleto } from '@/componentes/esqueleto';
import { FilaBarbero } from '@/componentes/fila-barbero';
import { PortadaVacia } from '@/componentes/fila-barberia';
import { FilaServicio } from '@/componentes/fila-servicio';
import { Icono } from '@/componentes/icono';
import { ALTO_PESTANAS, Pestanas } from '@/componentes/pestanas';
import { rutaPaso } from '@/reserva/estado-reserva';
import { textos } from '@/textos';
import { mensajeDeError } from '@/textos/errores';
import { espacios, movimiento, radios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';
import { rangoLocal } from '@/utilidades/fechas';

const ALTO_PORTADA = 290;
const TAMANO_ATRAS = 44;
const TAMANO_PUNTO = 8;
// Corte de 9° que baja de izquierda a derecha sobre la portada (Figma 56:190) y su filo rojo
// (56:192, uno de los tres usos del corte, identidad visual §6).
const CORTE = { alto: 80, ancho: 400, izquierda: -20, arriba: 261, giro: '9deg' } as const;
const FILO = { ancho: 140, arriba: 230 } as const;
// La semana empieza el lunes; diaSemana 0 es el domingo (busqueda.md, Modelo).
const ORDEN_DIAS = [1, 2, 3, 4, 5, 6, 0];
const t = textos.detalleBarberia;

type Pestana = keyof typeof t.pestanas;
const PESTANAS = (Object.keys(t.pestanas) as Pestana[]).map((clave) => ({
  clave,
  etiqueta: t.pestanas[clave],
}));

export default function DetalleBarberia() {
  const parametros = useLocalSearchParams<{ id: string }>();
  const id = String(parametros.id);
  const router = useRouter();
  const { colores } = useTema();
  const margenes = useSafeAreaInsets();
  const detalle = useBarberia(id);
  const servicios = useServiciosBarberia(id);
  const barberos = useBarberosBarberia(id);
  const consultas = [detalle, servicios, barberos];
  const noEncontrada = consultas.some(
    (c) => c.error instanceof ErrorApi && c.error.codigo === 'NO_ENCONTRADO',
  );
  // Error de pantalla completa solo si esa consulta no tiene datos; si falla un refresco, se avisa
  // sobre el contenido que ya se ve.
  const fallida = consultas.find((c) => c.isError && c.data === undefined);
  const refrescoFallido = consultas.find((c) => c.isError && c.data !== undefined);

  const volver = () => (router.canGoBack() ? router.back() : router.replace('/(cliente)/explorar'));
  const reintentar = () => {
    for (const c of consultas) if (c.isError) void c.refetch();
  };
  const refrescar = () => {
    for (const c of consultas) void c.refetch();
  };

  // BUS-10 (T3.7): Reservar abre el paso 1; un servicio abre directo el paso 2 con él elegido.
  const reservar = () =>
    router.push(rutaPaso('servicio', { barberiaId: id, servicioId: null, barberoId: null }));
  const reservarServicio = (servicioId: string) =>
    router.push(rutaPaso('barbero', { barberiaId: id, servicioId, barberoId: null }));
  const abrirAsesor = () =>
    router.push({ pathname: '/(cliente)/barberias/[id]/asesor', params: { id } });

  const marco = (contenido: ReactNode) => (
    <View
      style={[
        estilos.marco,
        { backgroundColor: colores.colorFondo, paddingTop: margenes.top + espacios.espacio2 },
      ]}
    >
      <BotonAtras alPresionar={volver} />
      {contenido}
    </View>
  );

  if (noEncontrada) {
    return marco(
      <Entrada>
        <View style={estilos.estado} testID="barberia-no-disponible">
          <Text
            accessibilityRole="header"
            style={[tipografia.titulo, { color: colores.colorTinta }]}
          >
            {t.noDisponibleTitulo}
          </Text>
          <Text style={[tipografia.cuerpo, { color: colores.colorTextoSecundario }]}>
            {t.noDisponible}
          </Text>
          <Boton etiqueta={textos.volver} tipo="secundario" alPresionar={volver} />
        </View>
      </Entrada>,
    );
  }

  if (fallida) {
    return marco(
      <View style={estilos.estado} testID="error-detalle">
        <Aviso mensaje={mensajeDeError(fallida.error)} />
        <Boton
          etiqueta={t.reintentar}
          tipo="secundario"
          cargando={consultas.some((c) => c.isFetching)}
          alPresionar={reintentar}
          testID="boton-reintentar"
        />
      </View>,
    );
  }

  if (!detalle.data || !servicios.data || !barberos.data) {
    return <EsqueletoDetalle alVolver={volver} />;
  }

  const desde = precioMinimo(servicios.data);

  return (
    <View style={[estilos.pantalla, { backgroundColor: colores.colorFondo }]}>
      <ScrollView
        testID="detalle-barberia"
        refreshControl={
          <RefreshControl
            refreshing={consultas.some((c) => c.isRefetching)}
            onRefresh={refrescar}
            colors={[colores.colorPrimario]}
            tintColor={colores.colorPrimario}
            progressBackgroundColor={colores.colorSuperficie}
            progressViewOffset={margenes.top}
          />
        }
        contentContainerStyle={estilos.contenido}
      >
        <Contenido
          barberia={detalle.data}
          servicios={servicios.data}
          barberos={barberos.data}
          aviso={
            refrescoFallido ? (
              <Aviso mensaje={mensajeDeError(refrescoFallido.error)} testID="error-refresco" />
            ) : null
          }
          alVolver={volver}
          alReservarServicio={reservarServicio}
          alAbrirAsesor={abrirAsesor}
        />
      </ScrollView>
      <BarraInferior
        etiqueta={desde ? t.desde : undefined}
        valor={desde ? t.precio(desde) : undefined}
      >
        <Boton etiqueta={t.reservar} alPresionar={reservar} testID="boton-reservar" />
      </BarraInferior>
    </View>
  );
}

function precioMinimo(servicios: ServicioBarberia[]): string | null {
  let minimo: ServicioBarberia | null = null;
  for (const servicio of servicios) {
    if (!minimo || Number(servicio.precio) < Number(minimo.precio)) minimo = servicio;
  }
  return minimo?.precio ?? null;
}

function BotonAtras({
  alPresionar,
  flotante = false,
}: {
  alPresionar: () => void;
  flotante?: boolean;
}) {
  const { colores } = useTema();
  const margenes = useSafeAreaInsets();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={textos.volver}
      testID="boton-volver"
      onPress={() => {
        haptica.toque();
        alPresionar();
      }}
      style={[
        estilos.atras,
        { backgroundColor: colores.colorFondo },
        flotante && [estilos.atrasFlotante, { top: margenes.top + espacios.espacio2 }],
      ]}
    >
      <Icono nombre="atras" color={colores.colorTinta} tamano={20} />
    </Pressable>
  );
}

interface PropiedadesContenido {
  barberia: Detalle;
  servicios: ServicioBarberia[];
  barberos: BarberoBarberia[];
  aviso: ReactNode;
  alVolver: () => void;
  alReservarServicio: (servicioId: string) => void;
  alAbrirAsesor: () => void;
}

function Contenido({
  barberia,
  servicios,
  barberos,
  aviso,
  alVolver,
  alReservarServicio,
  alAbrirAsesor,
}: PropiedadesContenido) {
  const { colores } = useTema();
  const reducir = useReducedMotion();
  const [pestana, setPestana] = useState<Pestana>('servicios');
  const nombresServicios = new Map(servicios.map((s) => [s.id, s.nombre]));
  const estado = barberia.abierta ? textos.explorar.abierta : textos.explorar.cerrada;

  return (
    <>
      <View style={estilos.portada}>
        {barberia.urlPortada ? (
          <Image
            accessible={false}
            source={{ uri: barberia.urlPortada }}
            contentFit="cover"
            transition={reducir ? 0 : movimiento.duracionBase}
            style={[StyleSheet.absoluteFill, { backgroundColor: colores.colorSuperficie }]}
            testID="portada-barberia"
          />
        ) : (
          <PortadaVacia alto={ALTO_PORTADA} />
        )}
        <View style={[estilos.corte, { backgroundColor: colores.colorFondo }]} />
        <View style={estilos.filo}>
          <CorteDiagonal ancho={FILO.ancho} retraso={movimiento.duracionRapida} sentido="baja" />
        </View>
        <BotonAtras alPresionar={alVolver} flotante />
      </View>

      <View style={estilos.cuerpo}>
        {aviso}
        <Entrada indice={0}>
          <View style={estilos.datos}>
            <View style={estilos.estadoBarberia}>
              <View
                style={[
                  estilos.punto,
                  {
                    backgroundColor: barberia.abierta
                      ? colores.colorExito
                      : colores.colorTextoSecundario,
                  },
                ]}
              />
              <Text style={[tipografia.ayudaFuerte, { color: colores.colorTextoSecundario }]}>
                {estado}
              </Text>
            </View>
            <Text
              accessibilityRole="header"
              style={[tipografia.tituloDetalle, { color: colores.colorTinta }]}
            >
              {barberia.nombre}
            </Text>
            <View style={estilos.meta}>
              <Icono nombre="ubicacion" color={colores.colorAcentoTexto} tamano={16} />
              <Text
                style={[
                  tipografia.detalle,
                  estilos.metaTexto,
                  { color: colores.colorTextoSecundario },
                ]}
              >
                {barberia.direccion}
              </Text>
            </View>
            {barberia.telefono ? (
              <Text
                accessibilityLabel={t.telefono(barberia.telefono)}
                selectable
                style={[tipografia.detalle, estilos.cifra, { color: colores.colorTextoSecundario }]}
              >
                {barberia.telefono}
              </Text>
            ) : null}
            {barberia.descripcion ? (
              <Text style={[tipografia.textoChico, { color: colores.colorTinta }]}>
                {barberia.descripcion}
              </Text>
            ) : null}
          </View>
        </Entrada>

        <Entrada indice={1}>
          <AccesoAsesor alPresionar={alAbrirAsesor} />
        </Entrada>

        <Entrada indice={1}>
          <Pestanas opciones={PESTANAS} activa={pestana} alElegir={setPestana} testID="pestanas" />
        </Entrada>

        {/* La clave hace que el contenido de cada pestaña entre de nuevo (D-26). */}
        <Entrada key={pestana} indice={2}>
          {pestana === 'servicios' ? (
            <Lista testID="seccion-servicios">
              {servicios.length === 0 ? (
                <Vacio texto={t.sinServicios} />
              ) : (
                servicios.map((servicio) => (
                  <Separada key={servicio.id}>
                    <FilaServicio
                      servicio={servicio}
                      accion={t.reservarServicio}
                      pista={t.pistaServicio}
                      alPresionar={() => alReservarServicio(servicio.id)}
                    />
                  </Separada>
                ))
              )}
            </Lista>
          ) : pestana === 'barberos' ? (
            <Lista testID="seccion-barberos">
              {barberos.length === 0 ? (
                <Vacio texto={t.sinBarberos} />
              ) : (
                barberos.map((barbero) => (
                  <Separada key={barbero.id}>
                    <FilaBarbero
                      barbero={barbero}
                      servicios={barbero.servicios
                        .map((servicioId) => nombresServicios.get(servicioId))
                        .filter((nombre): nombre is string => nombre !== undefined)}
                    />
                  </Separada>
                ))
              )}
            </Lista>
          ) : (
            <View style={estilos.horario}>
              <Lista testID="seccion-horario">
                {ORDEN_DIAS.map((dia) => (
                  <Separada key={dia}>
                    <FilaHorario
                      dia={dia}
                      horarios={barberia.horarios.filter((h) => h.diaSemana === dia)}
                    />
                  </Separada>
                ))}
              </Lista>
              {barberia.cierres.length > 0 ? (
                <View style={estilos.cierres} testID="seccion-cierres">
                  <Text
                    accessibilityRole="header"
                    style={[tipografia.etiqueta, { color: colores.colorTextoSecundario }]}
                  >
                    {t.cierres}
                  </Text>
                  <Lista>
                    {barberia.cierres.map((cierre, indice) => {
                      const [desde, hasta] = rangoLocal(
                        cierre.iniciaEn,
                        cierre.terminaEn,
                        barberia.zonaHoraria,
                      );
                      return (
                        <Separada key={`${cierre.iniciaEn}-${indice}`}>
                          <Text
                            style={[
                              tipografia.textoChico,
                              estilos.filaSimple,
                              estilos.cifra,
                              { color: colores.colorTinta },
                            ]}
                          >
                            {t.cierre(desde, hasta)}
                          </Text>
                        </Separada>
                      );
                    })}
                  </Lista>
                </View>
              ) : null}
            </View>
          )}
        </Entrada>
      </View>
    </>
  );
}

// Abre el asesor de estilo con esta barbería (asesor.md, Pantallas: acceso propio desde el detalle).
function AccesoAsesor({ alPresionar }: { alPresionar: () => void }) {
  const { colores } = useTema();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${t.asesor}. ${t.asesorDetalle}`}
      accessibilityHint={textos.asesor.pistaBarberia}
      onPress={() => {
        haptica.toque();
        alPresionar();
      }}
      style={({ pressed }) => [
        estilos.asesor,
        {
          backgroundColor: pressed ? colores.colorFondo : colores.colorSuperficie,
          borderColor: colores.colorBorde,
        },
      ]}
      testID="boton-abrir-asesor"
    >
      <Icono nombre="destello" color={colores.colorAcentoTexto} tamano={22} />
      <View style={estilos.asesorTexto}>
        <Text style={[tipografia.textoChicoFuerte, { color: colores.colorTinta }]}>{t.asesor}</Text>
        <Text style={[tipografia.detalle, { color: colores.colorTextoSecundario }]}>
          {t.asesorDetalle}
        </Text>
      </View>
      <Icono nombre="siguiente" color={colores.colorTextoSecundario} tamano={20} />
    </Pressable>
  );
}

function Lista({ testID, children }: { testID?: string; children: ReactNode }) {
  return <View testID={testID}>{children}</View>;
}

// Cada fila lleva su borde arriba (Figma 56:162).
function Separada({ children }: { children: ReactNode }) {
  const { colores } = useTema();
  return (
    <View style={[estilos.separador, { borderTopColor: colores.colorBorde }]}>{children}</View>
  );
}

function Vacio({ texto }: { texto: string }) {
  const { colores } = useTema();
  return (
    <Text
      style={[tipografia.textoChico, estilos.filaSimple, { color: colores.colorTextoSecundario }]}
    >
      {texto}
    </Text>
  );
}

// BUS-08: un día sin fila no atiende; la pausa va debajo del rango.
function FilaHorario({ dia, horarios }: { dia: number; horarios: HorarioBarberia[] }) {
  const { colores } = useTema();
  const nombre = t.dias[dia] ?? '';
  const etiqueta =
    horarios.length === 0
      ? t.etiquetaDiaCerrado(nombre)
      : [
          nombre,
          ...horarios.map((h) =>
            t.etiquetaRango(
              h.horaApertura,
              h.horaCierre,
              h.inicioPausa && h.finPausa ? [h.inicioPausa, h.finPausa] : undefined,
            ),
          ),
        ].join(', ');

  return (
    <View
      accessible
      accessibilityLabel={etiqueta}
      testID={`horario-${dia}`}
      style={estilos.filaHorario}
    >
      <Text style={[tipografia.cuerpoFuerte, estilos.dia, { color: colores.colorTinta }]}>
        {nombre}
      </Text>
      <View style={estilos.horas}>
        {horarios.length === 0 ? (
          <Text style={[tipografia.textoChico, { color: colores.colorTextoSecundario }]}>
            {t.cerradoDia}
          </Text>
        ) : (
          horarios.map((horario) => (
            <View key={horario.horaApertura} style={estilos.rango}>
              <Text style={[tipografia.textoChico, estilos.cifra, { color: colores.colorTinta }]}>
                {t.rango(horario.horaApertura, horario.horaCierre)}
              </Text>
              {horario.inicioPausa && horario.finPausa ? (
                <Text
                  style={[
                    tipografia.textoChico,
                    estilos.cifra,
                    { color: colores.colorTextoSecundario },
                  ]}
                >
                  {t.pausa(horario.inicioPausa, horario.finPausa)}
                </Text>
              ) : null}
            </View>
          ))
        )}
      </View>
    </View>
  );
}

// Misma forma que el detalle mientras cargan las tres consultas (D-26).
function EsqueletoDetalle({ alVolver }: { alVolver: () => void }) {
  const { colores } = useTema();
  return (
    <View
      accessibilityLabel={t.cargando}
      accessibilityRole="progressbar"
      style={[estilos.pantalla, { backgroundColor: colores.colorFondo }]}
      testID="esqueleto-detalle"
    >
      <Esqueleto alto={ALTO_PORTADA} radio={0} />
      <BotonAtras alPresionar={alVolver} flotante />
      <View style={[estilos.cuerpo, estilos.cuerpoEsqueleto]}>
        <Esqueleto ancho="30%" alto={tipografia.ayuda.lineHeight} />
        <Esqueleto ancho="75%" alto={tipografia.tituloPantalla.lineHeight} />
        <Esqueleto ancho="55%" alto={tipografia.detalle.lineHeight} />
        <Esqueleto alto={ALTO_PESTANAS} radio={radios.radioTotal} />
        {[0, 1, 2].map((fila) => (
          <View key={fila} style={estilos.filaEsqueleto}>
            <Esqueleto ancho="50%" alto={tipografia.cuerpoFuerte.lineHeight} />
            <Esqueleto ancho="80%" alto={tipografia.textoChico.lineHeight} />
          </View>
        ))}
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  pantalla: { flex: 1 },
  marco: { flex: 1, gap: espacios.espacio4, paddingHorizontal: espacios.espacio5 },
  contenido: { paddingBottom: espacios.espacio5 },
  estado: { gap: espacios.espacio4, paddingVertical: espacios.espacio5 },
  portada: { height: ALTO_PORTADA, overflow: 'hidden', width: '100%' },
  corte: {
    height: CORTE.alto,
    left: CORTE.izquierda,
    position: 'absolute',
    top: CORTE.arriba,
    transform: [{ rotate: CORTE.giro }],
    width: CORTE.ancho,
  },
  filo: { left: 0, position: 'absolute', top: FILO.arriba },
  atras: {
    alignItems: 'center',
    borderRadius: TAMANO_ATRAS / 2,
    height: TAMANO_ATRAS,
    justifyContent: 'center',
    width: TAMANO_ATRAS,
  },
  atrasFlotante: { left: espacios.espacio4, position: 'absolute' },
  cuerpo: {
    gap: espacios.espacio4,
    marginTop: -espacios.espacio5,
    paddingHorizontal: espacios.espacio5,
  },
  cuerpoEsqueleto: { marginTop: espacios.espacio4 },
  datos: { gap: espacios.espacio2 },
  estadoBarberia: { alignItems: 'center', flexDirection: 'row', gap: espacios.espacioIcono },
  punto: { borderRadius: TAMANO_PUNTO / 2, height: TAMANO_PUNTO, width: TAMANO_PUNTO },
  meta: { alignItems: 'center', flexDirection: 'row', gap: espacios.espacioIcono },
  metaTexto: { flexShrink: 1 },
  horario: { gap: espacios.espacio5 },
  asesor: {
    alignItems: 'center',
    borderRadius: radios.radioTarjeta,
    borderWidth: 1,
    flexDirection: 'row',
    gap: espacios.espacio3,
    minHeight: TAMANO_ATRAS,
    paddingHorizontal: espacios.espacioOpcion,
    paddingVertical: espacios.espacio3,
  },
  asesorTexto: { flex: 1, gap: espacios.espacio1 / 2 },
  cierres: { gap: espacios.espacio2 },
  separador: { borderTopWidth: 1 },
  filaSimple: { paddingVertical: espacios.espacio3 },
  filaHorario: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    gap: espacios.espacio3,
    paddingVertical: espacios.espacio3,
  },
  dia: { flexShrink: 0, minWidth: espacios.espacio7 * 2 },
  horas: { alignItems: 'flex-end', flex: 1, gap: espacios.espacio1 },
  rango: { alignItems: 'flex-end', gap: espacios.espacio1 },
  cifra: { fontVariant: ['tabular-nums'] },
  filaEsqueleto: { gap: espacios.espacio2, paddingVertical: espacios.espacio2 },
});
