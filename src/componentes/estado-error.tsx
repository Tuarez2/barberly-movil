import { type StyleProp, StyleSheet, Text, View, type ViewStyle } from 'react-native';

import { textos } from '@/textos';
import { espacios, tipografia, useTema } from '@/tema';

import { Boton } from './boton';
import { Icono } from './icono';

interface PropiedadesEstadoError {
  mensaje: string;
  etiquetaReintentar?: string;
  cargando?: boolean;
  alReintentar: () => void;
  testID?: string;
  testIDReintentar?: string;
  estilo?: StyleProp<ViewStyle>;
}

const TAMANO_ICONO = espacios.espacio6;
const TAMANO_ICONO_BOTON = 18;

// Estado de error estándar: ícono de desconexión, una línea y acción única de reintentar (E4B.N).
export function EstadoError({
  mensaje,
  etiquetaReintentar = textos.sinConexion.reintentar,
  cargando = false,
  alReintentar,
  testID,
  testIDReintentar,
  estilo,
}: PropiedadesEstadoError) {
  const { colores } = useTema();

  return (
    <View style={estilo ? [estilos.contenedor, estilo] : estilos.contenedor} testID={testID}>
      <Icono nombre="sinConexion" color={colores.colorError} tamano={TAMANO_ICONO} />
      <Text
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        style={[tipografia.cuerpo, estilos.texto, { color: colores.colorTinta }]}
      >
        {mensaje}
      </Text>
      <View style={estilos.accion}>
        <Boton
          etiqueta={etiquetaReintentar}
          tipo="secundario"
          cargando={cargando}
          etiquetaEnCurso={textos.enCurso.reintentando}
          iconoIzquierdo={
            <Icono nombre="reintentar" color={colores.colorTinta} tamano={TAMANO_ICONO_BOTON} />
          }
          alPresionar={alReintentar}
          testID={testIDReintentar}
        />
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  contenedor: {
    alignItems: 'center',
    gap: espacios.espacio3,
    paddingHorizontal: espacios.espacio4,
    paddingVertical: espacios.espacio6,
    width: '100%',
  },
  texto: {
    textAlign: 'center',
  },
  accion: {
    alignSelf: 'stretch',
    marginTop: espacios.espacio1,
  },
});
