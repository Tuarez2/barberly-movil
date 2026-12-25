// D-136: «Así salen mejor tus fotos». Sale sola la primera vez, antes de abrir la cámara, y desde el
// «?» de la cámara encima de ella. Dos dibujos neutros con las mismas guías de la cámara: de frente, en
// el óvalo; de lado, una cabeza que gira hasta medio lado y se detiene (quieta con «reducir
// movimiento»). Se anima cada vez que se monta.
import { StatusBar } from 'expo-status-bar';
import { type ReactNode, useEffect, useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Boton } from '@/componentes/boton';
import { TituloDestacado } from '@/componentes/titulo-destacado';
import {
  espacios,
  ForzarModo,
  type ModoTema,
  movimiento,
  radios,
  tipografia,
  useTema,
  colores as coloresPorModo,
} from '@/tema';
import { textos } from '@/textos';

import { DibujoCabeza } from './dibujo-cabeza';
import { ASPECTO_VISTA } from './escaneo/vista';
import { GuiaPose } from './silueta-pose';

const t = textos.asesor;

// Alto de cada dibujo según la pantalla: a 360 × 640 con letra normal todo cabe sin desplazarse.
export const ALTO_DIBUJO = { minimo: 112, maximo: 190, fraccion: 0.2 } as const;
export const GIRO_ESPERA_MS = 700;
export const GIRO_DURACION_MS = movimiento.duracionLenta * 3;

export function altoDeDibujo(altoVentana: number): number {
  return Math.round(
    Math.min(ALTO_DIBUJO.maximo, Math.max(ALTO_DIBUJO.minimo, altoVentana * ALTO_DIBUJO.fraccion)),
  );
}

function DibujoFrente() {
  const { colores } = useTema();
  const giro = useSharedValue(0);
  return (
    <>
      <DibujoCabeza color={colores.colorTextoSecundario} giro={giro} />
      <GuiaPose completa pose="frente" />
    </>
  );
}

function DibujoLado() {
  const { colores } = useTema();
  const reducir = useReducedMotion();
  const giro = useSharedValue(reducir ? 1 : 0);
  // La guía pasa a verde cuando la cabeza se detiene.
  const [detenida, setDetenida] = useState(reducir);

  useEffect(() => {
    if (reducir) {
      giro.set(1);
      return undefined;
    }
    giro.set(0);
    giro.set(withDelay(GIRO_ESPERA_MS, withTiming(1, { duration: GIRO_DURACION_MS })));
    const aviso = setTimeout(() => setDetenida(true), GIRO_ESPERA_MS + GIRO_DURACION_MS);
    return () => clearTimeout(aviso);
  }, [giro, reducir]);

  return (
    <>
      <DibujoCabeza color={colores.colorTextoSecundario} giro={giro} />
      <GuiaPose completa={detenida || reducir} pose="perfil" />
    </>
  );
}

function Paso({
  alto,
  texto,
  testID,
  children,
}: {
  alto: number;
  texto: string;
  testID: string;
  children: ReactNode;
}) {
  const { colores } = useTema();
  return (
    <View style={estilos.paso}>
      {/* Decorativo para el lector de pantalla: lo que dice está en el texto de al lado. */}
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={[
          estilos.marco,
          { backgroundColor: colores.colorSuperficie, height: alto, width: alto * ASPECTO_VISTA },
        ]}
        testID={testID}
      >
        {children}
      </View>
      <Text style={[tipografia.textoChico, estilos.texto, { color: colores.colorTinta }]}>
        {texto}
      </Text>
    </View>
  );
}

export function ContenidoInstrucciones() {
  const { colores } = useTema();
  const alto = altoDeDibujo(useWindowDimensions().height);
  return (
    <View style={estilos.contenido} testID="instrucciones-fotos">
      <TituloDestacado
        tramos={[t.instrucciones.titulo[0], { texto: t.instrucciones.titulo[1] }]}
        testID="titulo-instrucciones"
      />
      <Paso alto={alto} testID="dibujo-frente" texto={t.instrucciones.frente}>
        <DibujoFrente />
      </Paso>
      <Paso alto={alto} testID="dibujo-lado" texto={t.instrucciones.lado}>
        <DibujoLado />
      </Paso>
      <Text style={[tipografia.textoChico, { color: colores.colorTextoSecundario }]}>
        {t.instrucciones.nota}
      </Text>
    </View>
  );
}

// Sobre la cámara, sin desmontarla. «Atrás» y «Entendido» solo cierran la tarjeta.
export function InstruccionesSobreCamara({
  visible,
  modo,
  alCerrar,
}: {
  visible: boolean;
  // El tema de la app: aquí ya rige el oscuro forzado de la cámara.
  modo: ModoTema;
  alCerrar: () => void;
}) {
  return (
    <Modal
      animationType="fade"
      backdropColor={coloresPorModo[modo].colorFondo}
      onRequestClose={alCerrar}
      statusBarTranslucent
      testID="modal-instrucciones"
      visible={visible}
    >
      {visible ? (
        <ForzarModo modo={modo}>
          <TarjetaSobreCamara alCerrar={alCerrar} />
        </ForzarModo>
      ) : null}
    </Modal>
  );
}

function TarjetaSobreCamara({ alCerrar }: { alCerrar: () => void }) {
  const { colores, modo } = useTema();
  const margenes = useSafeAreaInsets();
  return (
    <View
      accessibilityViewIsModal
      style={[estilos.pantalla, { backgroundColor: colores.colorFondo }]}
    >
      <StatusBar style={modo === 'oscuro' ? 'light' : 'dark'} />
      <ScrollView
        contentContainerStyle={[estilos.margenes, { paddingTop: margenes.top + espacios.espacio4 }]}
      >
        <ContenidoInstrucciones />
      </ScrollView>
      <View style={[estilos.margenes, { paddingBottom: margenes.bottom + espacios.espacio4 }]}>
        <Boton etiqueta={t.entendido} alPresionar={alCerrar} testID="boton-cerrar-instrucciones" />
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  pantalla: { flex: 1 },
  margenes: { paddingHorizontal: espacios.espacio5, paddingVertical: espacios.espacio3 },
  contenido: { gap: espacios.espacioOpcion },
  paso: { alignItems: 'center', flexDirection: 'row', gap: espacios.espacio3 },
  marco: { borderRadius: radios.radioBoton, overflow: 'hidden' },
  texto: { flex: 1 },
});
