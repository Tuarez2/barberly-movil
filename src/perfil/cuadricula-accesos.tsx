// Cuadrícula adaptable de accesos de Perfil Premium (E4D.AF, D-114).
// En 2 columnas muestra tarjetas verticales; si el ancho útil y la escala de fuente no dejan caber
// el título más largo (p. ej. 360 en barbero o escala 1,3), cambia a 1 columna con filas compactas
// (alto mínimo 64). El último elemento de una cantidad impar en 2 columnas también usa fila compacta.
// D-138: un acceso puede traer una segunda línea, portadas pequeñas o estar cargando; con `parejos`
// todos miden lo mismo también en una columna.
import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { urlArchivo } from '@/api/cliente';
import { Esqueleto } from '@/componentes/esqueleto';
import { Icono, type NombreIcono } from '@/componentes/icono';
import { Presionable, TonoPresion, usePresion } from '@/componentes/presion';
import { espacios, radios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

export interface AccesoPerfil {
  clave: string;
  icono: NombreIcono;
  titulo: string;
  subtitulo: string;
  detalle?: string;
  portadas?: readonly string[];
  // Mientras carga, un esqueleto ocupa el sitio del subtítulo.
  cargando?: boolean;
  alPresionar: () => void;
  testID: string;
}

export interface PropiedadesCuadriculaAccesos {
  accesos: readonly AccesoPerfil[];
  parejos?: boolean;
  testID?: string;
}

const MARGEN_LATERAL = espacios.espacio5 * 2;
const SEPARACION_COLUMNAS = espacios.espacio3;
const RELLENO_INTERNO_TARJETA = espacios.espacioOpcion * 2 + 2;
const ANCHO_MINIMO_BASE_TEXTO = 114;
// Ancho medio aproximado por carácter en tipografia.enlace (DM Sans 700, 15/20): «Mi disponibilidad»
// (17 caracteres) reserva 126 px a escala 1,0 → 371 px da 1 columna y 372 px da 2 columnas.
const ANCHO_POR_CARACTER_ENLACE = 7.4;
const TAMANO_ICONO = 20;
const TAMANO_FLECHA = 18;
const ALTO_MINIMO_COMPACTO = 64;
const LADO_PORTADA = 24;
const SOLAPE_PORTADAS = 8;
const ALTO_ESQUELETO = 14;
const ANCHO_ESQUELETO = 72;

export function calcularColumnasAccesos(
  anchoVentana: number,
  escalaFuente: number,
  titulos: readonly string[],
): 1 | 2 {
  const anchoUtil = Math.max(0, anchoVentana - MARGEN_LATERAL);
  const maxCaracteres = titulos.reduce((max, titulo) => Math.max(max, titulo.trim().length), 0);
  const anchoBaseTexto = Math.max(
    ANCHO_MINIMO_BASE_TEXTO,
    Math.ceil(maxCaracteres * ANCHO_POR_CARACTER_ENLACE),
  );
  const anchoMinCelda =
    Math.ceil(anchoBaseTexto * Math.max(1, escalaFuente)) + RELLENO_INTERNO_TARJETA;
  const anchoNecesario2 = 2 * anchoMinCelda + SEPARACION_COLUMNAS;
  return anchoUtil >= anchoNecesario2 ? 2 : 1;
}

function etiquetaDeAcceso({ titulo, subtitulo, detalle, cargando }: AccesoPerfil): string {
  return cargando ? titulo : [titulo, subtitulo, detalle].filter(Boolean).join('. ');
}

function TextosAcceso({ acceso }: { acceso: AccesoPerfil }) {
  const { colores } = useTema();
  const secundario = [tipografia.ayuda, { color: colores.colorTextoSecundario }];
  return (
    <>
      <Text style={[tipografia.enlace, { color: colores.colorTinta }]}>{acceso.titulo}</Text>
      {acceso.cargando ? (
        <View testID={`esqueleto-${acceso.testID}`}>
          <Esqueleto ancho={ANCHO_ESQUELETO} alto={ALTO_ESQUELETO} />
        </View>
      ) : (
        <>
          <Text style={secundario}>{acceso.subtitulo}</Text>
          {acceso.detalle ? <Text style={secundario}>{acceso.detalle}</Text> : null}
        </>
      )}
    </>
  );
}

// Decorativas: el número ya lo dice el subtítulo.
function Portadas({ urls, testID }: { urls: readonly string[]; testID: string }) {
  const { colores } = useTema();
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={estilos.portadas}
      testID={`portadas-${testID}`}
    >
      {urls.map((url, indice) => (
        <Image
          key={url}
          source={{ uri: urlArchivo(url) }}
          contentFit="cover"
          style={[
            estilos.portada,
            { backgroundColor: colores.colorBorde, borderColor: colores.colorSuperficie },
            indice > 0 && estilos.portadaSolapada,
          ]}
        />
      ))}
    </View>
  );
}

function TarjetaAccesoVertical({ acceso }: { acceso: AccesoPerfil }) {
  const { colores } = useTema();
  const presion = usePresion();

  return (
    <Presionable
      accessibilityRole="button"
      accessibilityLabel={etiquetaDeAcceso(acceso)}
      onPress={() => {
        haptica.toque();
        acceso.alPresionar();
      }}
      onPressIn={presion.alEntrar}
      onPressOut={presion.alSalir}
      estiloZona={estilos.zonaVertical}
      estilo={[
        estilos.tarjetaVertical,
        { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
      ]}
      estiloPresion={presion.estilo}
      testID={acceso.testID}
    >
      <TonoPresion presion={presion} radio={radios.radioOpcion} />
      <View style={estilos.filaIcono}>
        <Icono nombre={acceso.icono} color={colores.colorTextoSecundario} tamano={TAMANO_ICONO} />
        {acceso.portadas?.length ? (
          <Portadas urls={acceso.portadas} testID={acceso.testID} />
        ) : null}
      </View>
      <View style={estilos.textosVertical}>
        <TextosAcceso acceso={acceso} />
      </View>
    </Presionable>
  );
}

function FilaAccesoCompacta({
  acceso,
  alto,
  alMedir,
}: {
  acceso: AccesoPerfil;
  alto?: number;
  alMedir?: (alto: number) => void;
}) {
  const { colores } = useTema();
  const presion = usePresion();

  return (
    <Presionable
      accessibilityRole="button"
      accessibilityLabel={etiquetaDeAcceso(acceso)}
      onPress={() => {
        haptica.toque();
        acceso.alPresionar();
      }}
      onPressIn={presion.alEntrar}
      onPressOut={presion.alSalir}
      onLayout={alMedir ? (evento) => alMedir(evento.nativeEvent.layout.height) : undefined}
      estilo={[
        estilos.filaCompacta,
        { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
        alto ? { minHeight: alto } : null,
      ]}
      estiloPresion={presion.estilo}
      testID={acceso.testID}
    >
      <TonoPresion presion={presion} radio={radios.radioOpcion} />
      <Icono nombre={acceso.icono} color={colores.colorTextoSecundario} tamano={TAMANO_ICONO} />
      <View style={estilos.textosCompactos}>
        <TextosAcceso acceso={acceso} />
      </View>
      {acceso.portadas?.length ? <Portadas urls={acceso.portadas} testID={acceso.testID} /> : null}
      <Icono nombre="siguiente" color={colores.colorTextoSecundario} tamano={TAMANO_FLECHA} />
    </Presionable>
  );
}

export function CuadriculaAccesos({ accesos, parejos, testID }: PropiedadesCuadriculaAccesos) {
  const { width, fontScale } = useWindowDimensions();
  const [altoParejo, setAltoParejo] = useState(0);
  const medir = (alto: number) => setAltoParejo((previo) => Math.max(previo, alto));
  const columnas = calcularColumnasAccesos(
    width,
    fontScale,
    accesos.map((acceso) => acceso.titulo),
  );

  if (columnas === 1) {
    return (
      <View style={estilos.contenedor} testID={testID}>
        {accesos.map((acceso) => (
          <FilaAccesoCompacta
            key={acceso.clave}
            acceso={acceso}
            alto={parejos ? altoParejo : undefined}
            alMedir={parejos ? medir : undefined}
          />
        ))}
      </View>
    );
  }

  const pares: (readonly [AccesoPerfil, AccesoPerfil])[] = [];
  for (let i = 0; i + 1 < accesos.length; i += 2) {
    pares.push([accesos[i]!, accesos[i + 1]!]);
  }
  const ultimoSuelto = accesos.length % 2 === 1 ? accesos[accesos.length - 1] : null;

  return (
    <View style={estilos.contenedor} testID={testID}>
      {pares.map(([izquierdo, derecho]) => (
        <View key={`${izquierdo.clave}-${derecho.clave}`} style={estilos.filaDoble}>
          <TarjetaAccesoVertical acceso={izquierdo} />
          <TarjetaAccesoVertical acceso={derecho} />
        </View>
      ))}
      {ultimoSuelto ? <FilaAccesoCompacta acceso={ultimoSuelto} /> : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  contenedor: { gap: espacios.espacio3 },
  filaDoble: {
    alignItems: 'stretch',
    flexDirection: 'row',
    gap: SEPARACION_COLUMNAS,
  },
  zonaVertical: { flex: 1 },
  tarjetaVertical: {
    borderRadius: radios.radioOpcion,
    borderWidth: 1,
    // Las dos tarjetas de una fila miden lo mismo: la corta llena su zona.
    flexGrow: 1,
    gap: espacios.espacio3,
    minHeight: 112,
    overflow: 'hidden',
    paddingHorizontal: espacios.espacioOpcion,
    paddingVertical: espacios.espacio4,
  },
  textosVertical: { gap: espacios.espacio1 },
  filaIcono: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    minHeight: LADO_PORTADA,
  },
  portadas: { flexDirection: 'row' },
  portada: {
    borderRadius: LADO_PORTADA / 2,
    borderWidth: 1,
    height: LADO_PORTADA,
    width: LADO_PORTADA,
  },
  portadaSolapada: { marginLeft: -SOLAPE_PORTADAS },
  filaCompacta: {
    alignItems: 'center',
    borderRadius: radios.radioOpcion,
    borderWidth: 1,
    flexDirection: 'row',
    gap: espacios.espacio3,
    minHeight: ALTO_MINIMO_COMPACTO,
    overflow: 'hidden',
    paddingHorizontal: espacios.espacio4,
    paddingVertical: espacios.espacio3,
  },
  textosCompactos: { flex: 1, gap: espacios.espacio1, minWidth: 0 },
});
