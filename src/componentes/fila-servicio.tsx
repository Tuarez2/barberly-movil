import { StyleSheet, Text, View } from 'react-native';

import type { ServicioBarberia } from '@/api/contrato';
import { FotoTarjeta } from '@/componentes/foto-tarjeta';
import { FilaPresionable } from '@/componentes/fila-presionable';
import { Icono } from '@/componentes/icono';
import { textos } from '@/textos';
import { espacios, radios, tipografia, useTema } from '@/tema';

interface PropiedadesFilaServicio {
  servicio: ServicioBarberia;
  // Con él toda la fila es un botón: en el detalle abre la reserva con este servicio (BUS-10).
  alPresionar?: () => void;
  pista?: string;
  // Opcional si alguna pantalla quiere texto explícito a la derecha; en el detalle va sin "Reservar".
  accion?: string;
}

// Servicio del catálogo (App 2.0, Figma 56:162, BUS-06, E4B.P T8.59): nombre, descripción corta,
// precio y duración; toda la fila es tocable sin repetir el botón rojo "Reservar".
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
      estilo={[
        estilos.tarjeta,
        { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
      ]}
    >
      <FotoTarjeta urls={[servicio.urlMiniatura]} testID={`foto-servicio-${servicio.id}`} />
      <View style={estilos.fila}>
        <View style={estilos.datos}>
          <Text style={[tipografia.titulo, { color: colores.colorTinta }]}>{servicio.nombre}</Text>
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
        ) : alPresionar ? (
          <Icono nombre="siguiente" color={colores.colorTextoSecundario} tamano={18} />
        ) : null}
      </View>
    </FilaPresionable>
  );
}

const estilos = StyleSheet.create({
  tarjeta: {
    borderRadius: radios.radioOpcion,
    borderWidth: 1,
    padding: espacios.espacio3,
    gap: espacios.espacio3,
  },
  fila: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacio3,
  },
  datos: { flex: 1 },
  cifra: { fontVariant: ['tabular-nums'] },
});
