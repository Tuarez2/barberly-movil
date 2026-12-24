import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { espacios, radios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

import { Icono, type NombreIcono } from './icono';
import { Presionable, TonoPresion, usePresion } from './presion';

interface PropiedadesFilaOpcion {
  icono?: NombreIcono;
  etiqueta: string;
  valor?: string;
  // Para un valor que avisa de algo pendiente (D-138).
  colorValor?: string;
  descripcion?: string;
  alPresionar?: () => void;
  primera?: boolean;
  contador?: number;
  testIDContador?: string;
  externo?: boolean;
  peligro?: boolean;
  derecha?: ReactNode;
  mostrarFlecha?: boolean;
  etiquetaAccesible?: string;
  testID?: string;
}

const TAMANO_ICONO = 20;
const TAMANO_FLECHA = 18;
const ALTO_MINIMO_FILA = espacios.espacio7;
const TAMANO_BADGE = espacios.espacio5;

// Fila de configuración o menú (App 2.0, Figma 75:745): área táctil >= 48 px, separador de 1 px.
export function FilaOpcion({
  icono,
  etiqueta,
  valor,
  colorValor,
  descripcion,
  alPresionar,
  primera = false,
  contador = 0,
  testIDContador,
  externo = false,
  peligro = false,
  derecha,
  mostrarFlecha,
  etiquetaAccesible,
  testID,
}: PropiedadesFilaOpcion) {
  const { colores } = useTema();
  const presion = usePresion();
  const conFlecha = mostrarFlecha ?? Boolean(alPresionar);
  const colorPrincipal = peligro ? colores.colorError : colores.colorTinta;
  const bordeSuperior = !primera
    ? { borderTopColor: colores.colorBorde, borderTopWidth: 1 }
    : undefined;

  const contenido = (
    <>
      {icono ? <Icono nombre={icono} color={colorPrincipal} tamano={TAMANO_ICONO} /> : null}
      <View style={estilos.textos}>
        <Text style={[tipografia.cuerpo, { color: colorPrincipal }]}>{etiqueta}</Text>
        {descripcion ? (
          <Text style={[tipografia.textoChico, { color: colores.colorTextoSecundario }]}>
            {descripcion}
          </Text>
        ) : null}
      </View>
      {valor ? (
        <Text
          style={[tipografia.textoChico, { color: colorValor ?? colores.colorTextoSecundario }]}
        >
          {valor}
        </Text>
      ) : null}
      {contador > 0 ? (
        <View
          style={[estilos.badge, { backgroundColor: colores.colorPrimario }]}
          testID={testIDContador}
        >
          <Text style={[tipografia.ayudaFuerte, { color: colores.colorSobrePrimario }]}>
            {contador > 99 ? '99+' : contador}
          </Text>
        </View>
      ) : null}
      {derecha}
      {conFlecha ? (
        <Icono
          nombre={externo ? 'enlaceExterno' : 'siguiente'}
          color={colores.colorTextoSecundario}
          tamano={TAMANO_FLECHA}
        />
      ) : null}
    </>
  );

  if (!alPresionar) {
    return (
      <View style={[estilos.fila, bordeSuperior]} testID={testID}>
        {contenido}
      </View>
    );
  }

  return (
    <Presionable
      accessibilityRole={externo ? 'link' : 'button'}
      accessibilityLabel={etiquetaAccesible ?? (valor ? `${etiqueta}, ${valor}` : etiqueta)}
      onPress={() => {
        haptica.toque();
        alPresionar();
      }}
      onPressIn={presion.alEntrar}
      onPressOut={presion.alSalir}
      estilo={[estilos.fila, bordeSuperior]}
      estiloPresion={presion.estilo}
      testID={testID}
    >
      <TonoPresion presion={presion} />
      {contenido}
    </Presionable>
  );
}

const estilos = StyleSheet.create({
  fila: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacio3,
    minHeight: ALTO_MINIMO_FILA,
    paddingHorizontal: espacios.espacio4,
    paddingVertical: espacios.espacio3,
  },
  textos: {
    flex: 1,
    gap: espacios.espacio1,
  },
  badge: {
    alignItems: 'center',
    borderRadius: radios.radioTotal,
    justifyContent: 'center',
    minHeight: TAMANO_BADGE,
    minWidth: TAMANO_BADGE,
    paddingHorizontal: espacios.espacio2,
  },
});
