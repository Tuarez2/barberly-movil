// Mi disponibilidad del barbero (D-113, T10.139; AGE-08, ADM-06, RN-24, RN-26, D-41, D-44).
// Tarjeta única con los siete días, FranjaDia de 8 px sobre el eje del horario general, total neto
// semanal («59 h · 6 días»), «Hoy» en latón según la zona de la barbería, citas afectadas (RN-24)
// en tarjeta de aviso y ListaBloqueos + «Bloquear horario».
import { useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { duracionMinutos, horaDeMinutos, hoyLocal, useAhora } from '@/agenda/agenda';
import { fechaCorta, rutaBloquear } from '@/agenda/bloqueos';
import { ConZona } from '@/agenda/con-zona';
import { EncabezadoAgenda } from '@/agenda/encabezado';
import {
  DIAS,
  ejeHorarioSemanal,
  formatearHorasNetas,
  horarioDeBarbero,
  horarioGeneral,
  jornadaEfectivaDia,
  resumenSemanalHorario,
  rutaEditarDia,
  tramosHorarioDia,
} from '@/agenda/horarios';
import { ListaBloqueos } from '@/agenda/lista-bloqueos';
import { useEnLinea } from '@/api/conexion';
import type { CitaAfectada } from '@/api/contrato';
import { useHorariosBarbero, useResultadoHorario } from '@/api/horarios';
import { Aviso } from '@/componentes/aviso';
import { Boton } from '@/componentes/boton';
import { Esqueleto } from '@/componentes/esqueleto';
import { EstadoVacio } from '@/componentes/estado-vacio';
import { FilaPresionable } from '@/componentes/fila-presionable';
import { FondoBarraEstado } from '@/componentes/fondo-barra-estado';
import { FranjaDia } from '@/componentes/franja-dia';
import { Icono } from '@/componentes/icono';
import { PantallaCarga } from '@/componentes/pantalla-carga';
import { useSesion } from '@/sesion/proveedor-sesion';
import { textos } from '@/textos';
import { mensajeDeError } from '@/textos/errores';
import { conAlfa, espacios, radios, tipografia, useTema } from '@/tema';
import { fechaLocal, horaLocal } from '@/utilidades/fechas';
import { haptica } from '@/utilidades/haptica';

const t = textos.disponibilidad;
const TAMANO_NOTA = 14;
const TAMANO_FLECHA = 16;
const ALTO_ESQUELETO_TARJETA = 320;
const ALTO_FRANJA_DISPONIBILIDAD = 8;

export default function Disponibilidad() {
  const { activa, puedeEditarHorario } = useSesion();
  // El layout ya exige una membresía de barbero con barberoId (AUT-09, D-150).
  if (!activa || !activa.barberoId) return <PantallaCarga mensaje={textos.cargaAgenda} />;
  const barberoId = activa.barberoId;
  // T8.45: fechas y horas en la zonaHoraria de la barbería; sin ella, carga o error (sin suponerla).
  return (
    <ConZona barberiaId={activa.barberia.id}>
      {(zona) => (
        <ContenidoDisponibilidad
          barberiaId={activa.barberia.id}
          barberoId={barberoId}
          puedeEditarHorario={puedeEditarHorario}
          zona={zona}
        />
      )}
    </ConZona>
  );
}

function datosCitaAfectada(cita: CitaAfectada, zona: string) {
  const hora = horaLocal(cita.iniciaEn, zona);
  const fecha = fechaCorta(fechaLocal(new Date(cita.iniciaEn), zona));
  const duracion = textos.agenda.lista.duracionCorta(duracionMinutos(cita));
  return { hora, fecha, duracion };
}

function ContenidoDisponibilidad({
  barberiaId,
  barberoId,
  puedeEditarHorario,
  zona,
}: {
  barberiaId: string;
  barberoId: string;
  puedeEditarHorario: boolean;
  zona: string;
}) {
  const router = useRouter();
  const { modo, colores } = useTema();
  const enLinea = useEnLinea();
  const margenes = useSafeAreaInsets();
  const ahora = useAhora();
  const hoy = hoyLocal(ahora, zona);
  const diaSemanaHoy = new Date(`${hoy}T12:00:00Z`).getUTCDay();
  const consultaHorarios = useHorariosBarbero(barberiaId);
  const resultadoHorario = useResultadoHorario(barberiaId).data;

  const sinConexionHorarios =
    (consultaHorarios.isPending && consultaHorarios.fetchStatus === 'paused') ||
    (!enLinea && !consultaHorarios.data);
  const cargandoHorarios = consultaHorarios.isPending && consultaHorarios.fetchStatus !== 'paused';

  const generales = consultaHorarios.data ? horarioGeneral(consultaHorarios.data) : [];
  const propias =
    consultaHorarios.data && barberoId ? horarioDeBarbero(consultaHorarios.data, barberoId) : [];
  const resumenSemanal = consultaHorarios.data ? resumenSemanalHorario(generales, propias) : null;
  const ejeSemanal = ejeHorarioSemanal(generales, propias);

  const seccionHorario = () => {
    if (sinConexionHorarios) {
      return (
        <EstadoVacio
          icono="sinConexion"
          titulo={textos.sinConexion.titulo}
          mensaje={textos.sinConexion.mensaje}
          etiquetaAccion={textos.sinConexion.reintentar}
          alAccionar={() => void consultaHorarios.refetch()}
          testID="sin-conexion-horario"
        />
      );
    }
    if (cargandoHorarios) {
      return (
        <View
          accessibilityLabel={t.cargandoHorario}
          accessibilityRole="progressbar"
          style={estilos.lista}
          testID="esqueleto-horario"
        >
          <Esqueleto alto={ALTO_ESQUELETO_TARJETA} radio={radios.radioTarjeta} />
        </View>
      );
    }
    if (consultaHorarios.isError && !consultaHorarios.data) {
      return (
        <View style={estilos.lista} testID="error-horario">
          <Aviso mensaje={mensajeDeError(consultaHorarios.error)} />
          <Boton
            etiqueta={t.reintentar}
            tipo="secundario"
            cargando={consultaHorarios.isFetching}
            alPresionar={() => void consultaHorarios.refetch()}
            testID="boton-reintentar-horario"
          />
        </View>
      );
    }

    return (
      <View
        style={[
          estilos.tarjetaSemanal,
          { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
        ]}
        testID="lista-horario-semanal"
      >
        {DIAS.map((dia, indice) => {
          const fila = propias.find((otra) => otra.diaSemana === dia.numero);
          const general = generales.find((otra) => otra.diaSemana === dia.numero);
          const efectiva = jornadaEfectivaDia(fila, general);
          const esHoy = dia.numero === diaSemanaHoy;
          const textoPausas =
            efectiva.tramosPausa.length > 0
              ? efectiva.tramosPausa
                  .map((p) => t.pausa(horaDeMinutos(p.inicio), horaDeMinutos(p.fin)))
                  .join(' · ')
              : t.sinPausa;

          const resumenAccesible =
            efectiva.estado === 'noTrabaja'
              ? t.cerrado
              : efectiva.estado === 'barberiaCerrada'
                ? t.barberiaNoAbre
                : efectiva.estado === 'fueraDelGeneral' && fila
                  ? `${t.rango(fila.horaApertura, fila.horaCierre)}, ${t.fueraDeHorario}`
                  : fila
                    ? `${t.rango(fila.horaApertura, fila.horaCierre)}, ${textoPausas}`
                    : t.cerrado;
          const etiquetaFila = esHoy
            ? t.etiquetaDiaHoy(dia.nombre, resumenAccesible)
            : t.etiquetaDia(dia.nombre, resumenAccesible);

          const contenidoFila = (
            <>
              <View style={estilos.columnaDia}>
                <Text
                  numberOfLines={1}
                  style={[
                    tipografia.textoChicoFuerte,
                    {
                      color:
                        efectiva.estado === 'noTrabaja'
                          ? colores.colorTextoSecundario
                          : colores.colorTinta,
                    },
                  ]}
                >
                  {dia.nombre}
                </Text>
                {esHoy ? (
                  <Text
                    style={[tipografia.ayudaFuerte, { color: colores.colorAcentoTexto }]}
                    testID="etiqueta-hoy-disponibilidad"
                  >
                    {t.hoy}
                  </Text>
                ) : null}
              </View>

              {efectiva.estado !== 'barberiaCerrada' ? (
                <View style={estilos.columnaFranja}>
                  <FranjaDia
                    tramos={tramosHorarioDia(fila, general)}
                    inicio={ejeSemanal.inicio}
                    fin={ejeSemanal.fin}
                    alto={ALTO_FRANJA_DISPONIBILIDAD}
                    testID={`franja-disponibilidad-${dia.slug}`}
                  />
                </View>
              ) : null}

              <View
                style={[
                  estilos.columnaHoras,
                  efectiva.estado === 'barberiaCerrada' && estilos.columnaHorasExtendida,
                ]}
              >
                {efectiva.estado === 'noTrabaja' ? (
                  <Text style={[tipografia.textoChico, { color: colores.colorTextoSecundario }]}>
                    {t.cerrado}
                  </Text>
                ) : efectiva.estado === 'barberiaCerrada' ? (
                  <Text
                    style={[
                      tipografia.textoChicoFuerte,
                      estilos.textoDerecha,
                      { color: colores.colorAviso },
                    ]}
                    testID={`aviso-dia-${dia.slug}`}
                  >
                    {t.barberiaNoAbre}
                  </Text>
                ) : efectiva.estado === 'fueraDelGeneral' && fila ? (
                  <>
                    <Text
                      style={[
                        tipografia.textoChicoFuerte,
                        estilos.horasTexto,
                        estilos.textoDerecha,
                        { color: colores.colorTinta },
                      ]}
                    >
                      {t.rango(fila.horaApertura, fila.horaCierre)}
                    </Text>
                    <Text
                      style={[
                        tipografia.ayudaFuerte,
                        estilos.textoDerecha,
                        { color: colores.colorAviso },
                      ]}
                      testID={`aviso-dia-${dia.slug}`}
                    >
                      {t.fueraDeHorario}
                    </Text>
                  </>
                ) : fila ? (
                  <>
                    <Text
                      style={[
                        tipografia.textoChicoFuerte,
                        estilos.horasTexto,
                        estilos.textoDerecha,
                        { color: colores.colorTinta },
                      ]}
                    >
                      {t.rango(fila.horaApertura, fila.horaCierre)}
                    </Text>
                    <Text
                      style={[
                        tipografia.ayuda,
                        estilos.horasTexto,
                        estilos.textoDerecha,
                        { color: colores.colorTextoSecundario },
                      ]}
                    >
                      {textoPausas}
                    </Text>
                  </>
                ) : null}
              </View>

              {puedeEditarHorario ? (
                <Icono
                  nombre="siguiente"
                  color={colores.colorTextoSecundario}
                  tamano={TAMANO_FLECHA}
                />
              ) : null}
            </>
          );

          const estiloSeparador =
            indice > 0 ? [estilos.filaConBorde, { borderTopColor: colores.colorBorde }] : undefined;

          if (!puedeEditarHorario) {
            return (
              <View
                key={dia.slug}
                accessible
                accessibilityLabel={etiquetaFila}
                style={[estilos.filaDia, estiloSeparador]}
                testID={`dia-horario-${dia.slug}`}
              >
                {contenidoFila}
              </View>
            );
          }

          return (
            <FilaPresionable
              key={dia.slug}
              etiqueta={etiquetaFila}
              pista={t.pistaEditarDia}
              alPresionar={() => router.push(rutaEditarDia(dia.slug))}
              estilo={[estilos.filaDia, estiloSeparador]}
              testID={`dia-horario-${dia.slug}`}
            >
              {contenidoFila}
            </FilaPresionable>
          );
        })}
      </View>
    );
  };

  return (
    <View style={[estilos.raiz, { backgroundColor: colores.colorFondo }]}>
      <FondoBarraEstado />
      <ScrollView
        testID="pantalla-disponibilidad"
        contentContainerStyle={[
          estilos.contenido,
          { paddingTop: espacios.espacio5, paddingBottom: espacios.espacio5 },
        ]}
      >
        <EncabezadoAgenda titulo={t.titulo} />
        <View
          style={estilos.nota}
          testID={puedeEditarHorario ? 'disponibilidad-edicion-permitida' : undefined}
        >
          <Icono nombre="escudo" color={colores.colorTextoSecundario} tamano={TAMANO_NOTA} />
          <Text
            style={[tipografia.ayuda, estilos.textoNota, { color: colores.colorTextoSecundario }]}
          >
            {puedeEditarHorario ? t.notaConPermiso : t.nota}
          </Text>
        </View>

        {resultadoHorario && resultadoHorario.citasAfectadas.length === 0 ? (
          <Aviso
            tipo="informacion"
            mensaje={t.guardado(resultadoHorario.diaNombre)}
            testID="aviso-horario-guardado"
          />
        ) : null}

        {resultadoHorario && resultadoHorario.citasAfectadas.length > 0 ? (
          <View
            style={[
              estilos.afectadas,
              {
                backgroundColor: conAlfa(colores.colorAviso, modo === 'oscuro' ? 0.08 : 0.1),
                borderColor: conAlfa(colores.colorAviso, 0.35),
              },
            ]}
            testID="aviso-citas-afectadas"
          >
            <Text style={[tipografia.tituloTarjeta, { color: colores.colorAviso }]}>
              {t.citasAfectadasTitulo}
            </Text>
            <Text style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}>
              {t.citasAfectadasTexto}
            </Text>
            <View style={estilos.listaAfectadas}>
              {resultadoHorario.citasAfectadas.map((cita) => {
                const { hora, fecha, duracion } = datosCitaAfectada(cita, zona);
                return (
                  <Pressable
                    key={cita.id}
                    accessibilityRole="button"
                    accessibilityLabel={t.etiquetaCitaAfectada(hora, fecha, cita.servicio.nombre)}
                    onPress={() => {
                      haptica.toque();
                      router.push({
                        pathname: '/(barbero)/agenda/citas/[id]',
                        params: { id: cita.id },
                      });
                    }}
                    style={[
                      estilos.citaAfectada,
                      {
                        backgroundColor: colores.colorSuperficie,
                        borderColor: colores.colorBorde,
                      },
                    ]}
                    testID={`cita-afectada-${cita.id}`}
                  >
                    <View style={estilos.columnaHoraAfectada}>
                      <Text
                        style={[
                          tipografia.textoChicoFuerte,
                          estilos.horasTexto,
                          { color: colores.colorTinta },
                        ]}
                      >
                        {hora}
                      </Text>
                      <Text style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}>
                        {duracion}
                      </Text>
                    </View>
                    <View style={estilos.columnaDetalleAfectada}>
                      <Text style={[tipografia.textoChicoFuerte, { color: colores.colorTinta }]}>
                        {fecha}
                      </Text>
                      <Text style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}>
                        {cita.servicio.nombre}
                      </Text>
                    </View>
                    <Icono
                      nombre="siguiente"
                      color={colores.colorTextoSecundario}
                      tamano={TAMANO_FLECHA}
                    />
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}

        <View style={estilos.encabezadoSeccion}>
          <Text
            accessibilityRole="header"
            style={[tipografia.tituloSeccion, estilos.tituloSeccion, { color: colores.colorTinta }]}
          >
            {t.horarioSemanal}
          </Text>
          {resumenSemanal ? (
            <Text
              style={[
                tipografia.textoChicoFuerte,
                estilos.horasTexto,
                { color: colores.colorAcentoTexto },
              ]}
              testID="total-horario-semanal"
            >
              {t.resumenSemanal(
                formatearHorasNetas(resumenSemanal.minutosNetos),
                resumenSemanal.diasLaborables,
              )}
            </Text>
          ) : null}
        </View>
        {seccionHorario()}

        <Text
          accessibilityRole="header"
          style={[tipografia.tituloSeccion, { color: colores.colorTinta }]}
        >
          {t.bloqueos}
        </Text>
        <ListaBloqueos barberiaId={barberiaId} barberoId={barberoId} desde={hoy} zona={zona} />
      </ScrollView>
      <View
        style={[
          estilos.pie,
          {
            backgroundColor: colores.colorFondo,
            paddingBottom: margenes.bottom + espacios.espacio4,
          },
        ]}
      >
        <Boton
          etiqueta={t.bloquearHorario}
          alPresionar={() => router.push(rutaBloquear())}
          testID="boton-bloquear-horario"
        />
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  raiz: { flex: 1 },
  contenido: { flexGrow: 1, gap: espacios.espacio4, paddingHorizontal: espacios.espacio5 },
  nota: { alignItems: 'center', flexDirection: 'row', gap: espacios.espacioIcono },
  textoNota: { flex: 1 },
  encabezadoSeccion: {
    alignItems: 'baseline',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: espacios.espacio2,
    justifyContent: 'space-between',
  },
  tituloSeccion: { flexShrink: 1 },
  lista: { gap: espacios.espacio3 },
  tarjetaSemanal: {
    borderRadius: radios.radioTarjeta,
    borderWidth: 1,
    overflow: 'hidden',
  },
  filaDia: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacio3,
    minHeight: 56,
    paddingHorizontal: espacios.espacio4,
    paddingVertical: espacios.espacio3,
  },
  filaConBorde: { borderTopWidth: 1 },
  columnaDia: { gap: 2, minWidth: 74, maxWidth: 96 },
  columnaFranja: { flex: 1, minWidth: 48 },
  columnaHoras: { alignItems: 'flex-end', flexShrink: 1, gap: 2 },
  columnaHorasExtendida: { flex: 1 },
  horasTexto: { fontVariant: ['tabular-nums'] },
  textoDerecha: { textAlign: 'right' },
  afectadas: {
    borderRadius: radios.radioTarjeta,
    borderWidth: 1,
    gap: espacios.espacio2,
    padding: espacios.espacio4,
  },
  listaAfectadas: { gap: espacios.espacio2, paddingTop: espacios.espacio1 },
  citaAfectada: {
    alignItems: 'center',
    borderRadius: radios.radioBoton,
    borderWidth: 1,
    flexDirection: 'row',
    gap: espacios.espacio3,
    minHeight: 56,
    paddingHorizontal: espacios.espacio3,
    paddingVertical: espacios.espacio2,
  },
  columnaHoraAfectada: { gap: 2, minWidth: 48 },
  columnaDetalleAfectada: { flex: 1, gap: 2 },
  pie: { paddingHorizontal: espacios.espacio5, paddingTop: espacios.espacio3 },
});
