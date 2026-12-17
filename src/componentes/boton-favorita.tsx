import { Pressable, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { textos } from '@/textos';
import { colores as paleta, espacios, radios, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

import { Icono } from './icono';

interface PropiedadesBotonFavorita {
  esFavorita: boolean;
  alAlternar: () => void;
  // Posición absoluta sobre una portada respetando la zona segura superior; sin ella, en línea.
  flotante?: boolean;
  testID?: string;
}

const TAMANO = 40;

// Corazón de favorita (BUS-09, D-58, T8.58): "Agregar a favoritas" / "Quitar de favoritas".
// 40 px más el hitSlop dan el área táctil de 44 pt.
export function BotonFavorita({
  esFavorita,
  alAlternar,
  flotante = false,
  testID,
}: PropiedadesBotonFavorita) {
  const { colores } = useTema();
  const margenes = useSafeAreaInsets();
  const superficie = flotante ? paleta.oscuro : colores;
  const colorCorazon = flotante ? superficie.colorTextoPrimario : superficie.colorPrimario;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        esFavorita ? textos.explorar.quitarFavorita : textos.explorar.agregarFavorita
      }
      accessibilityState={{ selected: esFavorita }}
      hitSlop={espacios.espacio1}
      onPress={() => {
        haptica.toque();
        alAlternar();
      }}
      style={[
        estilos.boton,
        { backgroundColor: superficie.colorSuperficie, borderColor: superficie.colorBorde },
        flotante && [
          estilos.flotante,
          { top: margenes.top + espacios.espacio2, right: margenes.right + espacios.espacio5 },
        ],
      ]}
      testID={testID}
    >
      <Icono
        nombre="corazon"
        color={esFavorita ? colorCorazon : superficie.colorTinta}
        relleno={esFavorita ? colorCorazon : 'none'}
        tamano={20}
      />
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  boton: {
    alignItems: 'center',
    borderRadius: radios.radioTotal,
    height: TAMANO,
    justifyContent: 'center',
    width: TAMANO,
  },
  flotante: { position: 'absolute', width: 44, height: 44, borderWidth: 1 },
});
