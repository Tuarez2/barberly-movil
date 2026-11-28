import { StyleSheet, Text, View } from 'react-native';

import { espacios, radios, tipografia, useTema } from '@/tema';

interface PropiedadesEtiquetaEstado {
  texto: string;
  tono?: 'exito' | 'neutro';
}

// Estado corto en una pastilla (Figma 8:106): abierta o cerrada, y luego los estados de una cita.
export function EtiquetaEstado({ texto, tono = 'neutro' }: PropiedadesEtiquetaEstado) {
  const { colores } = useTema();
  const color = tono === 'exito' ? colores.colorExito : colores.colorTextoSecundario;

  return (
    <View style={[estilos.etiqueta, { borderColor: color }]}>
      <View style={[estilos.punto, { backgroundColor: color }]} />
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
    paddingVertical: 2,
  },
  punto: { borderRadius: radios.radioTotal, height: 6, width: 6 },
});
