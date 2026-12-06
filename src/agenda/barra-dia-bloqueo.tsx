// Barra horizontal no interactiva del día en Bloquear horario: muestra la jornada de inicio a fin,
// las citas activas en gris y el bloqueo elegido en el color primario.
import { StyleSheet, Text, View } from 'react-native';

import { minutosDeHora } from '@/agenda/agenda';
import { esHoraValida, tramosCitasActivas } from '@/agenda/bloqueos';
import type { CitaAgenda, JornadaAgenda } from '@/api/contrato';
import { conAlfa, espacios, radios, tipografia, useTema } from '@/tema';
import { textos } from '@/textos';

interface PropiedadesBarraDiaBloqueo {
  jornada: JornadaAgenda;
  citas: readonly CitaAgenda[];
  fecha: string;
  zona: string;
  desde: string;
  hasta: string;
}

const ALTO_PISTA = 14;
const TAMANO_PUNTO = 8;
const ALFA_CITA = 0.38;

function porcentaje(valor: number, inicio: number, total: number): `${number}%` {
  const acotado = Math.max(0, Math.min(total, valor - inicio));
  return `${(acotado / total) * 100}%`;
}

export function BarraDiaBloqueo({
  jornada,
  citas,
  fecha,
  zona,
  desde,
  hasta,
}: PropiedadesBarraDiaBloqueo) {
  const { colores } = useTema();
  const t = textos.bloqueos.barraDia;
  const inicioJornada = minutosDeHora(jornada.inicio);
  const finJornada = minutosDeHora(jornada.fin);
  const duracionJornada = finJornada - inicioJornada;
  if (duracionJornada <= 0) return null;

  const citasVisibles = tramosCitasActivas(citas, fecha, zona)
    .map((tramo) => ({
      inicio: Math.max(inicioJornada, tramo.inicio),
      fin: Math.min(finJornada, tramo.fin),
    }))
    .filter((tramo) => tramo.fin > tramo.inicio);

  const bloqueoValido = esHoraValida(desde) && esHoraValida(hasta) && hasta > desde;
  const inicioBloqueo = bloqueoValido ? Math.max(inicioJornada, minutosDeHora(desde)) : null;
  const finBloqueo = bloqueoValido ? Math.min(finJornada, minutosDeHora(hasta)) : null;
  const mostrarBloqueo =
    inicioBloqueo !== null && finBloqueo !== null && finBloqueo > inicioBloqueo;

  const resumen = t.resumen(
    jornada.inicio,
    jornada.fin,
    t.citas(citasVisibles.length),
    mostrarBloqueo ? t.rangoBloqueo(desde, hasta) : null,
  );

  const colorCita = conAlfa(colores.colorTextoSecundario, ALFA_CITA);

  return (
    <View
      accessible
      accessibilityLabel={resumen}
      style={estilos.contenedor}
      testID="barra-dia-bloqueo"
    >
      <View
        style={[
          estilos.pista,
          { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
        ]}
      >
        {citasVisibles.map((tramo, indice) => (
          <View
            key={`${tramo.inicio}-${tramo.fin}-${indice}`}
            testID={`barra-cita-${indice}`}
            style={[
              estilos.segmento,
              {
                backgroundColor: colorCita,
                left: porcentaje(tramo.inicio, inicioJornada, duracionJornada),
                width: `${((tramo.fin - tramo.inicio) / duracionJornada) * 100}%`,
              },
            ]}
          />
        ))}
        {mostrarBloqueo ? (
          <View
            testID="barra-bloqueo-elegido"
            style={[
              estilos.segmento,
              {
                backgroundColor: colores.colorPrimario,
                left: porcentaje(inicioBloqueo, inicioJornada, duracionJornada),
                width: `${((finBloqueo - inicioBloqueo) / duracionJornada) * 100}%`,
              },
            ]}
          />
        ) : null}
      </View>

      <View style={estilos.pie}>
        <Text style={[tipografia.ayuda, estilos.hora, { color: colores.colorTextoSecundario }]}>
          {jornada.inicio}
        </Text>
        <View style={estilos.leyenda}>
          <View style={estilos.itemLeyenda}>
            <View style={[estilos.punto, { backgroundColor: colorCita }]} />
            <Text style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}>
              {t.leyendaCitas}
            </Text>
          </View>
          <View style={estilos.itemLeyenda}>
            <View style={[estilos.punto, { backgroundColor: colores.colorPrimario }]} />
            <Text style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}>
              {t.leyendaBloqueo}
            </Text>
          </View>
        </View>
        <Text style={[tipografia.ayuda, estilos.hora, { color: colores.colorTextoSecundario }]}>
          {jornada.fin}
        </Text>
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  contenedor: { gap: espacios.espacio2 },
  pista: {
    borderRadius: radios.radioTotal,
    borderWidth: 1,
    height: ALTO_PISTA,
    overflow: 'hidden',
    position: 'relative',
    width: '100%',
  },
  segmento: {
    bottom: 0,
    position: 'absolute',
    top: 0,
  },
  pie: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  hora: { fontVariant: ['tabular-nums'] },
  leyenda: { alignItems: 'center', flexDirection: 'row', gap: espacios.espacio3 },
  itemLeyenda: { alignItems: 'center', flexDirection: 'row', gap: espacios.espacio1 },
  punto: { borderRadius: radios.radioTotal, height: TAMANO_PUNTO, width: TAMANO_PUNTO },
});
