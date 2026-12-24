// Casilla obligatoria de Terminos de uso y Politica de privacidad (D-53, RN-CTA-A, T5).
// Los enlaces abren la pantalla legal interna (/legal/terminos y /legal/privacidad) sin depender
// de enlaces externos.
import { type Href, useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useFreno } from '@/utilidades/freno';
import { textos } from '@/textos';
import { espacios, radios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

import { Icono } from './icono';

interface PropiedadesCasillaTerminos {
  marcado: boolean;
  alCambiar: (marcado: boolean) => void;
  error?: string;
  deshabilitado?: boolean;
  testID?: string;
}

const TAMANO_CUADRO = 24;
const TAMANO_CHECK = 16;
const TAMANO_ALERTA = 14;

// Indicador compartido por las casillas accesibles de la app.
export function CuadroCasilla({ marcado, error = false }: { marcado: boolean; error?: boolean }) {
  const { colores } = useTema();
  return (
    <View
      style={[
        estilos.cuadro,
        {
          backgroundColor: marcado ? colores.colorTinta : colores.colorSuperficie,
          borderColor: error
            ? colores.colorError
            : marcado
              ? colores.colorTinta
              : colores.colorBordeSecundario,
        },
      ]}
    >
      {marcado ? <Icono nombre="check" color={colores.colorFondo} tamano={TAMANO_CHECK} /> : null}
    </View>
  );
}

export function CasillaTerminos({
  marcado,
  alCambiar,
  error,
  deshabilitado = false,
  testID = 'casilla-terminos',
}: PropiedadesCasillaTerminos) {
  const router = useRouter();
  const frenar = useFreno();
  const { colores } = useTema();
  const t = textos.terminos;

  const alternar = () => {
    if (deshabilitado) return;
    haptica.toque();
    alCambiar(!marcado);
  };

  // Los enlaces abren su documento sin marcar la casilla; la pantalla de Registro sigue montada
  // debajo, así que al volver se conserva lo escrito.
  const abrirLegal = (documento: 'terminos' | 'privacidad') => {
    haptica.toque();
    frenar(() => router.push(`/legal/${documento}` as Href));
  };

  const estiloTexto = [tipografia.textoChico, { color: colores.colorTextoSecundario }];
  const estiloEnlace = [tipografia.textoChicoFuerte, estilos.enlace, { color: colores.colorTinta }];

  return (
    <View style={estilos.contenedor}>
      {/* La fila entera marca la casilla (toda ella es área táctil de 44 puntos como mínimo). La
          casilla y cada enlace son elementos aparte para el lector de pantalla. */}
      <Pressable
        accessible={false}
        disabled={deshabilitado}
        onPress={alternar}
        style={estilos.fila}
        testID={`${testID}-fila`}
      >
        <Pressable
          accessibilityRole="checkbox"
          accessibilityLabel={t.etiquetaCasilla}
          accessibilityState={{ checked: marcado, disabled: deshabilitado }}
          disabled={deshabilitado}
          hitSlop={8}
          onPress={alternar}
          style={estilos.areaCasilla}
          testID={testID}
        >
          <CuadroCasilla marcado={marcado} error={Boolean(error)} />
        </Pressable>
        <Text style={[estilos.frase, estiloTexto]} testID="frase-terminos">
          {t.prefijo}
          <Text
            accessibilityRole="link"
            accessibilityLabel={t.enlaceTerminos}
            onPress={() => abrirLegal('terminos')}
            style={estiloEnlace}
            testID="enlace-terminos"
          >
            {t.enlaceTerminos}
          </Text>
          {t.conjuncion}
          <Text
            accessibilityRole="link"
            accessibilityLabel={t.enlacePrivacidad}
            onPress={() => abrirLegal('privacidad')}
            style={estiloEnlace}
            testID="enlace-privacidad"
          >
            {t.enlacePrivacidad}
          </Text>
        </Text>
      </Pressable>
      {error ? (
        <View accessibilityLiveRegion="polite" style={estilos.errorFila}>
          <Icono nombre="alerta" color={colores.colorError} tamano={TAMANO_ALERTA} />
          <Text style={[tipografia.ayuda, estilos.errorTexto, { color: colores.colorError }]}>
            {error}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  contenedor: { gap: espacios.espacioIcono },
  fila: { alignItems: 'center', flexDirection: 'row', gap: espacios.espacio2, minHeight: 44 },
  areaCasilla: { alignItems: 'center', justifyContent: 'center', minHeight: 44, minWidth: 32 },
  cuadro: {
    alignItems: 'center',
    borderRadius: radios.radioChico,
    borderWidth: 2,
    height: TAMANO_CUADRO,
    justifyContent: 'center',
    width: TAMANO_CUADRO,
  },
  frase: { flex: 1, paddingVertical: espacios.espacio1 },
  enlace: { textDecorationLine: 'underline' },
  errorFila: { alignItems: 'center', flexDirection: 'row', gap: espacios.espacioIcono },
  errorTexto: { flexShrink: 1 },
});
