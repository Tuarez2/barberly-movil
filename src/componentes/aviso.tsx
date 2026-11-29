import { StyleSheet, Text } from 'react-native';
import Animated, { FadeInDown, FadeOut, useReducedMotion } from 'react-native-reanimated';

import { conAlfa, espacios, movimiento, radios, tipografia, useTema } from '@/tema';

import { Icono } from './icono';

interface PropiedadesAviso {
  mensaje: string;
  tipo?: 'error' | 'informacion';
  testID?: string;
}

// Opacidades del aviso de la App 2.0 (Figma 69:520): fondo suave y borde del mismo color.
const ALFA_FONDO = { error: 0.12, informacion: 0.2 } as const;
const ALFA_BORDE = { error: 0.45, informacion: 0.55 } as const;

// Mensaje de pantalla (errores de la API, avisos como el del panel web, D-10). App 2.0: caja con el
// color del aviso al 12-20 % y su borde; el de error lleva la alerta.
export function Aviso({ mensaje, tipo = 'error', testID }: PropiedadesAviso) {
  const { colores } = useTema();
  const reducir = useReducedMotion();
  const color = tipo === 'error' ? colores.colorError : colores.colorAcento;

  return (
    <Animated.View
      accessible
      accessibilityRole={tipo === 'error' ? 'alert' : 'summary'}
      accessibilityLiveRegion="polite"
      entering={reducir ? undefined : FadeInDown.duration(movimiento.duracionBase)}
      exiting={reducir ? undefined : FadeOut.duration(movimiento.duracionRapida)}
      testID={testID}
      style={[
        estilos.aviso,
        {
          backgroundColor: conAlfa(color, ALFA_FONDO[tipo]),
          borderColor: conAlfa(color, ALFA_BORDE[tipo]),
        },
      ]}
    >
      {tipo === 'error' ? <Icono nombre="alerta" color={colores.colorError} tamano={18} /> : null}
      <Text style={[tipografia.textoChicoMedio, estilos.texto, { color: colores.colorTinta }]}>
        {mensaje}
      </Text>
    </Animated.View>
  );
}

const estilos = StyleSheet.create({
  aviso: {
    alignItems: 'center',
    borderRadius: radios.radioHora,
    borderWidth: 1,
    flexDirection: 'row',
    gap: espacios.espacioCompacto,
    paddingHorizontal: espacios.espacioOpcion,
    paddingVertical: espacios.espacio3,
  },
  texto: { flex: 1 },
});
