// Imagen del QR del barbero (D-109): módulos dibujados con react-native-svg, con el nombre del
// barbero arriba y la marca Barlis abajo. La misma imagen se ve en pantalla y se exporta a PNG para
// «Guardar QR». Siempre oscuro sobre claro, sin importar el tema, para que se pueda escanear.
import { type Ref, useMemo } from 'react';
import Svg, { Path, Rect, Text as TextoSvg } from 'react-native-svg';

import { textos } from '@/textos';
import { colores } from '@/tema';

import { matrizQr } from './enlace-barbero';

const MODULO = 10;
const MARGEN_MODULOS = 4;
const ALTO_ENCABEZADO = 90;
const ALTO_PIE = 90;
const MAXIMO_CARACTERES_NOMBRE = 32;
const TAMANO_NOMBRE = 44;
const TAMANO_MARCA = 40;
const { colorTinta, colorSuperficie, colorPrimario } = colores.claro;

// Un nombre largo se recorta con puntos suspensivos y se achica para que no salga de la imagen.
export function nombreParaImagen(nombre: string): string {
  const limpio = nombre.trim().replace(/\s+/g, ' ');
  return limpio.length > MAXIMO_CARACTERES_NOMBRE
    ? `${limpio.slice(0, MAXIMO_CARACTERES_NOMBRE - 1).trimEnd()}…`
    : limpio;
}

// alto / ancho de la imagen para un enlace dado (la cantidad de módulos depende de su largo).
export function proporcionQr(enlace: string): number {
  const { tamano } = matrizQr(enlace);
  const lado = (tamano + MARGEN_MODULOS * 2) * MODULO;
  return (lado + ALTO_ENCABEZADO + ALTO_PIE) / lado;
}

interface Propiedades {
  enlace: string;
  nombre: string;
  // Ancho en puntos; el alto sale de la proporción de la imagen.
  ancho: number;
  svgRef?: Ref<Svg>;
  testID?: string;
}

export function QrBarbero({ enlace, nombre, ancho, svgRef, testID }: Propiedades) {
  const { tamano, oscuros } = useMemo(() => matrizQr(enlace), [enlace]);
  const lado = (tamano + MARGEN_MODULOS * 2) * MODULO;
  const alto = lado + ALTO_ENCABEZADO + ALTO_PIE;
  const titulo = nombreParaImagen(nombre);
  const tamanoNombre = Math.min(
    TAMANO_NOMBRE,
    Math.floor((lado * 0.92) / (Math.max(titulo.length, 1) * 0.58)),
  );

  const trazo = useMemo(() => {
    const partes: string[] = [];
    for (let fila = 0; fila < tamano; fila += 1) {
      for (let columna = 0; columna < tamano; columna += 1) {
        if (!oscuros[fila * tamano + columna]) continue;
        const x = (columna + MARGEN_MODULOS) * MODULO;
        const y = ALTO_ENCABEZADO + (fila + MARGEN_MODULOS) * MODULO;
        partes.push(`M${x} ${y}h${MODULO}v${MODULO}h-${MODULO}z`);
      }
    }
    return partes.join('');
  }, [oscuros, tamano]);

  return (
    <Svg
      ref={svgRef}
      width={ancho}
      height={(ancho * alto) / lado}
      viewBox={`0 0 ${lado} ${alto}`}
      accessibilityRole="image"
      accessibilityLabel={textos.enlaceBarbero.altQr(titulo)}
      testID={testID}
    >
      <Rect x={0} y={0} width={lado} height={alto} fill={colorSuperficie} />
      <TextoSvg
        x={lado / 2}
        y={ALTO_ENCABEZADO * 0.68}
        fontSize={tamanoNombre}
        fontWeight="bold"
        fill={colorTinta}
        textAnchor="middle"
      >
        {titulo}
      </TextoSvg>
      <Path d={trazo} fill={colorTinta} />
      <TextoSvg
        x={lado / 2}
        y={ALTO_ENCABEZADO + lado + ALTO_PIE * 0.55}
        fontSize={TAMANO_MARCA}
        fontWeight="bold"
        fill={colorPrimario}
        textAnchor="middle"
      >
        Barlis
      </TextoSvg>
    </Svg>
  );
}
