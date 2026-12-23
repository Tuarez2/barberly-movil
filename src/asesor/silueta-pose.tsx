// Guía fija de cada pose del asesor (D-127): óvalo de frente (también de lado en selfie, a medio
// lado), cabeza de perfil de lado con la trasera y nuca. Sale de
// la misma geometría que las reglas de captura (escaneo/geometria.ts). Claro y punteado mientras falta
// algo; verde y continuo cuando todo se cumple, siempre con una sombra oscura fina debajo para que se
// vea sobre fondos claros y oscuros. No toca los toques.
import { type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Ellipse, G, Path } from 'react-native-svg';

import type { PoseAsesor } from '@/api/asesor';
import { conAlfa, useTema } from '@/tema';

import { type LadoPerfil, OVALO_FRENTE } from './escaneo/geometria';
import { ASPECTO_VISTA } from './escaneo/vista';

// El dibujo usa las proporciones de la vista previa: 100 unidades de alto.
const ALTO_LIENZO = 100;
const ANCHO_LIENZO = ASPECTO_VISTA * ALTO_LIENZO;
const GROSOR = 0.8;
const GROSOR_SOMBRA = 1.6;
const ALFA_SOMBRA = 0.6;
// Puntos: un tramo casi nulo con punta redonda, del diámetro del trazo.
const PUNTEADO = [0.01, 1.9] as const;

// Cabeza de perfil mirando a la izquierda, dentro de CAJA_SILUETA; solo el contorno: cuello, mentón,
// labios, nariz, frente, coronilla y nuca.
export const CONTORNO_PERFIL =
  'M31 93 L30.7 86 C30.5 82.5 28 81.3 24 81.5 C21.5 81.6 19.5 81.3 17.5 80.8 C14.8 79.5 14.6 76.5 15.6 73.8 C14.2 72.8 13.6 71 15 69.4 C13.2 68.4 13.2 66.6 14.6 65 L13.6 62.2 L9.8 60.2 C10.4 57 13 51.5 15.4 46.5 C14.4 44 14.4 41.5 15.4 38.5 C14 30 16 21.5 23 17 C30 12.2 43 12.2 50.5 17.5 C58 22.8 61.4 34 60.2 45 C58.6 55.5 52.5 60 50 66 C48.8 72 49.5 83 52 93';

// Nuca: el dibujo de siempre (lienzo de 190×260), a escala dentro de la misma caja.
const ESCALA_NUCA = 0.39;
const NUCA_CONTORNO = 'M74 166 L72 196 M116 166 L118 196';
const NUCA_OREJAS = 'M38 94 C30 96 30 118 40 120 M152 94 C160 96 160 118 150 120';
const NUCA_PELO = 'M62 150 C78 162 112 162 128 150';
const HOMBROS = 'M12 258 C22 212 58 194 95 194 C132 194 168 212 178 258';

interface Trazo {
  color: string;
  grosor: number;
  punteado?: string;
}

interface Props {
  pose: PoseAsesor;
  // Todo se cumple: verde y continuo.
  completa?: boolean;
  // De lado: hacia dónde mira la silueta. Sin saberlo, a la izquierda.
  lado?: LadoPerfil | null;
  // Foto de lado en selfie: el mismo óvalo de frente en lugar de la silueta.
  medioLado?: boolean;
}

export function GuiaPose({ pose, completa = false, lado = null, medioLado = false }: Props) {
  const { colores } = useTema();
  // Cada forma se dibuja dos veces: la sombra oscura debajo y el trazo encima, con los mismos puntos.
  const capas = (escala: number, dibujar: (trazo: Trazo) => ReactNode) => {
    const punteado = completa ? undefined : PUNTEADO.map((tramo) => tramo / escala).join(' ');
    return (
      <>
        <G testID="sombra-guia">
          {dibujar({
            color: conAlfa(colores.colorFondo, ALFA_SOMBRA),
            grosor: GROSOR_SOMBRA / escala,
            punteado,
          })}
        </G>
        <G testID="trazo-guia">
          {dibujar({
            color: completa ? colores.colorExito : colores.colorTinta,
            grosor: GROSOR / escala,
            punteado,
          })}
        </G>
      </>
    );
  };
  const propiedades = (trazo: Trazo) => ({
    fill: 'none',
    stroke: trazo.color,
    strokeDasharray: trazo.punteado,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    strokeWidth: trazo.grosor,
  });
  const mira = lado ?? 'izquierda';
  return (
    <View pointerEvents="none" style={estilos.contenedor} testID={`guia-${pose}`}>
      <Svg
        height="100%"
        preserveAspectRatio="none"
        viewBox={`0 0 ${ANCHO_LIENZO} ${ALTO_LIENZO}`}
        width="100%"
      >
        {pose === 'frente' || medioLado
          ? capas(1, (trazo) => (
              <Ellipse
                cx={OVALO_FRENTE.cx * ANCHO_LIENZO}
                cy={OVALO_FRENTE.cy * ALTO_LIENZO}
                rx={(OVALO_FRENTE.ancho * ANCHO_LIENZO) / 2}
                ry={(OVALO_FRENTE.alto * ALTO_LIENZO) / 2}
                testID="ovalo-guia"
                {...propiedades(trazo)}
              />
            ))
          : null}
        {pose === 'perfil' && !medioLado ? (
          <G
            testID={`silueta-mira-${mira}`}
            transform={mira === 'derecha' ? `translate(${ANCHO_LIENZO} 0) scale(-1 1)` : undefined}
          >
            {capas(1, (trazo) => (
              <Path d={CONTORNO_PERFIL} {...propiedades(trazo)} />
            ))}
          </G>
        ) : null}
        {pose === 'nuca' ? (
          <G
            transform={`translate(${ANCHO_LIENZO / 2 - 95 * ESCALA_NUCA} ${13 - 22 * ESCALA_NUCA}) scale(${ESCALA_NUCA})`}
          >
            {capas(ESCALA_NUCA, (trazo) => (
              <>
                <Ellipse cx={95} cy={96} rx={58} ry={74} {...propiedades(trazo)} />
                <Path d={NUCA_OREJAS} {...propiedades(trazo)} />
                <Path d={NUCA_PELO} {...propiedades(trazo)} />
                <Path d={NUCA_CONTORNO} {...propiedades(trazo)} />
                <Path d={HOMBROS} {...propiedades(trazo)} />
              </>
            ))}
          </G>
        ) : null}
      </Svg>
    </View>
  );
}

const estilos = StyleSheet.create({
  contenedor: { ...StyleSheet.absoluteFill },
});
