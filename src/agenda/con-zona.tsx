// Zona horaria de la barbería para Hoy y Semana (T9.9): la agenda no la trae, así que se pide con
// GET /barberias/:id. Sin ella no se dibuja ninguna fecha u hora: carga, o error con reintento. Nunca
// se supone una zona (ni la del teléfono ni la de Ecuador).
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { useBarberia } from '@/api/barberias';
import { Aviso } from '@/componentes/aviso';
import { Boton } from '@/componentes/boton';
import { PantallaCarga } from '@/componentes/pantalla-carga';
import { textos } from '@/textos';
import { mensajeDeError } from '@/textos/errores';
import { espacios } from '@/tema';

interface PropiedadesConZona {
  barberiaId: string;
  children: (zona: string) => ReactNode;
}

export function ConZona({ barberiaId, children }: PropiedadesConZona) {
  const barberia = useBarberia(barberiaId);
  const zona = barberia.data?.zonaHoraria;
  if (zona) return <>{children(zona)}</>;
  if (barberia.isError) {
    return (
      <View style={estilos.estado} testID="error-zona">
        <Aviso mensaje={mensajeDeError(barberia.error)} />
        <Boton
          etiqueta={textos.agenda.reintentar}
          tipo="secundario"
          cargando={barberia.isFetching}
          alPresionar={() => void barberia.refetch()}
          testID="boton-reintentar-zona"
        />
      </View>
    );
  }
  return <PantallaCarga mensaje={textos.cargaAgenda} />;
}

const estilos = StyleSheet.create({
  estado: { flex: 1, gap: espacios.espacio4, justifyContent: 'center', padding: espacios.espacio5 },
});
