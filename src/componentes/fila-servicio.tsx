import { StyleSheet, Text, View } from 'react-native';

import type { ServicioBarberia } from '@/api/contrato';
import { FilaPresionable } from '@/componentes/fila-presionable';
import { textos } from '@/textos';
import { espacios, tipografia, useTema } from '@/tema';

interface PropiedadesFilaServicio {
  servicio: ServicioBarberia;
  // Con él la fila es un botón: en el detalle abre la reserva con este servicio (BUS-10).
  alPresionar?: () => void;
  pista?: string;
}

// Servicio del catálogo (Figma 10:221, BUS-06): nombre, descripción corta, duración y precio.
export function FilaServicio({ servicio, alPresionar, pista }: PropiedadesFilaServicio) {
  const { colores } = useTema();
  const duracion = textos.detalleBarberia.duracion(servicio.duracionMinutos);
  const precio = textos.detalleBarberia.precio(servicio.precio);

  return (
    <FilaPresionable
      etiqueta={textos.detalleBarberia.etiquetaServicio(servicio.nombre, duracion, precio)}
      pista={pista}
      alPresionar={alPresionar}
      testID={`fila-servicio-${servicio.id}`}
      estilo={estilos.fila}
    >
      <View style={estilos.datos}>
        <Text style={[tipografia.cuerpoFuerte, { color: colores.colorTinta }]}>
          {servicio.nombre}
        </Text>
        {servicio.descripcion ? (
          <Text
            numberOfLines={2}
            style={[tipografia.textoChico, { color: colores.colorTextoSecundario }]}
          >
            {servicio.descripcion}
          </Text>
        ) : null}
        <Text
          style={[tipografia.textoChico, estilos.cifra, { color: colores.colorTextoSecundario }]}
        >
          {duracion}
        </Text>
      </View>
      <Text style={[tipografia.cuerpoFuerte, estilos.cifra, { color: colores.colorTinta }]}>
        {precio}
      </Text>
    </FilaPresionable>
  );
}

const estilos = StyleSheet.create({
  fila: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    gap: espacios.espacio3,
    paddingVertical: espacios.espacio3,
  },
  datos: { flex: 1, gap: espacios.espacio1 },
  cifra: { fontVariant: ['tabular-nums'] },
});
