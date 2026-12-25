import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { textos } from '@/textos';
import { espacios, radios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

import { IndicadorEnCurso, useAnunciarEspera } from './indicador-en-curso';
import { Presionable, TonoPresion, usePresion } from './presion';

interface PropiedadesBoton {
  etiqueta: string;
  // `tinta` (D-119): relleno de tinta, la acción principal que no es reservar ni confirmar.
  // `textoNeutro`: salida discreta en gris. `textoTinta`: texto en tinta, sin fondo ni borde.
  tipo?:
    | 'primario'
    | 'secundario'
    | 'peligro'
    | 'texto'
    | 'textoPeligro'
    | 'tinta'
    | 'textoNeutro'
    | 'textoTinta';
  cargando?: boolean;
  // Lo que dice el botón mientras `cargando` («Guardando…»). Sin él, su texto normal.
  etiquetaEnCurso?: string;
  deshabilitado?: boolean;
  // Para botones que abren o cierran algo: lo anuncia el lector de pantalla.
  expandido?: boolean;
  // Cuando varios botones comparten texto (por ejemplo «Cambiar»), el lector necesita más contexto.
  etiquetaAccesible?: string;
  unaLinea?: boolean;
  iconoIzquierdo?: ReactNode;
  iconoDerecho?: ReactNode;
  alPresionar: () => void;
  testID?: string;
}

const ALTURA_BOTON = espacios.espacio7;

// Figma 8:77 (App 2.0): primario, secundario, peligro y texto. D-26: baja a escala 0,97 con resorte
// firme y da un toque háptico. En espera (D-140) muestra al instante un indicador y el texto en curso
// sobre su contenido oculto, que sigue dando la medida: no cambia de ancho ni de alto.
export function Boton({
  etiqueta,
  tipo = 'primario',
  cargando = false,
  etiquetaEnCurso,
  deshabilitado = false,
  expandido,
  etiquetaAccesible,
  unaLinea = false,
  iconoIzquierdo,
  iconoDerecho,
  alPresionar,
  testID,
}: PropiedadesBoton) {
  const { colores } = useTema();
  const presion = usePresion();
  const inactivo = deshabilitado || cargando;
  const esPrimario = tipo === 'primario';
  const esTinta = tipo === 'tinta';
  const esTexto =
    tipo === 'texto' || tipo === 'textoPeligro' || tipo === 'textoNeutro' || tipo === 'textoTinta';
  // D-141: los botones con relleno o borde de color se apagan en gris; en espera conservan su color.
  const apagado = inactivo && !cargando;
  const apagadoEnGris = apagado && (esPrimario || esTinta || tipo === 'peligro');
  const enCurso =
    etiquetaEnCurso ??
    (etiqueta === textos.sinConexion.reintentar ? textos.enCurso.reintentando : etiqueta);

  useAnunciarEspera(cargando, enCurso);

  const colorTexto = apagadoEnGris
    ? colores.colorTextoSecundario
    : esPrimario
      ? colores.colorSobrePrimario
      : esTinta
        ? colores.colorFondo
        : tipo === 'texto'
          ? colores.colorTextoPrimario
          : tipo === 'textoNeutro'
            ? colores.colorTextoSecundario
            : tipo === 'peligro' || tipo === 'textoPeligro'
              ? colores.colorError
              : colores.colorTinta;

  return (
    <Animated.View style={[estilos.envoltorio, esTexto && estilos.envoltorioTexto]}>
      <Presionable
        accessibilityRole="button"
        accessibilityLabel={cargando ? enCurso : (etiquetaAccesible ?? etiqueta)}
        accessibilityState={{ disabled: inactivo, busy: cargando, expanded: expandido }}
        disabled={inactivo}
        testID={testID}
        onPressIn={presion.alEntrar}
        onPressOut={presion.alSalir}
        onPress={() => {
          if (inactivo) return;
          haptica.toque();
          alPresionar();
        }}
        estiloZona={esTexto ? estilos.zonaTexto : estilos.zona}
        estiloPresion={presion.estilo}
        estilo={[
          estilos.boton,
          esTexto && estilos.botonTexto,
          esPrimario && {
            backgroundColor: colores.colorPrimario,
          },
          esTinta && { backgroundColor: colores.colorTinta },
          (tipo === 'secundario' || tipo === 'peligro') && {
            borderColor: tipo === 'peligro' ? colores.colorError : colores.colorBordeSecundario,
            borderWidth: 1,
          },
          apagadoEnGris && {
            backgroundColor: colores.colorBorde,
            borderColor: colores.colorBorde,
          },
          apagado && !apagadoEnGris && estilos.inactivo,
        ]}
      >
        <TonoPresion
          presion={presion}
          inverso={esPrimario}
          color={esTinta ? colores.colorFondo : undefined}
          radio={radios.radioBoton}
        />
        <View
          accessibilityElementsHidden={cargando}
          importantForAccessibility={cargando ? 'no-hide-descendants' : 'auto'}
          style={[estilos.contenido, cargando && estilos.oculto]}
        >
          {iconoIzquierdo}
          <Text
            numberOfLines={unaLinea ? 1 : undefined}
            ellipsizeMode={unaLinea ? 'tail' : undefined}
            style={[tipografia.cuerpoFuerte, { color: colorTexto }]}
          >
            {etiqueta}
          </Text>
          {iconoDerecho}
        </View>
        {cargando ? (
          <View
            pointerEvents="none"
            // En los botones de solo texto puede salirse de su ancho: no hay borde que lo delate.
            style={[estilos.enCurso, esTexto && estilos.enCursoTexto]}
            testID="boton-en-curso"
          >
            <IndicadorEnCurso color={colorTexto} />
            <Text style={[tipografia.cuerpoFuerte, estilos.textoEnCurso, { color: colorTexto }]}>
              {enCurso}
            </Text>
          </View>
        ) : null}
      </Presionable>
    </Animated.View>
  );
}

const estilos = StyleSheet.create({
  envoltorio: { alignSelf: 'stretch' },
  envoltorioTexto: { alignSelf: 'center' },
  contenido: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacio2,
    justifyContent: 'center',
  },
  zona: { alignSelf: 'stretch' },
  zonaTexto: { alignSelf: 'center' },
  boton: {
    alignItems: 'center',
    borderRadius: radios.radioBoton,
    justifyContent: 'center',
    minHeight: ALTURA_BOTON,
    paddingHorizontal: espacios.espacio4,
    paddingVertical: espacios.espacioCompacto,
  },
  botonTexto: {
    minHeight: ALTURA_BOTON,
    paddingHorizontal: espacios.espacio3,
    paddingVertical: espacios.espacioCompacto,
  },
  oculto: { opacity: 0 },
  enCurso: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    flexDirection: 'row',
    gap: espacios.espacio2,
    justifyContent: 'center',
    paddingHorizontal: espacios.espacio2,
  },
  enCursoTexto: { left: -espacios.espacio6, right: -espacios.espacio6 },
  textoEnCurso: { flexShrink: 1, textAlign: 'center' },
  inactivo: { opacity: 0.5 },
});
