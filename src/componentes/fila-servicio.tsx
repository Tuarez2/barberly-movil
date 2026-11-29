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
  // Texto de la acción a la derecha ("Reservar" en el detalle, 56:162).
  accion?: string;
}

// Servicio del catálogo (App 2.0, Figma 56:162, BUS-06): nombre, descripción corta, precio y
// duración, y la acción si se pide.
export function FilaServicio({ servicio, alPresionar, pista, accion }: PropiedadesFilaServicio) {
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
        <Text style={[tipografia.textoChico, estilos.cifra, { color: colores.colorTinta }]}>
          {textos.detalleBarberia.precioDuracion(precio, duracion)}
        </Text>
      </View>
      {accion ? (
        <Text style={[tipografia.cuerpoFuerte, { color: colores.colorTextoPrimario }]}>
          {accion}
        </Text>
      ) : null}
    </FilaPresionable>
  );
}

const estilos = StyleSheet.create({
  fila: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacio3,
    paddingVertical: espacios.espacio3,
  },
  datos: { flex: 1 },
  cifra: { fontVariant: ['tabular-nums'] },
});
