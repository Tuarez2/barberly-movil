// Capa de guía del escaneo automático (D-103): lee las lecturas por un temporizador (no por el
// render de la cámara), decide con la lógica pura y muestra la indicación, el avance y, a los 20 s
// sin captura, «Tomar las fotos manualmente» (plan B). Solo este componente se renderiza con cada
// cambio de indicación; el resto de la pantalla y la cámara no. No guarda nada (RN-27).
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Icono } from '@/componentes/icono';
import { conAlfa, espacios, radios, tipografia, useTema } from '@/tema';
import { textos } from '@/textos';
import { haptica } from '@/utilidades/haptica';

import { aLecturaEscaneo, leerLecturas } from './lecturas';
import {
  type Diagnostico,
  estadoInicial,
  evaluarEscaneo,
  type EstadoEscaneo,
  type Indicacion,
  type LadoPerfil,
  type PoseEscaneo,
} from './logica';
import { PanelUmbrales } from './panel-umbrales';

const t = textos.asesor;

// Cada cuánto se evalúa lo que ve la cámara. Distinto de los cuadros por segundo del detector.
export const EVALUAR_CADA_MS = 100;
const ALFA_VELO = 0.55;
const ALTO_BOTON = 44;
const PASOS_AVANCE = 10;

interface Props {
  pose: PoseEscaneo;
  // Se escanea con la cámara trasera: el yaw no va en espejo y la flecha se invierte en pantalla.
  trasera: boolean;
  // Escaneo en marcha: cámara lista, frontal, sin modo manual ni captura en curso.
  activo: boolean;
  // Sube cuando una captura automática no entró: se reinicia la estabilidad pero no los 20 s del plan B.
  reinicio: number;
  alDisparar: () => void;
  alElegirManual: () => void;
}

// Con la trasera la instrucción va a quien sostiene el teléfono, no a quien posa (T10.80).
function textoDe(indicacion: Indicacion, trasera: boolean): string {
  return trasera ? t.escaneo.trasera[indicacion] : t.escaneo[indicacion];
}

// Flecha hacia donde va la cabeza EN LA PANTALLA: con la frontal (espejo) la izquierda de la persona
// está a la izquierda; con la trasera está a la derecha.
export function flechaDe(lado: LadoPerfil | null, trasera: boolean): string | null {
  if (!lado) return null;
  const haciaLaIzquierda = (lado === 'izquierda') !== trasera;
  return haciaLaIzquierda ? '←' : '→';
}

export function GuiaEscaneo({
  pose,
  trasera,
  activo,
  reinicio,
  alDisparar,
  alElegirManual,
}: Props) {
  const { colores } = useTema();
  const [diagnostico, setDiagnostico] = useState<Diagnostico | null>(null);
  const [panel, setPanel] = useState(false);
  // Se crea al montar (efecto de abajo): `Date.now()` no se llama durante el render.
  const estado = useRef<EstadoEscaneo | null>(null);
  const alDispararRef = useRef(alDisparar);
  useEffect(() => {
    alDispararRef.current = alDisparar;
  }, [alDisparar]);
  const anterior = useRef<{
    indicacion: Indicacion;
    paso: number;
    manual: boolean;
    lado: LadoPerfil | null;
  } | null>(null);

  // El padre monta esta capa con una `key` por pose: cada una cuenta sus propios 20 s. Un `reinicio`
  // (la foto automática no entró) vuelve a empezar la estabilidad sin reiniciar esos 20 s.
  useEffect(() => {
    const ahora = Date.now();
    estado.current = {
      ...estadoInicial(pose, ahora, trasera),
      desde: estado.current?.desde ?? ahora,
    };
  }, [pose, trasera, reinicio]);

  useEffect(() => {
    if (!activo) return undefined;
    const temporizador = setInterval(() => {
      const ahora = Date.now();
      const actual = estado.current ?? estadoInicial(pose, ahora, trasera);
      const salida = evaluarEscaneo(actual, aLecturaEscaneo(leerLecturas(), ahora), ahora);
      estado.current = salida.estado;
      const nuevo = salida.diagnostico;
      const paso = Math.floor(nuevo.progreso * PASOS_AVANCE);
      const previo = anterior.current;
      // Solo se renderiza cuando algo visible cambió: indicación, un paso del avance o el botón.
      if (
        !previo ||
        previo.indicacion !== nuevo.indicacion ||
        previo.paso !== paso ||
        previo.manual !== nuevo.ofrecerManual ||
        previo.lado !== nuevo.ladoGiro
      ) {
        // Un toque suave cuando se cumplen todas las condiciones y empieza la cuenta de estabilidad.
        if (nuevo.indicacion === 'quieto' && previo?.indicacion !== 'quieto') haptica.toque();
        anterior.current = {
          indicacion: nuevo.indicacion,
          paso,
          manual: nuevo.ofrecerManual,
          lado: nuevo.ladoGiro,
        };
        setDiagnostico(nuevo);
      }
      if (nuevo.disparar) alDispararRef.current();
    }, EVALUAR_CADA_MS);
    return () => clearInterval(temporizador);
  }, [activo, pose, trasera]);

  const indicacion = diagnostico?.indicacion ?? 'sinRostro';
  const aviso = indicacion === 'sinLuz';
  const flecha = pose === 'perfil' ? flechaDe(diagnostico?.ladoGiro ?? null, trasera) : null;
  return (
    <>
      <View pointerEvents="box-none" style={estilos.capa}>
        <Pressable
          accessibilityLabel={`${textoDe(indicacion, trasera)}`}
          accessibilityRole="text"
          accessibilityLiveRegion="polite"
          // Solo en desarrollo: una pulsación larga abre el panel con los umbrales.
          onLongPress={__DEV__ ? () => setPanel((actual) => !actual) : undefined}
          style={[estilos.pista, { backgroundColor: conAlfa(colores.colorFondo, ALFA_VELO) }]}
          testID="escaneo-indicacion"
        >
          <View
            style={[
              estilos.punto,
              { backgroundColor: aviso ? colores.colorAcento : colores.colorExito },
            ]}
          />
          {flecha ? (
            <Text
              accessibilityElementsHidden
              importantForAccessibility="no"
              style={[tipografia.ayudaFuerte, { color: colores.colorTinta }]}
              testID="escaneo-flecha"
            >
              {flecha}
            </Text>
          ) : null}
          <Text style={[tipografia.ayudaFuerte, { color: colores.colorTinta }]}>
            {textoDe(indicacion, trasera)}
          </Text>
        </Pressable>
        <View
          accessibilityLabel={t.escaneo.progreso}
          accessibilityValue={{
            min: 0,
            max: 100,
            now: Math.round((diagnostico?.progreso ?? 0) * 100),
          }}
          style={[estilos.riel, { backgroundColor: conAlfa(colores.colorFondo, ALFA_VELO) }]}
          testID="escaneo-progreso"
        >
          <View
            style={[
              estilos.avance,
              {
                backgroundColor: colores.colorExito,
                width: `${Math.round((diagnostico?.progreso ?? 0) * 100)}%`,
              },
            ]}
          />
        </View>
        {diagnostico?.ofrecerManual ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.escaneo.manual}
            accessibilityHint={t.escaneo.pistaManual}
            onPress={() => {
              haptica.toque();
              alElegirManual();
            }}
            style={[estilos.manual, { backgroundColor: colores.colorPrimario }]}
            testID="boton-escaneo-manual"
          >
            <Icono nombre="camara" color={colores.colorSobrePrimario} tamano={18} />
            <Text style={[tipografia.ayudaFuerte, { color: colores.colorSobrePrimario }]}>
              {t.escaneo.manual}
            </Text>
          </Pressable>
        ) : null}
      </View>
      {__DEV__ && panel ? (
        <PanelUmbrales pose={pose} trasera={trasera} diagnostico={diagnostico} />
      ) : null}
    </>
  );
}

const estilos = StyleSheet.create({
  capa: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingBottom: espacios.espacio5,
    gap: espacios.espacio2,
  },
  pista: {
    alignItems: 'center',
    borderRadius: radios.radioHora,
    flexDirection: 'row',
    gap: espacios.espacioIcono,
    maxWidth: '92%',
    paddingHorizontal: espacios.espacioCompacto,
    paddingVertical: espacios.espacioIcono,
  },
  punto: { borderRadius: 4, height: 8, width: 8 },
  riel: { borderRadius: 3, height: 6, overflow: 'hidden', width: '56%' },
  avance: { borderRadius: 3, height: 6 },
  manual: {
    alignItems: 'center',
    borderRadius: radios.radioHora,
    flexDirection: 'row',
    gap: espacios.espacioIcono,
    minHeight: ALTO_BOTON,
    paddingHorizontal: espacios.espacio4,
  },
});
