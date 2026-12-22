// Lista reutilizable de opciones de barbero para hojas de selección (reprogramar y detalle de cita,
// T10.133). Usa OpcionTarjeta con el promedio de reseñas de cada barbero.
import { StyleSheet, View } from 'react-native';

import type { BarberoBarberia } from '@/api/contrato';
import { resumenCalificacionBarbero } from '@/api/resenas';
import { espacios } from '@/tema';

import { OpcionTarjeta } from './opcion-tarjeta';

interface PropiedadesListaOpcionesBarbero {
  barberos: readonly BarberoBarberia[];
  seleccionadoId?: string | null;
  deshabilitado?: boolean;
  alElegir: (barbero: BarberoBarberia) => void;
}

export function ListaOpcionesBarbero({
  barberos,
  seleccionadoId = null,
  deshabilitado = false,
  alElegir,
}: PropiedadesListaOpcionesBarbero) {
  return (
    <View style={estilos.lista}>
      {barberos.map((opcion) => (
        <OpcionTarjeta
          key={opcion.id}
          titulo={opcion.nombreVisible}
          detalle={
            resumenCalificacionBarbero(opcion.calificacionPromedio, opcion.totalResenas).texto
          }
          seleccionada={opcion.id === seleccionadoId}
          deshabilitada={deshabilitado}
          alPresionar={() => alElegir(opcion)}
          testID={`opcion-barbero-${opcion.id}`}
        />
      ))}
    </View>
  );
}

const estilos = StyleSheet.create({
  lista: { gap: espacios.espacio2 },
});
