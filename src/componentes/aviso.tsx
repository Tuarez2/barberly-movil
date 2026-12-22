import { StyleSheet, Text } from 'react-native';
import Animated, { FadeInDown, FadeOut, useReducedMotion } from 'react-native-reanimated';

import { conAlfa, espacios, movimiento, radios, tipografia, useTema } from '@/tema';

import { Icono, type NombreIcono } from './icono';

export type TipoAviso = 'error' | 'informacion' | 'espera';

interface PropiedadesAviso {
  mensaje: string;
  tipo?: TipoAviso;
  testID?: string;
}

// Opacidades del aviso de la App 2.0 (Figma 69:520): fondo suave y borde del mismo color.
const ALFA_FONDO = { error: 0.12, informacion: 0.2, espera: 0.12 } as const;
const ALFA_BORDE = { error: 0.45, informacion: 0.55, espera: 0.45 } as const;
const ICONO: Partial<Record<TipoAviso, NombreIcono>> = { error: 'alerta', espera: 'reloj' };
const TAMANO_ICONO = 18;

// Mensaje de pantalla (errores de la API, avisos como el del panel web, D-10). App 2.0: caja con el
// color del aviso al 12-20 % y su borde; el de error lleva la alerta. El de espera (72:743, "ya pasó
// el límite para cancelar") es informativo, en latón y con el reloj alineado a la primera línea.
export function Aviso({ mensaje, tipo = 'error', testID }: PropiedadesAviso) {
  const { colores } = useTema();
  const reducir = useReducedMotion();
  const color = tipo === 'error' ? colores.colorError : colores.colorAcento;
  const icono = ICONO[tipo];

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
        tipo === 'espera' && estilos.arriba,
        {
          backgroundColor: conAlfa(color, ALFA_FONDO[tipo]),
          borderColor: conAlfa(color, ALFA_BORDE[tipo]),
        },
      ]}
    >
      {icono ? (
        <Icono
          nombre={icono}
          color={tipo === 'error' ? colores.colorError : colores.colorAcentoTexto}
          tamano={TAMANO_ICONO}
        />
      ) : null}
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
  // Varias líneas: el icono queda junto a la primera (texto de 20 px de alto, icono de 18).
  arriba: { alignItems: 'flex-start' },
  texto: { flex: 1 },
});
