// D-136: cabeza de líneas, neutra (sin los rasgos de nadie ni un corte), para las instrucciones de las
// fotos. Va en las mismas coordenadas que las guías de la cámara (70 × 100) y gira de frente
// (`giro` = 0) a medio lado hacia la izquierda (`giro` = 1) moviendo los mismos trazos.
import { StyleSheet } from 'react-native';
import Animated, { type SharedValue, useAnimatedProps } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

const TrazoAnimado = Animated.createAnimatedComponent(Path);
const GROSOR = 1.1;

interface Trazo {
  nombre: string;
  frente: string;
  lado: string;
  // La oreja que queda detrás al girar.
  seOculta?: boolean;
}

// Cada par tiene las mismas órdenes y la misma cantidad de números: solo cambian sus valores.
export const TRAZOS_CABEZA: readonly Trazo[] = [
  {
    nombre: 'contorno',
    frente:
      'M 35 72 C 44 72 51 62 51.5 49 C 52 30 45 20 35 20 C 25 20 18 30 18.5 49 C 19 62 26 72 35 72',
    lado: 'M 28 73 C 37 73 49 66 53 51 C 57 31 46 20 35 20 C 25 20 19 30 20 47 C 19 62 21 73 28 73',
  },
  {
    nombre: 'cabello',
    frente: 'M 19.5 41 C 25 30 45 30 50.5 41',
    lado: 'M 20.5 39 C 25 29 40 28 45 47',
  },
  {
    nombre: 'oreja-lejana',
    frente: 'M 18.6 45 C 14.5 44 14.5 55 19.5 55',
    lado: 'M 20 45 C 20 44 20 55 20 55',
    seOculta: true,
  },
  {
    nombre: 'oreja-cercana',
    frente: 'M 51.4 45 C 55.5 44 55.5 55 50.5 55',
    lado: 'M 44.5 46 C 50 43 50 57 43.5 56',
  },
  { nombre: 'ojo-lejano', frente: 'M 26 47 L 31 47', lado: 'M 22.5 47 L 25 47' },
  { nombre: 'ojo-cercano', frente: 'M 39 47 L 44 47', lado: 'M 29 47 L 34 47' },
  { nombre: 'nariz', frente: 'M 35 49 L 35 56 L 37 56.5', lado: 'M 25 49 L 18 56.5 L 23 57.5' },
  {
    nombre: 'boca',
    frente: 'M 30 63 C 33 64.5 37 64.5 40 63',
    lado: 'M 22 63.5 C 24 65 27 65 30 63.5',
  },
  {
    nombre: 'cuello',
    frente: 'M 28 70 L 27 81 M 42 70 L 43 81',
    lado: 'M 31 73 L 31.5 81 M 46 66 L 47 81',
  },
  {
    nombre: 'hombros',
    frente: 'M 12 96 C 15 86 22 83 27 81 M 43 81 C 48 83 55 86 58 96',
    lado: 'M 14 96 C 18 86 25 83 31.5 81 M 47 81 C 52 83 57 86 60 96',
  },
];

type Ficha = string | number;

const fichas = (d: string): Ficha[] =>
  d.split(' ').map((ficha) => (Number.isNaN(Number(ficha)) ? ficha : Number(ficha)));

export function mezclarTrazo(
  desde: readonly Ficha[],
  hasta: readonly Ficha[],
  giro: number,
): string {
  'worklet';
  let d = '';
  for (let i = 0; i < desde.length; i += 1) {
    const inicio = desde[i];
    const fin = hasta[i];
    const valor =
      typeof inicio === 'number' && typeof fin === 'number'
        ? Math.round((inicio + (fin - inicio) * giro) * 100) / 100
        : inicio;
    d += i === 0 ? `${valor}` : ` ${valor}`;
  }
  return d;
}

const PREPARADOS = TRAZOS_CABEZA.map((trazo) => ({
  ...trazo,
  desde: fichas(trazo.frente),
  hasta: fichas(trazo.lado),
}));

function TrazoCabeza({
  trazo,
  color,
  giro,
}: {
  trazo: (typeof PREPARADOS)[number];
  color: string;
  giro: SharedValue<number>;
}) {
  const { desde, hasta, seOculta, nombre } = trazo;
  const propiedades = useAnimatedProps(() => ({
    d: mezclarTrazo(desde, hasta, giro.get()),
    opacity: seOculta ? 1 - giro.get() : 1,
  }));
  return (
    <TrazoAnimado
      animatedProps={propiedades}
      fill="none"
      stroke={color}
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={GROSOR}
      testID={`cabeza-${nombre}`}
    />
  );
}

export function DibujoCabeza({ color, giro }: { color: string; giro: SharedValue<number> }) {
  return (
    <Svg
      height="100%"
      preserveAspectRatio="none"
      style={StyleSheet.absoluteFill}
      viewBox="0 0 70 100"
      width="100%"
    >
      {PREPARADOS.map((trazo) => (
        <TrazoCabeza key={trazo.nombre} color={color} giro={giro} trazo={trazo} />
      ))}
    </Svg>
  );
}
