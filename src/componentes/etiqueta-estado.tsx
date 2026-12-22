import { StyleSheet, Text, View } from 'react-native';

import { espacios, radios, tipografia, useTema } from '@/tema';
import type { ColoresTema } from '@/tema/colores';

export type TonoEtiquetaEstado = 'exito' | 'aviso' | 'neutro' | 'error';

// Un solo color por tono (D-120): lo usan la etiqueta, el sello del ticket y todo lo que muestre un
// estado de cita.
export function colorDeTono(tono: TonoEtiquetaEstado, colores: ColoresTema): string {
  if (tono === 'exito') return colores.colorExito;
  if (tono === 'aviso') return colores.colorAviso;
  if (tono === 'error') return colores.colorError;
  return colores.colorTextoSecundario;
}

interface PropiedadesEtiquetaEstado {
  texto: string;
  tono?: TonoEtiquetaEstado;
  // La pastilla de la App 2.0 (Figma 8:96, Mis citas) no lleva punto y es un poco más alta.
  conPunto?: boolean;
}

// Estado corto en una pastilla (Figma 8:106): abierta o cerrada, y luego los estados de una cita.
// Los tonos de una cita salen de `tonoEstadoCita` (D-120): verde, ámbar, rojo o neutro.
export function EtiquetaEstado({
  texto,
  tono = 'neutro',
  conPunto = true,
}: PropiedadesEtiquetaEstado) {
  const { colores } = useTema();
  const color = colorDeTono(tono, colores);

  return (
    <View
      style={[
        estilos.etiqueta,
        conPunto ? estilos.conPunto : estilos.sinPunto,
        { borderColor: color },
      ]}
    >
      {conPunto ? <View style={[estilos.punto, { backgroundColor: color }]} /> : null}
      <Text style={[tipografia.etiqueta, { color }]}>{texto}</Text>
    </View>
  );
}

const estilos = StyleSheet.create({
  etiqueta: {
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderRadius: radios.radioTotal,
    borderWidth: 1,
    flexDirection: 'row',
    gap: espacios.espacio1,
    paddingHorizontal: espacios.espacio2,
  },
  conPunto: { paddingVertical: 2 },
  sinPunto: { paddingVertical: espacios.espacio1 },
  punto: { borderRadius: radios.radioTotal, height: 6, width: 6 },
});
