import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import type { ServicioBarberia } from '@/api/contrato';
import { FotoTarjeta } from '@/componentes/foto-tarjeta';
import { FilaPresionable } from '@/componentes/fila-presionable';
import { Icono } from '@/componentes/icono';
import { textos } from '@/textos';
import { espacios, radios, tipografia, useTema } from '@/tema';

export const TAMANO_MINIATURA_SERVICIO = 72;
export const ALTO_MINIMO_FILA_SERVICIO = 96;
// Desde esta escala de letra el precio baja junto a la duración y la fila no se aprieta (D-122).
export const ESCALA_LETRA_GRANDE = 1.3;
// Borde de 1 en reposo y de 2 al elegirla; el relleno compensa el pixel para que la fila mida lo mismo
// y su contenido no se mueva al marcarla (D-122).
const BORDE_REPOSO = 1;
const BORDE_ELEGIDA = 2;

// La lista lleva columna de fotos solo si al menos un servicio tiene `urlMiniatura` (D-122).
export function algunServicioConFoto(servicios: readonly Pick<ServicioBarberia, 'urlMiniatura'>[]) {
  return servicios.some((servicio) => Boolean(servicio.urlMiniatura));
}

interface PropiedadesFilaServicio {
  servicio: ServicioBarberia;
  // Con él toda la fila es un botón.
  alPresionar?: () => void;
  pista?: string;
  // Filas elegibles: borde de tinta cuando está elegida. Sin él la fila no es elegible.
  seleccionada?: boolean;
  // `button` en el detalle (otro toque desmarca) y `radio` en los pasos de reserva y «Nueva cita».
  rol?: 'button' | 'radio';
  // Si hay columna de fotos en la lista; sin foto propia lleva un recuadro neutro del mismo tamaño.
  conFoto?: boolean;
  testID?: string;
}

// Servicio del catálogo, el mismo en el detalle de la barbería y en el paso Servicio (D-122): miniatura
// de 72, nombre, descripción y duración al centro y el precio a la derecha, sin flecha.
export function FilaServicio({
  servicio,
  alPresionar,
  pista,
  seleccionada,
  rol = 'button',
  conFoto = Boolean(servicio.urlMiniatura),
  testID = `fila-servicio-${servicio.id}`,
}: PropiedadesFilaServicio) {
  const { colores } = useTema();
  const { fontScale } = useWindowDimensions();
  const letraGrande = fontScale >= ESCALA_LETRA_GRANDE;
  const duracion = textos.detalleBarberia.duracion(servicio.duracionMinutos);
  const precio = textos.detalleBarberia.precio(servicio.precio);
  const descripcion = servicio.descripcion?.trim();
  const elegida = seleccionada === true;

  return (
    <FilaPresionable
      etiqueta={[servicio.nombre, descripcion, precio, duracion].filter(Boolean).join(', ')}
      pista={pista}
      alPresionar={alPresionar}
      rol={rol}
      seleccionada={seleccionada}
      testID={testID}
      estilo={[
        estilos.tarjeta,
        {
          backgroundColor: colores.colorSuperficie,
          borderColor: elegida ? colores.colorTinta : colores.colorBorde,
          borderWidth: elegida ? BORDE_ELEGIDA : BORDE_REPOSO,
          padding: espacios.espacio3 + (elegida ? 0 : BORDE_ELEGIDA - BORDE_REPOSO),
        },
      ]}
    >
      {conFoto ? (
        <FotoTarjeta
          urls={[servicio.urlMiniatura]}
          estilo={estilos.miniatura}
          respaldo={
            <View
              style={[estilos.miniatura, estilos.vacia, { backgroundColor: colores.colorFondo }]}
              testID={`foto-servicio-vacia-${servicio.id}`}
            >
              <Icono nombre="tijera" color={colores.colorTextoSecundario} tamano={24} />
            </View>
          }
          testID={`foto-servicio-${servicio.id}`}
        />
      ) : null}
      <View style={estilos.datos}>
        <Text
          numberOfLines={2}
          style={[tipografia.titulo, { color: colores.colorTinta }]}
          testID={`nombre-servicio-${servicio.id}`}
        >
          {servicio.nombre}
        </Text>
        {descripcion ? (
          <Text
            numberOfLines={2}
            style={[tipografia.textoChico, { color: colores.colorTextoSecundario }]}
          >
            {descripcion}
          </Text>
        ) : null}
        {letraGrande ? (
          <View style={estilos.precioDuracion} testID={`precio-duracion-${servicio.id}`}>
            <Text
              style={[tipografia.textoChicoFuerte, estilos.cifra, { color: colores.colorTinta }]}
            >
              {precio}
            </Text>
            <Text style={[tipografia.textoChico, { color: colores.colorTextoSecundario }]}>·</Text>
            <Text
              style={[
                tipografia.textoChico,
                estilos.cifra,
                { color: colores.colorTextoSecundario },
              ]}
            >
              {duracion}
            </Text>
          </View>
        ) : (
          <Text
            style={[tipografia.textoChico, estilos.cifra, { color: colores.colorTextoSecundario }]}
          >
            {duracion}
          </Text>
        )}
      </View>
      {letraGrande ? null : (
        <Text
          style={[tipografia.cuerpoFuerte, estilos.precio, { color: colores.colorTinta }]}
          testID={`precio-servicio-${servicio.id}`}
        >
          {precio}
        </Text>
      )}
    </FilaPresionable>
  );
}

const estilos = StyleSheet.create({
  tarjeta: {
    alignItems: 'center',
    borderRadius: radios.radioOpcion,
    flexDirection: 'row',
    gap: espacios.espacio3,
    minHeight: ALTO_MINIMO_FILA_SERVICIO,
  },
  miniatura: {
    aspectRatio: 1,
    borderRadius: radios.radioBoton,
    height: TAMANO_MINIATURA_SERVICIO,
    width: TAMANO_MINIATURA_SERVICIO,
  },
  vacia: { alignItems: 'center', justifyContent: 'center' },
  datos: { flex: 1, flexShrink: 1 },
  precio: { flexShrink: 0, fontVariant: ['tabular-nums'], textAlign: 'right' },
  cifra: { fontVariant: ['tabular-nums'] },
  precioDuracion: { columnGap: espacios.espacio1, flexDirection: 'row', flexWrap: 'wrap' },
});
