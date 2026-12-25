// D-141 (T10.304): «Cambiar de barbero» en la hoja del detalle de cita. Dice con quién es la cita y
// quién está libre ese día. Tocar no cambia nada: comprueba la hora y lleva a confirmar o a elegir.
import { StyleSheet, Text, View } from 'react-native';

import { useDisponibilidadDeBarberos } from '@/api/disponibilidad';
import type { BarberoBarberia, ConsultaDisponibilidad, Disponibilidad } from '@/api/contrato';
import { resumenCalificacionBarbero } from '@/api/resenas';
import { espacios, radios, tipografia, useTema } from '@/tema';
import { textos } from '@/textos';
import { cuandoLocal, fechaLocal, horaLocal } from '@/utilidades/fechas';
import { haptica } from '@/utilidades/haptica';

import { AvatarBarbero } from './avatar-barbero';
import { Icono } from './icono';
import { IndicadorEnCurso, useAnunciarEspera } from './indicador-en-curso';
import { RenglonEsqueleto } from './lineas-barberia';
import { Presionable, TonoPresion, usePresion } from './presion';
import { TituloDestacado } from './titulo-destacado';

const t = textos.detalleCita.cambiarBarbero;
const TAMANO_FLECHA = 18;
const ALTO_BARRA_ESQUELETO = 10;

export interface CitaQueCambia {
  citaId: string;
  barberiaId: string;
  servicioId: string;
  iniciaEn: string;
  zona: string;
}

// La misma consulta al abrir la vista y al tocar: comparten la clave de caché.
export function consultaOtroBarbero(
  cita: CitaQueCambia,
  barberoId: string,
): ConsultaDisponibilidad {
  return {
    servicioId: cita.servicioId,
    barberoId,
    fecha: fechaLocal(new Date(cita.iniciaEn), cita.zona),
    excluirCitaId: cita.citaId,
    considerarMisCitas: true,
  };
}

// Sin contar las que cruzan con otra cita del cliente. No dice «ocupado»: puede que no trabaje.
export function textoDisponibilidad(
  disponibilidad: Disponibilidad,
  iniciaEn: string,
  zona: string,
): string {
  const libres = disponibilidad.horarios.filter((horario) => !horario.cruzaConTuCita);
  const hora = horaLocal(iniciaEn, zona);
  if (libres.some((horario) => horario.iniciaEn === iniciaEn)) return t.libre(hora);
  const distancia = (otra: string) => Math.abs(Date.parse(otra) - Date.parse(iniciaEn));
  const [cercana] = [...libres].sort((a, b) => distancia(a.iniciaEn) - distancia(b.iniciaEn));
  return cercana ? t.otraHora(hora, horaLocal(cercana.iniciaEn, zona)) : t.sinHoras;
}

interface PropiedadesVista {
  cita: CitaQueCambia;
  // Los datos de la cita: su barbero puede no salir ya en el listado.
  actual: { nombreVisible: string; urlFoto: string | null };
  barberos: readonly BarberoBarberia[];
  validandoId: string | null;
  deshabilitado: boolean;
  alElegir: (barbero: BarberoBarberia) => void;
}

export function VistaCambiarBarbero({
  cita,
  actual,
  barberos,
  validandoId,
  deshabilitado,
  alElegir,
}: PropiedadesVista) {
  const { colores } = useTema();
  const consultas = useDisponibilidadDeBarberos(
    cita.barberiaId,
    barberos.map((barbero) => consultaOtroBarbero(cita, barbero.id)),
  );
  const cuando = cuandoLocal(cita.iniciaEn, cita.zona);

  return (
    <View style={estilos.vista} testID="hoja-cambiar-barbero-detalle">
      <View style={estilos.encabezado}>
        <TituloDestacado
          tramos={[t.titulo[0], { texto: t.titulo[1] }]}
          estilo={tipografia.tituloHoja}
        />
        <Text style={[tipografia.textoChico, { color: colores.colorTextoSecundario }]}>
          {t.ayuda}
        </Text>
      </View>
      <View
        accessible
        accessibilityLabel={`${t.ahora}, ${actual.nombreVisible}, ${cuando.dia}, ${cuando.hora}`}
        style={[estilos.actual, { borderBottomColor: colores.colorBorde }]}
        testID="barbero-actual"
      >
        <AvatarBarbero nombre={actual.nombreVisible} urlFoto={actual.urlFoto} />
        <View style={estilos.textos}>
          <Text style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}>{t.ahora}</Text>
          <Text style={[tipografia.cuerpoFuerte, { color: colores.colorTinta }]}>
            {actual.nombreVisible}
          </Text>
          <Text style={[tipografia.detalle, { color: colores.colorTextoSecundario }]}>
            {`${cuando.dia} · ${cuando.hora}`}
          </Text>
        </View>
      </View>
      {barberos.map((barbero, indice) => {
        const consulta = consultas[indice];
        // Sin red la consulta queda en pausa: como un fallo, sin la línea.
        const fallo = !consulta || consulta.isError || consulta.fetchStatus === 'paused';
        return (
          <OpcionCambioBarbero
            key={barbero.id}
            barbero={barbero}
            disponibilidad={
              consulta?.data && !consulta.isError
                ? textoDisponibilidad(consulta.data, cita.iniciaEn, cita.zona)
                : null
            }
            cargando={!fallo && consulta.data === undefined}
            validando={validandoId === barbero.id}
            deshabilitada={deshabilitado}
            alPresionar={() => alElegir(barbero)}
          />
        );
      })}
    </View>
  );
}

function OpcionCambioBarbero({
  barbero,
  disponibilidad,
  cargando,
  validando,
  deshabilitada,
  alPresionar,
}: {
  barbero: BarberoBarberia;
  disponibilidad: string | null;
  cargando: boolean;
  validando: boolean;
  deshabilitada: boolean;
  alPresionar: () => void;
}) {
  const { colores } = useTema();
  const presion = usePresion();
  const calificacion = resumenCalificacionBarbero(
    barbero.calificacionPromedio,
    barbero.totalResenas,
  ).texto;
  useAnunciarEspera(validando, textos.enCurso.comprobando);

  return (
    <Presionable
      accessibilityRole="button"
      accessibilityLabel={[barbero.nombreVisible, disponibilidad, calificacion]
        .filter(Boolean)
        .join(', ')}
      accessibilityState={{ disabled: deshabilitada, busy: validando }}
      disabled={deshabilitada}
      onPress={() => {
        haptica.toque();
        alPresionar();
      }}
      onPressIn={presion.alEntrar}
      onPressOut={presion.alSalir}
      estilo={[
        estilos.opcion,
        { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
      ]}
      estiloPresion={presion.estilo}
      testID={`opcion-barbero-${barbero.id}`}
    >
      <TonoPresion presion={presion} radio={radios.radioOpcion} />
      <AvatarBarbero nombre={barbero.nombreVisible} urlFoto={barbero.urlFoto} />
      <View style={estilos.textos}>
        <Text style={[tipografia.cuerpoFuerte, { color: colores.colorTinta }]}>
          {barbero.nombreVisible}
        </Text>
        {cargando ? (
          <RenglonEsqueleto estilo={tipografia.detalle} ancho="60%" alto={ALTO_BARRA_ESQUELETO} />
        ) : disponibilidad ? (
          <Text style={[tipografia.detalle, { color: colores.colorTinta }]}>{disponibilidad}</Text>
        ) : null}
        <Text style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}>
          {calificacion}
        </Text>
      </View>
      {validando ? (
        <View testID="comprobando-barbero">
          <IndicadorEnCurso color={colores.colorTinta} />
        </View>
      ) : (
        <Icono nombre="siguiente" color={colores.colorTextoSecundario} tamano={TAMANO_FLECHA} />
      )}
    </Presionable>
  );
}

const estilos = StyleSheet.create({
  vista: { gap: espacios.espacio3 },
  encabezado: { gap: espacios.espacio2 },
  actual: {
    alignItems: 'center',
    borderBottomWidth: 1,
    flexDirection: 'row',
    gap: espacios.espacio3,
    paddingBottom: espacios.espacio3,
  },
  opcion: {
    alignItems: 'center',
    borderRadius: radios.radioOpcion,
    borderWidth: 1,
    flexDirection: 'row',
    gap: espacios.espacio3,
    padding: espacios.espacio3,
  },
  textos: { flex: 1, gap: 2 },
});
