// Cámara del asesor con react-native-vision-camera (D-103): reemplaza a expo-camera. Sirve a la vez
// para el escaneo automático (detector de rostro y luz, en frente y perfil), la foto al tocar el botón
// y la cámara trasera de la nuca. Va memorizada: si su padre se renderizara por cada lectura, la
// librería recrearía las salidas de la cámara; las lecturas viajan por `lecturas.ts`, no por props.
// Nada de video ni de fotogramas se guarda (RN-27); la foto va a un archivo temporal que el
// llamador borra.
import {
  memo,
  type Ref,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import { File, Paths } from 'expo-file-system';
import { AppState, type StyleProp, StyleSheet, View, type ViewStyle } from 'react-native';
import {
  Camera,
  type CameraRef,
  useCameraDevice,
  usePhotoOutput,
} from 'react-native-vision-camera';

import { limpiarLecturas, publicarMedidaFoto, rostroAlDisparar } from './lecturas';
import {
  type NivelAnalisis,
  RESOLUCION_FOTO,
  RESTRICCIONES_CAMARA,
  useAnalisisEscaneo,
  useRespaldoExposicion,
} from './salidas';

// Nivel del respaldo que ya se alcanzó en esta sesión de la app, POR LADO: si una cámara rechazó una
// combinación, no se vuelve a intentar (ni a fallar) en cada apertura, pero la otra cámara sí puede
// aceptarla. Se pierde al cerrar la app (D-103).
const nivelesAlcanzados: Record<'front' | 'back', NivelAnalisis> = { front: 0, back: 0 };

export function reiniciarNivelCamara() {
  nivelesAlcanzados.front = 0;
  nivelesAlcanzados.back = 0;
}

// Cada cuánto se comprueba, tras cambiar de lado, que la cámara ya tiene su controlador (ms), y hasta
// cuándo se insiste.
const COMPROBAR_LISTA_CADA_MS = 150;
const COMPROBAR_LISTA_HASTA_MS = 6000;

// RN-27: la librería deja la foto en la carpeta temporal del sistema, que no siempre es la caché que
// conoce `borrarTemporales`. Se mueve a `Paths.cache` apenas llega, con un nombre único (nunca el
// original, que chocaría con una foto anterior) y esperando a que el movimiento termine: `move` de
// expo-file-system es asíncrono. Si falla, se borra el original en el acto y la captura falla.
async function moverACache(rutaArchivo: string): Promise<string> {
  const origen = new File(`file://${rutaArchivo}`);
  const destino = new File(
    Paths.cache,
    `asesor-${Date.now()}-${Math.random().toString(36).slice(2, 10)}.jpg`,
  );
  try {
    await origen.move(destino);
    return destino.uri;
  } catch (error) {
    try {
      if (origen.exists) origen.delete();
    } catch {
      // Sin registro: ni la ruta ni la foto van a los logs (RN-27).
    }
    throw error;
  }
}

export type LadoCamara = 'front' | 'back';
export type ModoFlashCamara = 'off' | 'on' | 'auto';

export interface CamaraEscaneoRef {
  // Toma la foto a un archivo temporal. Devuelve su URI (file://) o null si la cámara no está lista.
  tomarFoto: () => Promise<{ uri: string } | null>;
}

interface Props {
  ref?: Ref<CamaraEscaneoRef>;
  lado: LadoCamara;
  // Flash de la trasera al tomar la foto; la frontal no tiene (el velo de pantalla lo pone el llamador).
  flash: ModoFlashCamara;
  // Un escaneo automático en curso: conecta el análisis (detector de rostro y medición de luz).
  escaneo: boolean;
  // La cámara de este lado no aceptó ninguna combinación con análisis: solo queda el botón.
  alSinAnalisis: (lado: LadoCamara) => void;
  alIniciar: () => void;
  // La sesión se detuvo (segundo plano, cambio de cámara): no se captura hasta que vuelva a iniciar.
  alDetener: () => void;
  accessibilityLabel: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

function CamaraEscaneoBase({
  ref,
  lado,
  flash,
  escaneo,
  alSinAnalisis,
  alIniciar,
  alDetener,
  accessibilityLabel,
  testID,
  style,
}: Props) {
  const dispositivo = useCameraDevice(lado);
  const salidaFoto = usePhotoOutput({
    targetResolution: RESOLUCION_FOTO,
    quality: 0.9,
    qualityPrioritization: 'balanced',
  });
  const [niveles, setNiveles] = useState({ ...nivelesAlcanzados });
  const nivel = niveles[lado];
  const analisis = useAnalisisEscaneo(nivel);
  const camara = useRef<CameraRef>(null);
  const [primerPlano, setPrimerPlano] = useState(AppState.currentState === 'active');

  useEffect(() => {
    const suscripcion = AppState.addEventListener('change', (estado) =>
      setPrimerPlano(estado === 'active'),
    );
    return () => suscripcion.remove();
  }, []);

  // Sin escaneo, o al cambiar de cámara, no queda ninguna lectura vieja que pueda disparar nada.
  useEffect(() => {
    if (!escaneo) limpiarLecturas();
    return limpiarLecturas;
  }, [escaneo, lado]);
  // En pausa (segundo plano, galería) no queda ninguna lectura vieja que pueda disparar a ciegas.
  useEffect(() => {
    if (!primerPlano) limpiarLecturas();
  }, [primerPlano]);
  useRespaldoExposicion(camara, escaneo && primerPlano);

  useImperativeHandle(
    ref,
    () => ({
      tomarFoto: async () => {
        // Solo desarrollo: lo que se veía del rostro justo al disparar.
        const rostro = rostroAlDisparar(lado === 'back');
        const archivo = await salidaFoto.capturePhotoToFile(
          { flashMode: lado === 'back' ? flash : 'off' },
          {},
        );
        if (!archivo?.filePath) return null;
        // Solo desarrollo: las medidas de la foto, para el panel (RN-27: solo números).
        publicarMedidaFoto(archivo.width, archivo.height, rostro);
        return { uri: await moverACache(archivo.filePath) };
      },
    }),
    [salidaFoto, lado, flash],
  );

  // D-103: el análisis (detector y luz) vale con las dos cámaras en frente y perfil; la nuca no lo usa.
  const conAnalisis = escaneo && nivel < 2;
  // Sin ninguna combinación con análisis (ya alcanzado antes o recién rechazada) se avisa.
  const sinAnalisis = escaneo && nivel === 2;
  useEffect(() => {
    if (sinAnalisis) alSinAnalisis(lado);
  }, [sinAnalisis, alSinAnalisis, lado]);

  // La cámara rechazó la combinación de usos (frontales de gama baja): se baja un nivel y se vuelve a
  // conectar, sin mostrar el error. Los errores sin análisis conectado no son de esta combinación.
  const alFallar = useCallback(() => {
    if (!conAnalisis) return;
    const siguiente: NivelAnalisis = nivel === 0 ? 1 : 2;
    nivelesAlcanzados[lado] = siguiente;
    setNiveles((previos) => ({ ...previos, [lado]: siguiente }));
  }, [conAnalisis, nivel, lado]);

  const alIniciarEstable = useCallback(() => alIniciar(), [alIniciar]);

  // Al cambiar de cámara la sesión se reconfigura sin pararse y `onStarted` puede no repetirse; sin
  // esto la pantalla se queda esperando «lista» y el disparador no hace nada. Se avisa cuando el
  // controlador ya es el del dispositivo de este lado.
  const idDispositivo = dispositivo?.id;
  useEffect(() => {
    if (!idDispositivo) return undefined;
    const inicio = Date.now();
    const temporizador = setInterval(() => {
      if (camara.current?.controller?.device?.id === idDispositivo) {
        clearInterval(temporizador);
        alIniciar();
      } else if (Date.now() - inicio >= COMPROBAR_LISTA_HASTA_MS) {
        clearInterval(temporizador);
      }
    }, COMPROBAR_LISTA_CADA_MS);
    return () => clearInterval(temporizador);
  }, [idDispositivo, alIniciar]);
  const alDetenerEstable = useCallback(() => alDetener(), [alDetener]);
  const salidas = conAnalisis ? [salidaFoto, analisis] : [salidaFoto];

  return (
    <View
      accessibilityLabel={accessibilityLabel}
      style={[StyleSheet.absoluteFill, style]}
      testID={testID}
    >
      {dispositivo ? (
        <Camera
          ref={camara}
          constraints={RESTRICCIONES_CAMARA}
          device={dispositivo}
          isActive={primerPlano}
          onError={alFallar}
          onStarted={alIniciarEstable}
          onStopped={alDetenerEstable}
          outputs={salidas}
          style={StyleSheet.absoluteFill}
        />
      ) : null}
    </View>
  );
}

export const CamaraEscaneo = memo(CamaraEscaneoBase);
