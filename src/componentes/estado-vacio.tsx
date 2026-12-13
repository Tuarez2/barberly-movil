import { type StyleProp, StyleSheet, Text, View, type ViewStyle } from 'react-native';

import { espacios, tipografia, useTema } from '@/tema';

import { Boton } from './boton';
import { Icono, type NombreIcono } from './icono';

interface PropiedadesEstadoVacio {
  icono: NombreIcono;
  titulo?: string;
  mensaje: string;
  etiquetaAccion?: string;
  alAccionar?: () => void;
  tipoAccion?: 'primario' | 'secundario' | 'texto';
  testID?: string;
  testIDAccion?: string;
  estilo?: StyleProp<ViewStyle>;
}

const TAMANO_ICONO = espacios.espacio6;

// Estado vacío estándar: ícono, mensaje breve y una sola acción opcional (E4B.N).
export function EstadoVacio({
  icono,
  titulo,
  mensaje,
  etiquetaAccion,
  alAccionar,
  tipoAccion = 'primario',
  testID,
  testIDAccion,
  estilo,
}: PropiedadesEstadoVacio) {
  const { colores } = useTema();

  return (
    <View style={[estilos.contenedor, estilo]} testID={testID}>
      <Icono nombre={icono} color={colores.colorTextoSecundario} tamano={TAMANO_ICONO} />
      {titulo ? (
        <Text style={[tipografia.tituloEstado, estilos.texto, { color: colores.colorTinta }]}>
          {titulo}
        </Text>
      ) : null}
      <Text
        style={[
          tipografia.cuerpo,
          estilos.texto,
          { color: titulo ? colores.colorTextoSecundario : colores.colorTinta },
        ]}
      >
        {mensaje}
      </Text>
      {etiquetaAccion && alAccionar ? (
        <View style={estilos.accion}>
          <Boton
            etiqueta={etiquetaAccion}
            tipo={tipoAccion}
            alPresionar={alAccionar}
            testID={testIDAccion}
          />
        </View>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  contenedor: {
    alignItems: 'center',
    gap: espacios.espacio3,
    paddingHorizontal: espacios.espacio4,
    paddingVertical: espacios.espacio6,
  },
  texto: {
    textAlign: 'center',
  },
  accion: {
    alignSelf: 'stretch',
    marginTop: espacios.espacio1,
  },
});
