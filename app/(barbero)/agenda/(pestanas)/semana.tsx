// Semana del barbero (App 2.0: Semana 77:1120; T4.6; AGE-02, AGE-11, D-26). GET
// /barberias/:id/agenda?desde&hasta (lunes a domingo) cada 30 s y al volver al primer plano:
// resumen de la semana, aviso de citas sin cerrar y un día por fila con su ocupación. Tocar un día
// abre su agenda en Hoy con `?fecha=AAAA-MM-DD`; allí tocar una cita abre su detalle (T4.7): Semana
// (77:1120) no lista citas sueltas.
import { useRouter } from 'expo-router';
import { type ComponentRef, useRef } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ConZona } from '@/agenda/con-zona';
import {
  fraccionOcupada,
  hoyLocal,
  ocupacionDia,
  resumenSemana,
  semanaDe,
  useAgenda,
  useAhora,
} from '@/agenda/agenda';
import { reintentarConRed, useEnLinea } from '@/api/conexion';
import { Aviso } from '@/componentes/aviso';
import { BandaSinConexion } from '@/componentes/banda-sin-conexion';
import { Boton } from '@/componentes/boton';
import { Entrada } from '@/componentes/entrada';
import { Esqueleto } from '@/componentes/esqueleto';
import { FilaDiaSemana } from '@/componentes/fila-dia-semana';
import { MARGEN_NAV_BARBERO } from '@/componentes/marco-nav-barbero';
import { PantallaCarga } from '@/componentes/pantalla-carga';
import { ResumenCifras } from '@/componentes/resumen-cifras';
import { SubirAlInicio } from '@/componentes/subir-al-inicio';
import { TituloDestacado } from '@/componentes/titulo-destacado';
import { useSesion } from '@/sesion/proveedor-sesion';
import { textos } from '@/textos';
import { mensajeDeError } from '@/textos/errores';
import { conAlfa, espacios, radios, tipografia, useTema } from '@/tema';
import { partesFecha } from '@/utilidades/fechas';

const t = textos.agenda;
const tSemana = textos.agenda.semana;

const DIAS_SEMANA = 7;
const ALTO_ESQUELETO_FILA = 58;
const ALFA_DESTACADO = 0.12;
const ALFA_BORDE_DESTACADO = 0.45;

export default function Semana() {
  const { activa } = useSesion();
  // El layout ya exige una membresía BARBERO elegida (AUT-09).
  if (!activa) return <PantallaCarga />;
  return (
    <ConZona barberiaId={activa.barberia.id}>
      {(zona) => <AgendaSemana barberiaId={activa.barberia.id} zona={zona} />}
    </ConZona>
  );
}

// "martes, 1 de diciembre" → "1 de diciembre".
const diaYMes = (fecha: string) => partesFecha(fecha).completa.split(', ').slice(1).join(', ');

// "23 al 29 de noviembre" o, si cambia el mes, "30 de noviembre al 6 de diciembre".
function rangoSemana(desde: string, hasta: string): string {
  const mismoMes = desde.slice(0, 7) === hasta.slice(0, 7);
  return tSemana.rango(mismoMes ? partesFecha(desde).dia : diaYMes(desde), diaYMes(hasta));
}

// `zona`: la de la barbería; el "hoy" y la semana se calculan en ella, nunca en la del teléfono.
function AgendaSemana({ barberiaId, zona }: { barberiaId: string; zona: string }) {
  const router = useRouter();
  const { colores } = useTema();
  const margenes = useSafeAreaInsets();
  const enLinea = useEnLinea();
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const ahora = useAhora();
  const hoy = hoyLocal(ahora, zona);
  const semana = semanaDe(hoy);
  const consulta = useAgenda(barberiaId, semana);

  const dias = consulta.data?.dias ?? [];
  const resumen = resumenSemana(dias, ahora);
  const ingresosSemana = consulta.data?.ingresos ?? '0.00';

  const contenido = () => {
    if (consulta.isPending && consulta.fetchStatus !== 'paused') {
      return (
        <View
          accessibilityLabel={t.cargando}
          accessibilityRole="progressbar"
          style={estilos.lista}
          testID="esqueleto-semana"
        >
          {Array.from({ length: DIAS_SEMANA }, (_, indice) => (
            <Esqueleto key={indice} alto={ALTO_ESQUELETO_FILA} radio={radios.radioTarjeta} />
          ))}
        </View>
      );
    }
    if (consulta.isError && !consulta.data && enLinea) {
      return (
        <View style={estilos.lista} testID="error-semana">
          <Aviso mensaje={mensajeDeError(consulta.error)} />
          <Boton
            etiqueta={t.reintentar}
            tipo="secundario"
            cargando={consulta.isFetching}
            alPresionar={() => void reintentarConRed(() => consulta.refetch())}
            testID="boton-reintentar"
          />
        </View>
      );
    }
    if (!enLinea && !consulta.data) {
      return (
        <View style={estilos.lista} testID="semana-sin-conexion">
          <Text style={[tipografia.cuerpoMedio, { color: colores.colorTextoSecundario }]}>
            {textos.sinConexion.mensaje}
          </Text>
        </View>
      );
    }
    return (
      <View style={estilos.lista}>
        {resumen.sinCerrar > 0 ? (
          <Aviso
            tipo="espera"
            mensaje={tSemana.sinCerrar(resumen.sinCerrar)}
            testID="aviso-sin-cerrar"
          />
        ) : null}
        {dias.map((dia, indice) => {
          const ocupacion = fraccionOcupada(ocupacionDia(dia));
          const cerrado = dia.jornada === null && dia.totalCitas === 0;
          const horario = dia.jornada ? tSemana.horario(dia.jornada.inicio, dia.jornada.fin) : null;
          const texto = cerrado ? tSemana.cerrado : tSemana.citas(dia.totalCitas);
          const partes = partesFecha(dia.fecha);
          return (
            <FilaDiaSemana
              key={dia.fecha}
              diaSemana={partes.diaSemana}
              dia={partes.dia}
              horario={horario}
              texto={texto}
              ocupacion={cerrado ? null : (ocupacion ?? 0)}
              esHoy={dia.fecha === hoy}
              etiqueta={tSemana.etiquetaDia(
                partes.completa,
                texto,
                cerrado || ocupacion === null ? '' : tSemana.porcentaje(ocupacion),
                horario,
              )}
              pista={tSemana.pistaDia}
              indice={indice}
              alPresionar={() =>
                router.push({ pathname: '/agenda/hoy', params: { fecha: dia.fecha } })
              }
              testID={`dia-${dia.fecha}`}
            />
          );
        })}
      </View>
    );
  };

  return (
    <View style={[estilos.pantalla, { backgroundColor: colores.colorFondo }]}>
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
            paddingTop: margenes.top + espacios.espacio5,
            paddingBottom: margenes.bottom + MARGEN_NAV_BARBERO,
          },
        ]}
      >
        <Entrada indice={0}>
          <View style={estilos.cabecera}>
            <Text style={[tipografia.bloque, { color: colores.colorAcentoTexto }]}>
              {rangoSemana(semana.desde, semana.hasta)}
            </Text>
            <TituloDestacado
              tramos={[tSemana.titulo[0], { texto: tSemana.titulo[1] }]}
              estilo={estilos.titulo}
              testID="titulo-semana"
            />
          </View>
        </Entrada>
        <BandaSinConexion actualizadoEn={consulta.dataUpdatedAt} zona={zona} />
        <Entrada indice={1}>
          <View style={estilos.resumenBloque}>
            <View style={estilos.filaDestacada}>
              <View
                accessible
                accessibilityLabel={t.etiquetaResumen(
                  String(resumen.porAtender),
                  t.resumen.porAtender,
                )}
                style={[
                  estilos.destacadoPorAtender,
                  {
                    backgroundColor: conAlfa(colores.colorAcento, ALFA_DESTACADO),
                    borderColor: conAlfa(colores.colorAcento, ALFA_BORDE_DESTACADO),
                  },
                ]}
                testID="resumen-semana-por-atender"
              >
                <Text style={[estilos.valorDestacado, { color: colores.colorAcentoTexto }]}>
                  {String(resumen.porAtender)}
                </Text>
                <Text style={[tipografia.cuerpoFuerte, { color: colores.colorTinta }]}>
                  {t.resumen.porAtender}
                </Text>
              </View>
              <View
                accessible
                accessibilityLabel={tSemana.etiquetaIngresos(ingresosSemana)}
                style={[
                  estilos.destacadoPorAtender,
                  {
                    backgroundColor: conAlfa(colores.colorExito, ALFA_DESTACADO),
                    borderColor: conAlfa(colores.colorExito, ALFA_BORDE_DESTACADO),
                  },
                ]}
                testID="resumen-semana-ingresos"
              >
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  style={[estilos.valorDestacado, { color: colores.colorExito }]}
                >
                  {tSemana.ingresosValor(ingresosSemana)}
                </Text>
                <Text style={[tipografia.cuerpoFuerte, { color: colores.colorTinta }]}>
                  {tSemana.ingresosEtiqueta}
                </Text>
              </View>
            </View>
            <ResumenCifras
              testID="resumen-semana"
              cifras={[
                {
                  clave: 'citas',
                  valor: String(resumen.citas),
                  texto: t.resumen.citas(resumen.citas),
                },
                {
                  clave: 'ocupacion',
                  valor:
                    resumen.ocupacion === null
                      ? tSemana.sinDato
                      : tSemana.porcentaje(resumen.ocupacion),
                  texto: t.resumen.ocupacion,
                  tono: 'exito',
                },
                {
                  clave: 'hechas',
                  valor: String(resumen.hechas),
                  texto: t.resumen.hechas,
                },
              ]}
            />
          </View>
        </Entrada>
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
  titulo: tipografia.tituloCita,
  resumenBloque: { gap: espacios.espacio2 },
  filaDestacada: { flexDirection: 'row', gap: espacios.espacio2 },
  destacadoPorAtender: {
    alignItems: 'baseline',
    borderRadius: radios.radioTarjeta,
    borderWidth: 1,
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: espacios.espacio2,
    paddingHorizontal: espacios.espacio3,
    paddingVertical: espacios.espacio3,
  },
  valorDestacado: { ...tipografia.tituloPantalla, fontVariant: ['tabular-nums'] },
  lista: { gap: espacios.espacio2 },
});
