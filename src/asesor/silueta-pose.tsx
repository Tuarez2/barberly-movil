// Silueta guía de cada pose de la captura guiada (D-76, T8.34): frente, perfil y nuca. Solo
// orienta el encuadre (la app no detecta el rostro); se dibuja sobre la cámara sin tocar los toques.
import { StyleSheet, View } from 'react-native';
import Svg, { Ellipse, Path } from 'react-native-svg';

import type { PoseAsesor } from '@/api/asesor';
import { conAlfa, useTema } from '@/tema';

// Mismo marco que la guía de la cámara (GUIA_CAMARA en pantalla-asesor).
const ANCHO = 190;
const ALTO = 260;
const GROSOR = 3;
const ALFA_HOMBROS = 0.55;

const HOMBROS = 'M12 258 C22 212 58 194 95 194 C132 194 168 212 178 258';

function Frente({ color, hombros }: { color: string; hombros: string }) {
  return (
    <>
      <Ellipse cx={95} cy={98} rx={56} ry={74} stroke={color} strokeWidth={GROSOR} fill="none" />
      <Path d={HOMBROS} stroke={hombros} strokeWidth={GROSOR} fill="none" />
    </>
  );
}

// Perfil mirando a la izquierda: nuca a la derecha, nariz y mentón a la izquierda.
function Perfil({ color, hombros }: { color: string; hombros: string }) {
  return (
    <>
      <Path
        d="M100 26 C136 22 162 50 162 96 C162 136 152 164 136 180 L136 208 M84 176 C74 170 70 160 68 150 L60 142 L64 132 L52 116 L63 106 C62 66 72 30 100 26 Z"
        stroke={color}
        strokeWidth={GROSOR}
        strokeLinejoin="round"
        fill="none"
      />
      <Path d="M126 92 C134 94 136 110 128 116" stroke={color} strokeWidth={2} fill="none" />
      <Path
        d="M30 258 C52 222 96 208 150 214 C172 218 184 236 188 258"
        stroke={hombros}
        strokeWidth={GROSOR}
        fill="none"
      />
    </>
  );
}

// Nuca: la cabeza de espaldas, con orejas, la línea del nacimiento del pelo y el cuello.
function Nuca({ color, hombros }: { color: string; hombros: string }) {
  return (
    <>
      <Ellipse cx={95} cy={96} rx={58} ry={74} stroke={color} strokeWidth={GROSOR} fill="none" />
      <Path d="M38 94 C30 96 30 118 40 120" stroke={color} strokeWidth={2} fill="none" />
      <Path d="M152 94 C160 96 160 118 150 120" stroke={color} strokeWidth={2} fill="none" />
      <Path
        d="M62 150 C78 162 112 162 128 150"
        stroke={color}
        strokeWidth={2}
        strokeDasharray="6 5"
        fill="none"
      />
      <Path d="M74 166 L72 196 M116 166 L118 196" stroke={color} strokeWidth={GROSOR} fill="none" />
      <Path d={HOMBROS} stroke={hombros} strokeWidth={GROSOR} fill="none" />
    </>
  );
}

const DIBUJOS = { frente: Frente, perfil: Perfil, nuca: Nuca } as const;

export function SiluetaPose({ pose }: { pose: PoseAsesor }) {
  const { colores } = useTema();
  const Dibujo = DIBUJOS[pose];
  return (
    <View pointerEvents="none" style={estilos.contenedor} testID={`silueta-${pose}`}>
      <Svg width={ANCHO} height={ALTO} viewBox={`0 0 ${ANCHO} ${ALTO}`}>
        <Dibujo color={colores.colorAcento} hombros={conAlfa(colores.colorAcento, ALFA_HOMBROS)} />
      </Svg>
    </View>
  );
}

const estilos = StyleSheet.create({
  contenedor: { width: ANCHO, height: ALTO },
});
