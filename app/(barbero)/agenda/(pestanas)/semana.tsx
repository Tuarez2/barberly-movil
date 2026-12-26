// Semana del barbero Premium (D-113, T10.136; App 2.0 77:1120; AGE-02, AGE-11, D-26).
// Navega ±12 semanas respecto a la semana actual en la zona horaria de la barbería, reutiliza
// ResumenDiaBarbero + ProgresoCitasDia y muestra cada día con FranjaDia sobre un eje semanal común.
// Volver a tocar la pestaña Semana estando ya enfocada regresa a la semana actual y sube al inicio.
import { useRouter } from 'expo-router';
import { type ComponentRef, useCallback, useRef, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { ConZona } from '@/agenda/con-zona';
import {
  esActiva,
  hoyLocal,
  LIMITE_SEMANAS_NAVEGACION,
  minutosEnDia,
  resumenSemana,
  semanaDesplazada,
  useAgenda,
  useAhora,
} from '@/agenda/agenda';
import {
  bloqueoQueCubreDia,
  calcularEjeSemana,
  calcularTramosDiaAgenda,
  jornadaHabitualDia,
  marcasHoraEje,
  minutosLibresDia,
  type EjeFranja,
} from '@/agenda/franja-dia';
import { ResumenDiaBarbero } from '@/agenda/resumen-dia-barbero';
import { reintentarConRed, useEnLinea } from '@/api/conexion';
import type { DiaAgenda } from '@/api/contrato';
import { useHorariosBarbero } from '@/api/horarios';
import { Aviso } from '@/componentes/aviso';
import { BandaSinConexion } from '@/componentes/banda-sin-conexion';
import { Entrada } from '@/componentes/entrada';
import { Esqueleto } from '@/componentes/esqueleto';
import { EstadoError } from '@/componentes/estado-error';
import { EstadoVacio } from '@/componentes/estado-vacio';
import {
  ANCHO_COLUMNA_FECHA_SEMANA,
  type DatoDerechoDia,
  FilaDiaSemana,
} from '@/componentes/fila-dia-semana';
import { FondoBarraEstado } from '@/componentes/fondo-barra-estado';
import { Icono } from '@/componentes/icono';
import { useMargenNavFlotante } from '@/componentes/marco-nav-flotante';
import { PantallaCarga } from '@/componentes/pantalla-carga';
import { SubirAlInicio, useAlRetocarPestana } from '@/componentes/subir-al-inicio';
import { TituloDestacado } from '@/componentes/titulo-destacado';
import { useSesion } from '@/sesion/proveedor-sesion';
import { textos } from '@/textos';
import { mensajeDeError } from '@/textos/errores';
import { conAlfa, espacios, radios, tipografia, useTema } from '@/tema';
import { partesFecha } from '@/utilidades/fechas';
import { haptica } from '@/utilidades/haptica';

const t = textos.agenda;
const tSemana = textos.agenda.semana;

const DIAS_SEMANA = 7;
const ALTO_ESQUELETO_RESUMEN = 136;
const ALTO_ESQUELETO_FILA = 62;
const TAMANO_FLECHA_SEMANA = 44;
const TAMANO_ICONO_FLECHA = 18;
const ANCHO_ICONO_DERECHA_FILA = 16;

// Unificado con el aviso y las filas: usa exclusivamente `pendienteDeCierre` (RN-20, D-113).
function primeraCitaSinCerrarSemana(dias: readonly DiaAgenda[]): string | null {
  for (const dia of dias) {
    for (const cita of dia.citas) {
      if (cita.pendienteDeCierre) return cita.id;
    }
  }
  return null;
}

function datoDerechoDeDia({
  dia,
  hoy,
  ahora,
  zona,
}: {
  dia: DiaAgenda;
  hoy: string;
  ahora: Date;
  zona: string;
}): DatoDerechoDia | null {
  const sinCerrarDia = dia.citas.filter((cita) => cita.pendienteDeCierre).length;
  if (sinCerrarDia > 0) {
    return { texto: tSemana.sinCerrarDia(sinCerrarDia), tono: 'aviso' };
  }

  if (dia.fecha < hoy) {
    // Día pasado sin citas: nada a la derecha (nunca "$0.00").
    if (dia.totalCitas === 0 || dia.ingresos === null) return null;
    return { texto: tSemana.ingresosValor(dia.ingresos), tono: 'secundario' };
  }

  if (dia.fecha === hoy) {
    const instante = ahora.getTime();
    const porAtender = dia.citas.filter(
      (cita) => esActiva(cita) && Date.parse(cita.terminaEn) > instante,
    ).length;
    if (porAtender === 0) return null;
    return { texto: tSemana.porAtenderCorto(porAtender), tono: 'tinta' };
  }

  const libres = minutosLibresDia(dia, ahora, zona);
  const textoLibre = tSemana.tiempoLibre(libres);
  return textoLibre ? { texto: textoLibre, tono: 'secundario' } : null;
}

export default function Semana() {
  const { activa } = useSesion();
  // El layout ya exige una membresía de barbero con barberoId (AUT-09, D-150).
  if (!activa || !activa.barberoId) return <PantallaCarga mensaje={textos.cargaAgenda} />;
  const barberoId = activa.barberoId;
  return (
    <ConZona barberiaId={activa.barberia.id}>
      {(zona) => <AgendaSemana barberiaId={activa.barberia.id} barberoId={barberoId} zona={zona} />}
    </ConZona>
  );
}

// "martes, 1 de diciembre" → "1 de diciembre".
const diaYMes = (fecha: string) => partesFecha(fecha).completa.split(', ').slice(1).join(', ');

// "21 al 27 de diciembre" o, si cambia el mes, "28 de diciembre al 3 de enero".
function rangoSemana(desde: string, hasta: string): string {
  const mismoMes = desde.slice(0, 7) === hasta.slice(0, 7);
  return tSemana.rango(mismoMes ? partesFecha(desde).dia : diaYMes(desde), diaYMes(hasta));
}

function MarcasHoraSemana({ eje }: { eje: EjeFranja }) {
  const { colores } = useTema();
  const marcas = marcasHoraEje(eje);
  const total = eje.fin - eje.inicio;
  if (marcas.length === 0 || total <= 0) return null;

  return (
    <View
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={estilos.marcasContenedor}
      testID="marcas-hora-semana"
    >
      <View style={estilos.marcasPista}>
        {marcas.map((minutos) => {
          const izquierda = ((minutos - eje.inicio) / total) * 100;
          const etiqueta = String(Math.floor(minutos / 60)).padStart(2, '0');
          return (
            <Text
              key={minutos}
              maxFontSizeMultiplier={1.2}
              style={[
                tipografia.ayuda,
                estilos.marcaHora,
                {
                  color: colores.colorTextoSecundario,
                  left: `${Math.max(0, Math.min(izquierda, 92))}%`,
                },
              ]}
            >
              {etiqueta}
            </Text>
          );
        })}
      </View>
    </View>
  );
}

function LeyendaSemana({ mostrarAhora }: { mostrarAhora: boolean }) {
  const { colores, modo } = useTema();
  const colorNoDisponible = conAlfa(colores.colorTextoSecundario, modo === 'oscuro' ? 0.4 : 0.33);

  return (
    <View
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={estilos.leyenda}
      testID="leyenda-semana"
    >
      <View style={estilos.leyendaItem}>
        <View style={[estilos.muestraBloque, { backgroundColor: colores.colorAcentoTexto }]} />
        <Text style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}>
          {tSemana.leyenda.citas}
        </Text>
      </View>
      <View style={estilos.leyendaItem}>
        <View style={[estilos.muestraBloque, { backgroundColor: colorNoDisponible }]} />
        <Text style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}>
          {tSemana.leyenda.pausaOBloqueo}
        </Text>
      </View>
      {mostrarAhora ? (
        <View style={estilos.leyendaItem} testID="leyenda-semana-ahora">
          <View style={[estilos.muestraAhora, { backgroundColor: colores.colorPrimario }]} />
          <Text style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}>
            {tSemana.leyenda.ahora}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

// `zona`: la de la barbería; el "hoy" y la semana se calculan en ella, nunca en la del teléfono.
function AgendaSemana({
  barberiaId,
  barberoId,
  zona,
}: {
  barberiaId: string;
  barberoId: string;
  zona: string;
}) {
  const router = useRouter();
  const { colores } = useTema();
  const margenNav = useMargenNavFlotante();
  const enLinea = useEnLinea();
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const [desplazamiento, setDesplazamiento] = useState(0);

  const volverASemanaActual = useCallback(() => {
    setDesplazamiento(0);
  }, []);
  useAlRetocarPestana(volverASemanaActual);

  const ahora = useAhora();
  const hoy = hoyLocal(ahora, zona);
  const ahoraMinutos = minutosEnDia(ahora.toISOString(), hoy, zona);
  const semana = semanaDesplazada(hoy, desplazamiento);
  const esSemanaActual = desplazamiento === 0;
  const esSemanaPasada = desplazamiento < 0;
  const consulta = useAgenda(barberiaId, { ...semana, barberoId }, { otraSemana: !esSemanaActual });
  // Horario habitual en segundo plano (D-113): si aún no carga o falla sin conexión, se respalda
  // con la regla de 24 h sin bloquear ni mostrar error.
  const consultaHorarios = useHorariosBarbero(barberiaId);

  const dias = consulta.data?.dias ?? [];
  const resumen = resumenSemana(dias, ahora);
  const ingresosSemana = consulta.data?.ingresos ?? '0.00';
  const primeraSinCerrarId = primeraCitaSinCerrarSemana(dias);
  const eje = calcularEjeSemana(dias, zona);

  const puedeAnterior = desplazamiento > -LIMITE_SEMANAS_NAVEGACION;
  const puedeSiguiente = desplazamiento < LIMITE_SEMANAS_NAVEGACION;

  const moverSemana = (delta: number) => {
    haptica.toque();
    setDesplazamiento((actual) =>
      Math.max(-LIMITE_SEMANAS_NAVEGACION, Math.min(LIMITE_SEMANAS_NAVEGACION, actual + delta)),
    );
  };

  const contenido = () => {
    if (consulta.isPending && consulta.fetchStatus !== 'paused') {
      return (
        <View
          accessibilityLabel={t.cargando}
          accessibilityRole="progressbar"
          style={estilos.lista}
          testID="esqueleto-semana"
        >
          <Esqueleto alto={ALTO_ESQUELETO_RESUMEN} radio={radios.radioTarjeta} />
          {Array.from({ length: DIAS_SEMANA }, (_, indice) => (
            <Esqueleto key={indice} alto={ALTO_ESQUELETO_FILA} radio={radios.radioTarjeta} />
          ))}
        </View>
      );
    }
    if (consulta.isError && !consulta.data && enLinea) {
      return (
        <EstadoError
          mensaje={mensajeDeError(consulta.error)}
          etiquetaReintentar={t.reintentar}
          cargando={consulta.isFetching}
          alReintentar={() => void reintentarConRed(() => consulta.refetch())}
          testID="error-semana"
          testIDReintentar="boton-reintentar"
        />
      );
    }
    if (!enLinea && !consulta.data) {
      return (
        <EstadoVacio
          icono="sinConexion"
          mensaje={textos.sinConexion.mensaje}
          testID="semana-sin-conexion"
        />
      );
    }
    return (
      <View style={estilos.bloqueDatos}>
        <Entrada indice={1}>
          <ResumenDiaBarbero
            key={semana.desde}
            resumen={resumen}
            ingresos={ingresosSemana}
            animar
            ausentes={esSemanaPasada ? resumen.ausentes : undefined}
            ocupacion={resumen.ocupacion}
            testID="resumen-semana"
          />
        </Entrada>
        {resumen.sinCerrar > 0 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={tSemana.sinCerrar(resumen.sinCerrar, esSemanaActual)}
            accessibilityHint={t.pistaSinCerrar}
            onPress={() =>
              primeraSinCerrarId
                ? router.push({
                    pathname: '/(barbero)/agenda/citas/[id]',
                    params: { id: primeraSinCerrarId },
                  })
                : router.push('/(barbero)/agenda/citas-sin-cerrar')
            }
            testID="acceso-sin-cerrar-semana"
          >
            <Aviso
              tipo="espera"
              mensaje={tSemana.sinCerrar(resumen.sinCerrar, esSemanaActual)}
              testID="aviso-sin-cerrar"
            />
          </Pressable>
        ) : null}
        <View style={estilos.lista}>
          <MarcasHoraSemana eje={eje} />
          {dias.map((dia) => {
            const partes = partesFecha(dia.fecha);
            const esHoy = dia.fecha === hoy;
            const esPasado = dia.fecha < hoy;
            const sinJornadaNiCitas = dia.jornada === null && dia.totalCitas === 0;
            const jornadaHabitual = sinJornadaNiCitas
              ? jornadaHabitualDia(dia.fecha, consultaHorarios.data, barberoId)
              : null;
            const bloqueoDia = sinJornadaNiCitas
              ? bloqueoQueCubreDia(dia, zona, jornadaHabitual)
              : null;
            const horarioDia = dia.jornada
              ? tSemana.horario(dia.jornada.inicio, dia.jornada.fin)
              : null;

            const bloqueoTexto = bloqueoDia
              ? bloqueoDia.barberoId === null
                ? tSemana.todaBarberia(bloqueoDia.motivo)
                : tSemana.bloqueado(bloqueoDia.motivo)
              : null;
            const noTrabajasTexto = sinJornadaNiCitas && !bloqueoDia ? tSemana.noTrabajas : null;
            const textoCitas = sinJornadaNiCitas ? null : tSemana.citas(dia.totalCitas);
            const datoDerecho = sinJornadaNiCitas
              ? null
              : datoDerechoDeDia({ dia, hoy, ahora, zona });
            const tramos = sinJornadaNiCitas
              ? []
              : calcularTramosDiaAgenda({ dia, hoy, ahoraMinutos, zona });

            const textoEstadoAccesible = bloqueoTexto ?? noTrabajasTexto ?? textoCitas ?? '';
            return (
              <FilaDiaSemana
                key={dia.fecha}
                diaSemana={partes.diaSemana}
                dia={partes.dia}
                esHoy={esHoy}
                esPasado={esPasado}
                bloqueoTexto={bloqueoTexto}
                noTrabajasTexto={noTrabajasTexto}
                textoCitas={textoCitas}
                datoDerecho={datoDerecho}
                tramos={tramos}
                eje={eje}
                ahoraMinutos={esHoy ? ahoraMinutos : null}
                etiqueta={tSemana.etiquetaDia(
                  partes.completa,
                  textoEstadoAccesible,
                  datoDerecho?.texto ?? null,
                  horarioDia,
                )}
                pista={tSemana.pistaDia}
                alPresionar={() =>
                  router.push({ pathname: '/agenda/hoy', params: { fecha: dia.fecha } })
                }
                testID={`dia-${dia.fecha}`}
              />
            );
          })}
        </View>
        <LeyendaSemana mostrarAhora={esSemanaActual} />
      </View>
    );
  };

  return (
    <View style={[estilos.pantalla, { backgroundColor: colores.colorFondo }]}>
      <FondoBarraEstado />
      <SubirAlInicio referencia={scrollRef} />
      <ScrollView
        ref={scrollRef}
        testID="agenda-semana"
        refreshControl={
          <RefreshControl
            refreshing={consulta.isRefetching}
            onRefresh={() => void consulta.refetch()}
            colors={[colores.colorPrimario]}
            tintColor={colores.colorPrimario}
            progressBackgroundColor={colores.colorSuperficie}
          />
        }
        contentContainerStyle={[
          estilos.contenido,
          {
            paddingTop: espacios.espacio5,
            paddingBottom: margenNav,
          },
        ]}
      >
        <Entrada indice={0}>
          <View style={estilos.cabecera}>
            <Text
              style={[tipografia.bloque, estilos.rango, { color: colores.colorAcentoTexto }]}
              testID="rango-semana"
            >
              {rangoSemana(semana.desde, semana.hasta)}
            </Text>
            <TituloDestacado
              tramos={[tSemana.titulo[0], { texto: tSemana.titulo[1] }]}
              estilo={estilos.titulo}
              testID="titulo-semana"
            />
          </View>
        </Entrada>
        <View
          style={[
            estilos.selectorSemana,
            { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
          ]}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={tSemana.semanaAnterior}
            accessibilityState={{ disabled: !puedeAnterior }}
            disabled={!puedeAnterior}
            onPress={() => moverSemana(-1)}
            style={estilos.botonFlecha}
            testID="semana-anterior"
          >
            <Icono
              nombre="atras"
              color={puedeAnterior ? colores.colorTinta : colores.colorBorde}
              tamano={TAMANO_ICONO_FLECHA}
            />
          </Pressable>
          <Text
            numberOfLines={1}
            style={[
              tipografia.textoChicoFuerte,
              estilos.etiquetaSemana,
              { color: colores.colorTinta },
            ]}
            testID="etiqueta-semana"
          >
            {tSemana.etiquetaRelativa(desplazamiento)}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={tSemana.semanaSiguiente}
            accessibilityState={{ disabled: !puedeSiguiente }}
            disabled={!puedeSiguiente}
            onPress={() => moverSemana(1)}
            style={estilos.botonFlecha}
            testID="semana-siguiente"
          >
            <Icono
              nombre="siguiente"
              color={puedeSiguiente ? colores.colorTinta : colores.colorBorde}
              tamano={TAMANO_ICONO_FLECHA}
            />
          </Pressable>
        </View>
        <BandaSinConexion actualizadoEn={consulta.dataUpdatedAt} zona={zona} />
        {contenido()}
        {consulta.isRefetchError && consulta.data ? (
          <Aviso mensaje={mensajeDeError(consulta.error)} testID="error-refresco" />
        ) : null}
      </ScrollView>
    </View>
  );
}

const estilos = StyleSheet.create({
  pantalla: { flex: 1 },
  contenido: { flexGrow: 1, gap: espacios.espacio4, paddingHorizontal: espacios.espacio5 },
  cabecera: { gap: espacios.espacio1 },
  rango: { width: '100%' },
  titulo: tipografia.tituloCita,
  selectorSemana: {
    alignItems: 'center',
    borderRadius: radios.radioTarjeta,
    borderWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    minHeight: TAMANO_FLECHA_SEMANA,
    paddingHorizontal: espacios.espacio1,
  },
  botonFlecha: {
    alignItems: 'center',
    height: TAMANO_FLECHA_SEMANA,
    justifyContent: 'center',
    width: TAMANO_FLECHA_SEMANA,
  },
  etiquetaSemana: { flex: 1, textAlign: 'center' },
  bloqueDatos: { gap: espacios.espacio4 },
  lista: { gap: espacios.espacio2 },
  marcasContenedor: {
    height: 18,
    paddingLeft: espacios.espacioOpcion + ANCHO_COLUMNA_FECHA_SEMANA + espacios.espacio3,
    paddingRight: espacios.espacioOpcion + ANCHO_ICONO_DERECHA_FILA + espacios.espacio3,
  },
  marcasPista: { flex: 1, position: 'relative' },
  marcaHora: { fontVariant: ['tabular-nums'], position: 'absolute', top: 0 },
  leyenda: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: espacios.espacio4,
    paddingTop: espacios.espacio1,
  },
  leyendaItem: { alignItems: 'center', flexDirection: 'row', gap: espacios.espacioIcono },
  muestraBloque: { borderRadius: 2, height: 6, width: 14 },
  muestraAhora: { borderRadius: 1, height: 12, width: 2 },
});
