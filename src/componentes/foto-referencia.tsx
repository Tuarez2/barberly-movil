import { Pressable, StyleSheet, Text, View } from 'react-native';

import { textos } from '@/textos';
import { conAlfa, espacios, radios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

import { Icono, type NombreIcono } from './icono';
import { IndicadorEnCurso, useAnunciarEspera } from './indicador-en-curso';

interface PropiedadesFotoReferencia {
  // "Agrega una foto de referencia".
  etiqueta: string;
  subtitulo?: string;
  icono?: NombreIcono;
  alPresionar: () => void;
  cargando?: boolean;
  deshabilitado?: boolean;
  testID?: string;
}

const ALFA_BORDE = 0.6;
const ALFA_CAJA_ICONO = 0.06;
const GROSOR_BORDE = 1.5;
const TAMANO_ICONO = 18;
const TAMANO_CAJA_ICONO = 40;

// Recuadro punteado para sumar una foto de referencia a la cita (App 2.0, 72:838; con subtítulo
// opcional para el Resumen Premium, D-110): borde punteado, icono y acción con háptica.
export function FotoReferencia({
  etiqueta,
  subtitulo,
  icono = 'imagen',
  alPresionar,
  cargando = false,
  deshabilitado = false,
  testID,
}: PropiedadesFotoReferencia) {
  const { colores } = useTema();
  const inactivo = deshabilitado || cargando;
  // D-140: en espera, indicador y «Subiendo…» en el mismo sitio.
  const titulo = cargando ? textos.enCurso.subiendo : etiqueta;
  useAnunciarEspera(cargando, textos.enCurso.subiendo);
  const dibujo = cargando ? (
    <IndicadorEnCurso color={colores.colorTinta} />
  ) : (
    <Icono nombre={icono} color={colores.colorTinta} tamano={TAMANO_ICONO} />
  );

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={cargando ? titulo : subtitulo ? `${etiqueta}. ${subtitulo}` : etiqueta}
      accessibilityState={{ disabled: inactivo, busy: cargando }}
      disabled={inactivo}
      testID={testID}
      onPress={() => {
        haptica.toque();
        alPresionar();
      }}
      style={({ pressed }) => [
        estilos.recuadro,
        subtitulo ? estilos.recuadroDetallado : undefined,
        {
          backgroundColor: pressed ? colores.colorSuperficie : 'transparent',
          borderColor: conAlfa(colores.colorTextoSecundario, ALFA_BORDE),
        },
        deshabilitado && !cargando && estilos.inactivo,
      ]}
    >
      {subtitulo ? (
        <View
          style={[
            estilos.cajaIcono,
            { backgroundColor: conAlfa(colores.colorTinta, ALFA_CAJA_ICONO) },
          ]}
        >
          {dibujo}
        </View>
      ) : (
        dibujo
      )}
      {subtitulo ? (
        <View style={estilos.textos}>
          <Text style={[tipografia.textoChicoFuerte, { color: colores.colorTinta }]}>{titulo}</Text>
          <Text style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}>
            {subtitulo}
          </Text>
        </View>
      ) : (
        <Text style={[tipografia.textoChicoFuerte, { color: colores.colorTinta }]}>{titulo}</Text>
      )}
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
    paddingHorizontal: espacios.espacio4,
    paddingVertical: espacios.espacioOpcion,
  },
  recuadroDetallado: {
    gap: espacios.espacio3,
    justifyContent: 'flex-start',
  },
  cajaIcono: {
    alignItems: 'center',
    borderRadius: radios.radioBoton,
    height: TAMANO_CAJA_ICONO,
    justifyContent: 'center',
    width: TAMANO_CAJA_ICONO,
  },
  textos: { flex: 1, gap: espacios.espacio1 },
  inactivo: { opacity: 0.5 },
});
