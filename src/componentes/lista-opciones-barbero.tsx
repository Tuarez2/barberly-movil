// Opciones de barbero de la hoja de Fecha y hora al reprogramar (T10.133): es una selección, con el
// actual marcado. Usa OpcionTarjeta con su foto y el promedio de reseñas.
import { StyleSheet, View } from 'react-native';

import type { BarberoBarberia } from '@/api/contrato';
import { resumenCalificacionBarbero } from '@/api/resenas';
import { espacios } from '@/tema';

import { AvatarBarbero } from './avatar-barbero';
import { OpcionTarjeta } from './opcion-tarjeta';

interface PropiedadesListaOpcionesBarbero {
  barberos: readonly BarberoBarberia[];
  seleccionadoId?: string | null;
  alElegir: (barbero: BarberoBarberia) => void;
}

export function ListaOpcionesBarbero({
  barberos,
  seleccionadoId = null,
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
          avatar={<AvatarBarbero nombre={opcion.nombreVisible} urlFoto={opcion.urlFoto} />}
          seleccionada={opcion.id === seleccionadoId}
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
