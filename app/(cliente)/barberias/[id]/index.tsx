// Detalle de barbería (nodo 10:240, T2.13): datos, estado, horario semanal con pausa, cierres
// próximos, servicios y barberos, con Reservar fijo abajo (BUS-05 a BUS-08, BUS-10, HU-BUS-02, D-26).
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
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
import { Boton } from '@/componentes/boton';
import { Entrada } from '@/componentes/entrada';
import { Esqueleto } from '@/componentes/esqueleto';
import { EtiquetaEstado } from '@/componentes/etiqueta-estado';
import { FilaBarbero } from '@/componentes/fila-barbero';
import { PortadaVacia } from '@/componentes/fila-barberia';
import { FilaServicio } from '@/componentes/fila-servicio';
import { textos } from '@/textos';
import { rutaPaso } from '@/reserva/estado-reserva';
import { mensajeDeError } from '@/textos/errores';
import { espacios, movimiento, radios, tipografia, useTema } from '@/tema';
import { rangoLocal } from '@/utilidades/fechas';

const ALTO_PORTADA = 200;
// La semana empieza el lunes; diaSemana 0 es el domingo (busqueda.md, Modelo).
const ORDEN_DIAS = [1, 2, 3, 4, 5, 6, 0];
const t = textos.detalleBarberia;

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

  const cabecera = (
    <View style={estilos.volver}>
      <Boton etiqueta={textos.volver} tipo="texto" alPresionar={volver} testID="boton-volver" />
    </View>
  );

  const marco = (contenido: ReactNode) => (
    <View
      style={[
        estilos.marco,
        { backgroundColor: colores.colorFondo, paddingTop: margenes.top + espacios.espacio2 },
      ]}
    >
      {cabecera}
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
    return marco(<EsqueletoDetalle />);
  }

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
          />
        }
        contentContainerStyle={[
          estilos.contenido,
          { paddingTop: margenes.top + espacios.espacio2, paddingBottom: espacios.espacio5 },
        ]}
      >
        {cabecera}
        {refrescoFallido ? (
          <Aviso mensaje={mensajeDeError(refrescoFallido.error)} testID="error-refresco" />
        ) : null}
        <Contenido
          barberia={detalle.data}
          servicios={servicios.data}
          barberos={barberos.data}
          alReservarServicio={reservarServicio}
        />
      </ScrollView>
      <View
        style={[
          estilos.barraReservar,
          {
            backgroundColor: colores.colorFondo,
            borderTopColor: colores.colorBorde,
            paddingBottom: margenes.bottom + espacios.espacio3,
          },
        ]}
      >
        <Boton etiqueta={t.reservar} alPresionar={reservar} testID="boton-reservar" />
      </View>
    </View>
  );
}

interface PropiedadesContenido {
  barberia: Detalle;
  servicios: ServicioBarberia[];
  barberos: BarberoBarberia[];
  alReservarServicio: (servicioId: string) => void;
}

function Contenido({ barberia, servicios, barberos, alReservarServicio }: PropiedadesContenido) {
  const { colores } = useTema();
  const reducir = useReducedMotion();
  const nombresServicios = new Map(servicios.map((s) => [s.id, s.nombre]));
  const estado = barberia.abierta ? textos.explorar.abierta : textos.explorar.cerrada;

  return (
    <>
      <Entrada indice={0}>
        <View style={[estilos.portada, { borderColor: colores.colorBorde }]}>
          {barberia.urlPortada ? (
            <Image
              accessible={false}
              source={{ uri: barberia.urlPortada }}
              contentFit="cover"
              transition={reducir ? 0 : movimiento.duracionBase}
              style={[estilos.imagen, { backgroundColor: colores.colorSuperficie }]}
              testID="portada-barberia"
            />
          ) : (
            <PortadaVacia alto={ALTO_PORTADA} />
          )}
        </View>
      </Entrada>

      <Entrada indice={1}>
        <View style={estilos.datos}>
          <Text
            accessibilityRole="header"
            style={[tipografia.titulo, { color: colores.colorTinta }]}
          >
            {barberia.nombre}
          </Text>
          <EtiquetaEstado texto={estado} tono={barberia.abierta ? 'exito' : 'neutro'} />
          <Text style={[tipografia.cuerpo, { color: colores.colorTextoSecundario }]}>
            {barberia.direccion}
          </Text>
          {barberia.telefono ? (
            <Text
              accessibilityLabel={t.telefono(barberia.telefono)}
              selectable
              style={[tipografia.cuerpo, estilos.cifra, { color: colores.colorTextoSecundario }]}
            >
              {barberia.telefono}
            </Text>
          ) : null}
          {barberia.descripcion ? (
            <Text style={[tipografia.cuerpo, { color: colores.colorTinta }]}>
              {barberia.descripcion}
            </Text>
          ) : null}
        </View>
      </Entrada>

      <Entrada indice={2}>
        <Seccion titulo={t.horario} testID="seccion-horario">
          {ORDEN_DIAS.map((dia, indice) => (
            <FilaHorario
              key={dia}
              dia={dia}
              horarios={barberia.horarios.filter((h) => h.diaSemana === dia)}
              primera={indice === 0}
            />
          ))}
        </Seccion>
      </Entrada>

      {barberia.cierres.length > 0 ? (
        <Entrada indice={3}>
          <Seccion titulo={t.cierres} testID="seccion-cierres">
            {barberia.cierres.map((cierre, indice) => {
              const [desde, hasta] = rangoLocal(
                cierre.iniciaEn,
                cierre.terminaEn,
                barberia.zonaHoraria,
              );
              return (
                <Text
                  key={`${cierre.iniciaEn}-${indice}`}
                  style={[
                    tipografia.textoChico,
                    estilos.filaSimple,
                    estilos.cifra,
                    indice > 0 && estilos.separador,
                    { borderTopColor: colores.colorBorde, color: colores.colorTinta },
                  ]}
                >
                  {t.cierre(desde, hasta)}
                </Text>
              );
            })}
          </Seccion>
        </Entrada>
      ) : null}

      <Entrada indice={4}>
        <Seccion titulo={t.servicios} testID="seccion-servicios">
          {servicios.length === 0 ? (
            <Vacio texto={t.sinServicios} />
          ) : (
            servicios.map((servicio, indice) => (
              <Separada key={servicio.id} primera={indice === 0}>
                <FilaServicio
                  servicio={servicio}
                  pista={t.pistaServicio}
                  alPresionar={() => alReservarServicio(servicio.id)}
                />
              </Separada>
            ))
          )}
        </Seccion>
      </Entrada>

      <Entrada indice={5}>
        <Seccion titulo={t.barberos} testID="seccion-barberos">
          {barberos.length === 0 ? (
            <Vacio texto={t.sinBarberos} />
          ) : (
            barberos.map((barbero, indice) => (
              <Separada key={barbero.id} primera={indice === 0}>
                <FilaBarbero
                  barbero={barbero}
                  servicios={barbero.servicios
                    .map((servicioId) => nombresServicios.get(servicioId))
                    .filter((nombre): nombre is string => nombre !== undefined)}
                />
              </Separada>
            ))
          )}
        </Seccion>
      </Entrada>
    </>
  );
}

function Seccion({
  titulo,
  testID,
  children,
}: {
  titulo: string;
  testID: string;
  children: ReactNode;
}) {
  const { colores } = useTema();
  return (
    <View style={estilos.seccion} testID={testID}>
      <Text
        accessibilityRole="header"
        style={[tipografia.etiqueta, { color: colores.colorTextoSecundario }]}
      >
        {titulo}
      </Text>
      <View
        style={[
          estilos.tarjeta,
          { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
        ]}
      >
        {children}
      </View>
    </View>
  );
}

function Separada({ primera, children }: { primera: boolean; children: ReactNode }) {
  const { colores } = useTema();
  return (
    <View style={[!primera && estilos.separador, { borderTopColor: colores.colorBorde }]}>
      {children}
    </View>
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
function FilaHorario({
  dia,
  horarios,
  primera,
}: {
  dia: number;
  horarios: HorarioBarberia[];
  primera: boolean;
}) {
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
      style={[
        estilos.filaHorario,
        !primera && estilos.separador,
        { borderTopColor: colores.colorBorde },
      ]}
    >
      <Text style={[tipografia.textoChico, estilos.dia, { color: colores.colorTinta }]}>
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
function EsqueletoDetalle() {
  const { colores } = useTema();
  return (
    <View
      accessibilityLabel={t.cargando}
      accessibilityRole="progressbar"
      style={estilos.esqueleto}
      testID="esqueleto-detalle"
    >
      <Esqueleto alto={ALTO_PORTADA} radio={radios.radioTarjeta} />
      <View style={estilos.datos}>
        <Esqueleto ancho="70%" alto={tipografia.titulo.lineHeight} />
        <Esqueleto ancho="25%" alto={tipografia.etiqueta.lineHeight} radio={radios.radioTotal} />
        <Esqueleto ancho="85%" alto={tipografia.cuerpo.lineHeight} />
      </View>
      {[0, 1].map((bloque) => (
        <View key={bloque} style={estilos.seccion}>
          <Esqueleto ancho="30%" alto={tipografia.etiqueta.lineHeight} />
          <View
            style={[
              estilos.tarjeta,
              estilos.tarjetaEsqueleto,
              { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
            ]}
          >
            <Esqueleto ancho="90%" alto={tipografia.textoChico.lineHeight} />
            <Esqueleto ancho="75%" alto={tipografia.textoChico.lineHeight} />
            <Esqueleto ancho="80%" alto={tipografia.textoChico.lineHeight} />
          </View>
        </View>
      ))}
    </View>
  );
}

const estilos = StyleSheet.create({
  pantalla: { flex: 1 },
  marco: { flex: 1, paddingHorizontal: espacios.espacio4 },
  contenido: { gap: espacios.espacio5, paddingHorizontal: espacios.espacio4 },
  volver: {
    alignItems: 'flex-start',
    marginBottom: -espacios.espacio3,
    marginLeft: -espacios.espacio3,
  },
  estado: { gap: espacios.espacio4, paddingVertical: espacios.espacio5 },
  esqueleto: { gap: espacios.espacio5, paddingTop: espacios.espacio2 },
  portada: { borderRadius: radios.radioTarjeta, borderWidth: 1, overflow: 'hidden' },
  imagen: { height: ALTO_PORTADA, width: '100%' },
  datos: { gap: espacios.espacio2 },
  seccion: { gap: espacios.espacio2 },
  tarjeta: {
    borderRadius: radios.radioTarjeta,
    borderWidth: 1,
    paddingHorizontal: espacios.espacio4,
  },
  tarjetaEsqueleto: { gap: espacios.espacio3, paddingVertical: espacios.espacio4 },
  separador: { borderTopWidth: StyleSheet.hairlineWidth },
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
  barraReservar: {
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: espacios.espacio3,
    paddingHorizontal: espacios.espacio4,
    paddingTop: espacios.espacio3,
  },
});
