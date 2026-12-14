// Semana del barbero (App 2.0: Semana 77:1120; T4.6; AGE-02, AGE-11, D-26). GET
// /barberias/:id/agenda?desde&hasta (lunes a domingo) cada 30 s y al volver al primer plano:
// resumen de la semana, aviso de citas sin cerrar y un día por fila con su ocupación. Tocar un día
// abre su agenda en Hoy con `?fecha=AAAA-MM-DD`; allí tocar una cita abre su detalle (T4.7): Semana
// (77:1120) no lista citas sueltas.
import { useRouter } from 'expo-router';
import { type ComponentRef, useRef } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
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
import { type DiaAgenda, type MarcaCliente, MARCAS_CLIENTE } from '@/api/contrato';
import { Aviso } from '@/componentes/aviso';
import { BandaSinConexion } from '@/componentes/banda-sin-conexion';
import { Entrada } from '@/componentes/entrada';
import { Esqueleto } from '@/componentes/esqueleto';
import { EstadoError } from '@/componentes/estado-error';
import { EstadoVacio } from '@/componentes/estado-vacio';
import { FilaDiaSemana } from '@/componentes/fila-dia-semana';
import { MARGEN_NAV_BARBERO } from '@/componentes/marco-nav-barbero';
import { PantallaCarga } from '@/componentes/pantalla-carga';
import { ResumenCifras } from '@/componentes/resumen-cifras';
import { SubirAlInicio } from '@/componentes/subir-al-inicio';
import { TituloDestacado } from '@/componentes/titulo-destacado';
import { useSesion } from '@/sesion/proveedor-sesion';
import { textos } from '@/textos';
import { mensajeDeError } from '@/textos/errores';
import { espacios, radios, tipografia, useTema } from '@/tema';
import { partesFecha } from '@/utilidades/fechas';

const t = textos.agenda;
const tSemana = textos.agenda.semana;

const DIAS_SEMANA = 7;
const ALTO_ESQUELETO_FILA = 58;

// Horario habitual (moda) de la semana: el horario del día solo se muestra cuando difiere de este.
function horarioHabitualSemana(dias: readonly DiaAgenda[]): string | null {
  const conteos = new Map<string, number>();
  for (const dia of dias) {
    if (!dia.jornada) continue;
    const clave = tSemana.horario(dia.jornada.inicio, dia.jornada.fin);
    conteos.set(clave, (conteos.get(clave) ?? 0) + 1);
  }
  let mejor: string | null = null;
  let maximo = 0;
  for (const [clave, total] of conteos.entries()) {
    if (total > maximo) {
      maximo = total;
      mejor = clave;
    }
  }
  return mejor;
}

function marcaPrioritariaDia(dia: DiaAgenda): MarcaCliente | null {
  const presentes = new Set<MarcaCliente>();
  for (const cita of dia.citas) {
    if (cita.estado !== 'CANCELADA' && cita.marcaCliente) presentes.add(cita.marcaCliente);
  }
  return MARCAS_CLIENTE.find((m) => presentes.has(m)) ?? null;
}

function primeraCitaSinCerrarSemana(dias: readonly DiaAgenda[], ahora: Date): string | null {
  const ahoraMs = ahora.getTime();
  for (const dia of dias) {
    for (const cita of dia.citas) {
      if (
        (cita.estado === 'PENDIENTE' || cita.estado === 'CONFIRMADA') &&
        Date.parse(cita.terminaEn) <= ahoraMs
      ) {
        return cita.id;
      }
    }
  }
  return null;
}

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
  const horarioHabitual = horarioHabitualSemana(dias);
  const primeraSinCerrarId = primeraCitaSinCerrarSemana(dias, ahora);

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
      <View style={estilos.lista}>
        {resumen.sinCerrar > 0 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={tSemana.sinCerrar(resumen.sinCerrar)}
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
              mensaje={tSemana.sinCerrar(resumen.sinCerrar)}
              testID="aviso-sin-cerrar"
            />
          </Pressable>
        ) : null}
        {dias.map((dia, indice) => {
          const ocupacion = fraccionOcupada(ocupacionDia(dia));
          const cerrado = dia.jornada === null && dia.totalCitas === 0;
          const horarioDia = dia.jornada
            ? tSemana.horario(dia.jornada.inicio, dia.jornada.fin)
            : null;
          // T8.61: solo mostrar el horario del día cuando difiere del habitual de la semana.
          const horarioVisible =
            horarioDia && horarioHabitual && horarioDia !== horarioHabitual ? horarioDia : null;
          const texto = cerrado ? tSemana.cerrado : tSemana.citas(dia.totalCitas);
          const partes = partesFecha(dia.fecha);
          return (
            <FilaDiaSemana
              key={dia.fecha}
              diaSemana={partes.diaSemana}
              dia={partes.dia}
              horario={horarioVisible}
              texto={texto}
              ocupacion={cerrado ? null : (ocupacion ?? 0)}
              esHoy={dia.fecha === hoy}
              etiqueta={tSemana.etiquetaDia(
                partes.completa,
                texto,
                cerrado || ocupacion === null ? '' : tSemana.porcentaje(ocupacion),
                horarioVisible,
              )}
              pista={tSemana.pistaDia}
              indice={indice}
              marcaDestacada={marcaPrioritariaDia(dia)}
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
                clave: 'ganado',
                valor: tSemana.ingresosValor(ingresosSemana),
                texto: tSemana.ingresosEtiqueta,
                tono: 'acento',
              },
            ]}
          />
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
  lista: { gap: espacios.espacio2 },
});
