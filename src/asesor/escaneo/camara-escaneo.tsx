// Cámara del asesor con react-native-vision-camera (D-103): reemplaza a expo-camera. Sirve a la vez
// para el escaneo automático (detector de rostro y luz, solo con la frontal), el modo manual y la
// cámara trasera de la nuca. Va memorizada: si su padre se renderizara por cada lectura, la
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

import { limpiarLecturas } from './lecturas';
import { RESTRICCIONES_CAMARA, useRespaldoExposicion, useSalidasEscaneo } from './salidas';

// RN-27: la librería deja la foto en la carpeta temporal del sistema, que no siempre es la caché que
// conoce `borrarTemporales`. Se mueve a `Paths.cache` apenas llega para que se borre con el resto
// de los temporales del intento; si no se puede mover, se borra en el acto y la captura falla.
function moverACache(rutaArchivo: string): string {
  const origen = new File(`file://${rutaArchivo}`);
  try {
    origen.move(Paths.cache);
    return origen.uri;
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
  // Un escaneo automático en curso: conecta el detector de rostro y la medición de luz.
  escaneo: boolean;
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
  alIniciar,
  alDetener,
  accessibilityLabel,
  testID,
  style,
}: Props) {
  const dispositivo = useCameraDevice(lado);
  const salidaFoto = usePhotoOutput({ quality: 0.9, qualityPrioritization: 'balanced' });
  const [detector, luz] = useSalidasEscaneo();
  const camara = useRef<CameraRef>(null);
  const [primerPlano, setPrimerPlano] = useState(AppState.currentState === 'active');

  useEffect(() => {
    const suscripcion = AppState.addEventListener('change', (estado) =>
      setPrimerPlano(estado === 'active'),
    );
    return () => suscripcion.remove();
  }, []);

  // Sin escaneo (o con la trasera) no queda ninguna lectura vieja que pueda disparar nada.
  useEffect(() => {
    if (!escaneo) limpiarLecturas();
    return limpiarLecturas;
  }, [escaneo]);
  // En pausa (segundo plano, galería) no queda ninguna lectura vieja que pueda disparar a ciegas.
  useEffect(() => {
    if (!primerPlano) limpiarLecturas();
  }, [primerPlano]);
  useRespaldoExposicion(camara, escaneo && primerPlano);

  useImperativeHandle(
    ref,
    () => ({
      tomarFoto: async () => {
        const archivo = await salidaFoto.capturePhotoToFile(
          { flashMode: lado === 'back' ? flash : 'off' },
          {},
        );
        return archivo?.filePath ? { uri: moverACache(archivo.filePath) } : null;
      },
    }),
    [salidaFoto, lado, flash],
  );

  const alIniciarEstable = useCallback(() => alIniciar(), [alIniciar]);
  const alDetenerEstable = useCallback(() => alDetener(), [alDetener]);
  const salidas = escaneo && lado === 'front' ? [salidaFoto, detector, luz] : [salidaFoto];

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
