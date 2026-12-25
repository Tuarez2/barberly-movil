import type { ReactNode } from 'react';
import { type StyleProp, StyleSheet, Text, View, type ViewStyle } from 'react-native';

import { espacios, tipografia, useTema } from '@/tema';

import { Boton } from './boton';
import { Icono, type NombreIcono } from './icono';

interface PropiedadesEstadoVacio {
  icono?: NombreIcono;
  ilustracion?: ReactNode;
  titulo?: string | ReactNode;
  mensaje?: string;
  etiquetaAccion?: string;
  alAccionar?: () => void;
  tipoAccion?: 'primario' | 'secundario' | 'texto';
  deshabilitadoAccion?: boolean;
  testID?: string;
  testIDAccion?: string;
  // Segunda salida, siempre en texto (D-144).
  etiquetaSegunda?: string;
  alAccionarSegunda?: () => void;
  testIDSegunda?: string;
  estilo?: StyleProp<ViewStyle>;
}

const TAMANO_ICONO = espacios.espacio6;

// Estado vacío estándar: ícono o ilustración, título opcional, mensaje breve y hasta dos acciones
// (E4B.N, D-144).
export function EstadoVacio({
  icono,
  ilustracion,
  titulo,
  mensaje,
  etiquetaAccion,
  alAccionar,
  tipoAccion = 'primario',
  deshabilitadoAccion = false,
  testID,
  testIDAccion,
  etiquetaSegunda,
  alAccionarSegunda,
  testIDSegunda,
  estilo,
}: PropiedadesEstadoVacio) {
  const { colores } = useTema();
  const tieneTitulo = titulo !== undefined && titulo !== null && titulo !== '';

  return (
    <View style={estilo ? [estilos.contenedor, estilo] : estilos.contenedor} testID={testID}>
      {ilustracion ??
        (icono ? (
          <Icono nombre={icono} color={colores.colorTextoSecundario} tamano={TAMANO_ICONO} />
        ) : null)}
      {typeof titulo === 'string' ? (
        <Text
          accessibilityRole="header"
          style={[tipografia.tituloEstado, estilos.texto, { color: colores.colorTinta }]}
        >
          {titulo}
        </Text>
      ) : (
        (titulo ?? null)
      )}
      {mensaje ? (
        <Text
          accessibilityLiveRegion="polite"
          style={[
            tipografia.cuerpoMedio,
            estilos.texto,
            { color: tieneTitulo ? colores.colorTextoSecundario : colores.colorTinta },
          ]}
        >
          {mensaje}
        </Text>
      ) : null}
      {etiquetaAccion && alAccionar ? (
        <View style={estilos.accion}>
          <Boton
            etiqueta={etiquetaAccion}
            tipo={tipoAccion}
            deshabilitado={deshabilitadoAccion}
            alPresionar={alAccionar}
            testID={testIDAccion}
          />
          {etiquetaSegunda && alAccionarSegunda ? (
            <Boton
              etiqueta={etiquetaSegunda}
              tipo="texto"
              alPresionar={alAccionarSegunda}
              testID={testIDSegunda}
            />
          ) : null}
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
