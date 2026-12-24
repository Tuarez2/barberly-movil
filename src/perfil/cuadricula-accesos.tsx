// Cuadrícula adaptable de accesos de Perfil Premium (E4D.AF, D-114).
// En 2 columnas muestra tarjetas verticales; si el ancho útil y la escala de fuente no dejan caber
// el título más largo (p. ej. 360 en barbero o escala 1,3), cambia a 1 columna con filas compactas
// (alto mínimo 64). El último elemento de una cantidad impar en 2 columnas también usa fila compacta.
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { Icono, type NombreIcono } from '@/componentes/icono';
import { PresionableAnimado, TonoPresion, usePresion } from '@/componentes/presion';
import { espacios, radios, tipografia, useTema } from '@/tema';
import { haptica } from '@/utilidades/haptica';

export interface AccesoPerfil {
  clave: string;
  icono: NombreIcono;
  titulo: string;
  subtitulo: string;
  alPresionar: () => void;
  testID: string;
}

export interface PropiedadesCuadriculaAccesos {
  accesos: readonly AccesoPerfil[];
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

function TarjetaAccesoVertical({ acceso }: { acceso: AccesoPerfil }) {
  const { colores } = useTema();
  const presion = usePresion();

  return (
    <PresionableAnimado
      accessibilityRole="button"
      accessibilityLabel={`${acceso.titulo}. ${acceso.subtitulo}`}
      onPress={() => {
        haptica.toque();
        acceso.alPresionar();
      }}
      onPressIn={presion.alEntrar}
      onPressOut={presion.alSalir}
      style={[
        estilos.tarjetaVertical,
        { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
        presion.estilo,
      ]}
      testID={acceso.testID}
    >
      <TonoPresion presion={presion} radio={radios.radioOpcion} />
      <Icono nombre={acceso.icono} color={colores.colorTextoSecundario} tamano={TAMANO_ICONO} />
      <View style={estilos.textosVertical}>
        <Text style={[tipografia.enlace, { color: colores.colorTinta }]}>{acceso.titulo}</Text>
        <Text style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}>
          {acceso.subtitulo}
        </Text>
      </View>
    </PresionableAnimado>
  );
}

function FilaAccesoCompacta({ acceso }: { acceso: AccesoPerfil }) {
  const { colores } = useTema();
  const presion = usePresion();

  return (
    <PresionableAnimado
      accessibilityRole="button"
      accessibilityLabel={`${acceso.titulo}. ${acceso.subtitulo}`}
      onPress={() => {
        haptica.toque();
        acceso.alPresionar();
      }}
      onPressIn={presion.alEntrar}
      onPressOut={presion.alSalir}
      style={[
        estilos.filaCompacta,
        { backgroundColor: colores.colorSuperficie, borderColor: colores.colorBorde },
        presion.estilo,
      ]}
      testID={acceso.testID}
    >
      <TonoPresion presion={presion} radio={radios.radioOpcion} />
      <Icono nombre={acceso.icono} color={colores.colorTextoSecundario} tamano={TAMANO_ICONO} />
      <View style={estilos.textosCompactos}>
        <Text style={[tipografia.enlace, { color: colores.colorTinta }]}>{acceso.titulo}</Text>
        <Text style={[tipografia.ayuda, { color: colores.colorTextoSecundario }]}>
          {acceso.subtitulo}
        </Text>
      </View>
      <Icono nombre="siguiente" color={colores.colorTextoSecundario} tamano={TAMANO_FLECHA} />
    </PresionableAnimado>
  );
}

export function CuadriculaAccesos({ accesos, testID }: PropiedadesCuadriculaAccesos) {
  const { width, fontScale } = useWindowDimensions();
  const columnas = calcularColumnasAccesos(
    width,
    fontScale,
    accesos.map((acceso) => acceso.titulo),
  );

  if (columnas === 1) {
    return (
      <View style={estilos.contenedor} testID={testID}>
        {accesos.map((acceso) => (
          <FilaAccesoCompacta key={acceso.clave} acceso={acceso} />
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
  tarjetaVertical: {
    borderRadius: radios.radioOpcion,
    borderWidth: 1,
    flex: 1,
    gap: espacios.espacio3,
    minHeight: 112,
    overflow: 'hidden',
    paddingHorizontal: espacios.espacioOpcion,
    paddingVertical: espacios.espacio4,
  },
  textosVertical: { gap: espacios.espacio1 },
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
