// Casilla obligatoria de Terminos de uso y Politica de privacidad (D-53, RN-CTA-A, T5).
// Los enlaces abren la pantalla legal interna (/legal/terminos y /legal/privacidad) sin depender
// de enlaces externos.
import { type Href, useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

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
              : colores.colorBorde,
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
  const { colores } = useTema();
  const t = textos.terminos;

  const alternar = () => {
    if (deshabilitado) return;
    haptica.toque();
    alCambiar(!marcado);
  };

  const abrirLegal = (documento: 'terminos' | 'privacidad') => {
    haptica.toque();
    router.push(`/legal/${documento}` as Href);
  };

  return (
    <View style={estilos.contenedor}>
      <View style={estilos.fila}>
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
        <View style={estilos.textoContenedor}>
          <Pressable
            accessibilityRole="checkbox"
            accessibilityLabel={t.etiquetaCasilla}
            accessibilityState={{ checked: marcado, disabled: deshabilitado }}
            disabled={deshabilitado}
            onPress={alternar}
          >
            <Text style={[tipografia.textoChico, { color: colores.colorTextoSecundario }]}>
              {t.etiquetaCasilla}
            </Text>
          </Pressable>
          <View style={estilos.enlaces} testID="enlaces-legales">
            <Pressable
              accessibilityRole="link"
              accessibilityLabel={t.enlaceTerminos}
              hitSlop={6}
              onPress={() => abrirLegal('terminos')}
              style={estilos.enlace}
              testID="enlace-terminos"
            >
              <Text
                style={[
                  tipografia.textoChico,
                  estilos.textoEnlace,
                  { color: colores.colorTextoPrimario },
                ]}
              >
                {t.enlaceTerminos}
              </Text>
            </Pressable>
            <Text style={[tipografia.textoChico, { color: colores.colorTextoSecundario }]}>·</Text>
            <Pressable
              accessibilityRole="link"
              accessibilityLabel={t.enlacePrivacidad}
              hitSlop={6}
              onPress={() => abrirLegal('privacidad')}
              style={estilos.enlace}
              testID="enlace-privacidad"
            >
              <Text
                style={[
                  tipografia.textoChico,
                  estilos.textoEnlace,
                  { color: colores.colorTextoPrimario },
                ]}
              >
                {t.enlacePrivacidad}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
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
  fila: { alignItems: 'flex-start', flexDirection: 'row', gap: espacios.espacio2 },
  areaCasilla: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
    minWidth: 44,
    marginLeft: -espacios.espacio2,
    marginTop: -espacios.espacio2,
  },
  cuadro: {
    alignItems: 'center',
    borderRadius: radios.radioChico,
    borderWidth: 2,
    height: TAMANO_CUADRO,
    justifyContent: 'center',
    width: TAMANO_CUADRO,
  },
  textoContenedor: { flex: 1, gap: espacios.espacioIcono },
  enlaces: { alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', gap: espacios.espacio2 },
  enlace: { justifyContent: 'center', minHeight: 36 },
  textoEnlace: { fontWeight: '600', textDecorationLine: 'underline' },
  errorFila: { alignItems: 'center', flexDirection: 'row', gap: espacios.espacioIcono },
  errorTexto: { flexShrink: 1 },
});
