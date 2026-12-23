// Cámara simulada del asesor (D-103): reemplaza a react-native-vision-camera y a la vista de la
// cámara en las pruebas de pantalla. Se usa desde jest.mock:
//   jest.mock('@/asesor/escaneo/camara-escaneo', () => require('./camara-simulada').moduloCamara());
//   jest.mock('react-native-vision-camera', () => require('./camara-simulada').moduloVisionCamera());
// La guía de escaneo es la real: sin lecturas publicadas no dispara sola.
import type { Ref } from 'react';

export interface EstadoCamaraSimulada {
  tomarFoto: jest.Mock;
  listaAuto: boolean;
  alIniciar: (() => void) | null;
  alSinAnalisis: ((lado: string) => void) | null;
  montajes: number;
  renders: { facing?: string; flash?: string; escaneo?: boolean }[];
  permiso: { hasPermission: boolean; canRequestPermission: boolean };
  pedirPermiso: jest.Mock;
}

export const camara: EstadoCamaraSimulada = {
  tomarFoto: jest.fn(),
  listaAuto: true,
  alIniciar: null,
  alSinAnalisis: null,
  montajes: 0,
  renders: [],
  permiso: { hasPermission: true, canRequestPermission: true },
  pedirPermiso: jest.fn(),
};

export function reiniciarCamaraSimulada() {
  camara.tomarFoto.mockReset();
  camara.pedirPermiso.mockReset();
  camara.listaAuto = true;
  camara.alIniciar = null;
  camara.alSinAnalisis = null;
  camara.montajes = 0;
  camara.renders.length = 0;
  camara.permiso = { hasPermission: true, canRequestPermission: true };
}

export function moduloCamara() {
  const React = jest.requireActual<typeof import('react')>('react');
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  function CamaraEscaneo(propiedades: {
    ref?: Ref<unknown>;
    lado: string;
    flash: string;
    escaneo: boolean;
    alIniciar: () => void;
    alSinAnalisis: (lado: string) => void;
    testID?: string;
    accessibilityLabel?: string;
  }) {
    camara.renders.push({
      facing: propiedades.lado,
      flash: propiedades.flash,
      escaneo: propiedades.escaneo,
    });
    React.useImperativeHandle(propiedades.ref, () => ({
      tomarFoto: () => camara.tomarFoto() as Promise<{ uri: string } | null>,
    }));
    // Cuenta los montajes: girar la cámara no debe montar otra (T8.66).
    React.useEffect(() => {
      camara.montajes += 1;
    }, []);
    React.useEffect(() => {
      camara.alIniciar = propiedades.alIniciar;
      camara.alSinAnalisis = propiedades.alSinAnalisis;
      if (camara.listaAuto) propiedades.alIniciar();
    }, [propiedades]);
    // nativeID expone qué cámara está activa (frontal o trasera) a las pruebas.
    return React.createElement(View, {
      testID: propiedades.testID,
      nativeID: propiedades.lado,
      // accessibilityValue expone el modo del flash que recibe la cámara.
      accessibilityValue: { text: propiedades.flash },
      accessibilityLabel: propiedades.accessibilityLabel,
    });
  }
  return { CamaraEscaneo };
}

export function moduloVisionCamera() {
  return {
    useCameraPermission: () => ({
      hasPermission: camara.permiso.hasPermission,
      canRequestPermission: camara.permiso.canRequestPermission,
      requestPermission: camara.pedirPermiso,
    }),
  };
}
