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
import { AppState, type StyleProp, StyleSheet, View, type ViewStyle } from 'react-native';
import {
  Camera,
  type CameraRef,
  useCameraDevice,
  usePhotoOutput,
} from 'react-native-vision-camera';

import { limpiarLecturas } from './lecturas';
import { RESTRICCIONES_CAMARA, useRespaldoExposicion, useSalidasEscaneo } from './salidas';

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
  useRespaldoExposicion(camara, escaneo && primerPlano);

  useImperativeHandle(
    ref,
    () => ({
      tomarFoto: async () => {
        const archivo = await salidaFoto.capturePhotoToFile(
          { flashMode: lado === 'back' ? flash : 'off' },
          {},
        );
        return archivo?.filePath ? { uri: `file://${archivo.filePath}` } : null;
      },
    }),
    [salidaFoto, lado, flash],
  );

  const alIniciarEstable = useCallback(() => alIniciar(), [alIniciar]);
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
          outputs={salidas}
          style={StyleSheet.absoluteFill}
        />
      ) : null}
    </View>
  );
}

export const CamaraEscaneo = memo(CamaraEscaneoBase);
