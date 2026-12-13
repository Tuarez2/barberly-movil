import { Pressable, StyleSheet, Text } from 'react-native';

import { conAlfa, espacios, radios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

import { Esqueleto } from './esqueleto';
import { Icono } from './icono';

interface PropiedadesFotoReferencia {
  // "Agrega una foto de referencia".
  etiqueta: string;
  alPresionar: () => void;
  cargando?: boolean;
  deshabilitado?: boolean;
  testID?: string;
}

const ALFA_BORDE = 0.6;
const GROSOR_BORDE = 1.5;
const TAMANO_ICONO = 18;

// Recuadro punteado para sumar una foto de referencia a la cita (App 2.0, 72:838): borde de 1,5 px
// en texto secundario al 60 %, icono de imagen y la acción en negrita. Da un toque háptico.
export function FotoReferencia({
  etiqueta,
  alPresionar,
  cargando = false,
  deshabilitado = false,
  testID,
}: PropiedadesFotoReferencia) {
  const { colores } = useTema();
  const inactivo = deshabilitado || cargando;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={etiqueta}
      accessibilityState={{ disabled: inactivo, busy: cargando }}
      disabled={inactivo}
      testID={testID}
      onPress={() => {
        haptica.toque();
        alPresionar();
      }}
      style={({ pressed }) => [
        estilos.recuadro,
        {
          backgroundColor: pressed ? colores.colorSuperficie : 'transparent',
          borderColor: conAlfa(colores.colorTextoSecundario, ALFA_BORDE),
        },
        deshabilitado && !cargando && estilos.inactivo,
      ]}
    >
      {cargando ? (
        <Esqueleto ancho={TAMANO_ICONO} alto={TAMANO_ICONO} radio={radios.radioTotal} />
      ) : (
        <Icono nombre="imagen" color={colores.colorTinta} tamano={TAMANO_ICONO} />
      )}
      <Text style={[tipografia.textoChicoFuerte, { color: colores.colorTinta }]}>{etiqueta}</Text>
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  recuadro: {
    alignItems: 'center',
    alignSelf: 'stretch',
    borderRadius: radios.radioTarjeta,
    borderStyle: 'dashed',
    borderWidth: GROSOR_BORDE,
    flexDirection: 'row',
    gap: espacios.espacioCompacto,
    justifyContent: 'center',
    minHeight: espacios.espacio7,
    paddingVertical: espacios.espacioOpcion,
  },
  inactivo: { opacity: 0.5 },
});
