/* global beforeEach, jest */
// Configuracion comun de jest-expo (D-26): Reanimated corre sin motor nativo con su resolutor de Jest.
require('react-native-reanimated').setUpTests();
require('react-native-gesture-handler/jestSetup');
// Gesture Handler pide el runtime de UI al cargarse. Jest usa Worklets web.
jest.mock('react-native-worklets', () => ({
  ...jest.requireActual('react-native-worklets'),
  getUIRuntimeHolder: () => ({}),
}));
// D-111: mock oficial de react-native-keyboard-controller para correr sin módulo nativo en Jest.
jest.mock('react-native-keyboard-controller', () =>
  require('react-native-keyboard-controller/jest'),
);
process.env.EXPO_PUBLIC_URL_API ??= 'http://api.prueba/api/v1';
// D-103: react-native-vision-camera y su detector son módulos nativos (Nitro) que Jest no carga.
// Por defecto no hay cámara ni permiso; las pruebas del escaneo los reemplazan con su propio mock.
jest.mock('react-native-vision-camera', () => ({
  Camera: () => null,
  CommonResolutions: { VGA_4_3: { width: 480, height: 640 } },
  useCameraDevice: () => undefined,
  useCameraPermission: () => ({
    hasPermission: false,
    canRequestPermission: true,
    requestPermission: jest.fn(),
  }),
  useFrameOutput: () => ({}),
  usePhotoOutput: () => ({}),
}));
jest.mock('react-native-vision-camera-face-detector', () => ({
  useFaceDetector: () => ({ detectFaces: () => [] }),
  createImageFaceDetector: () => ({ detectFaces: () => [] }),
}));

// D-73: onlineManager es un singleton global de TanStack Query; cada prueba arranca en línea.
const { onlineManager } = require('@tanstack/react-query');
beforeEach(() => {
  onlineManager.setOnline(true);
});

// D-136: en las pruebas, las instrucciones de las fotos ya se vieron; instrucciones-fotos.prueba.tsx
// usa la marca real.
jest.mock('@/asesor/guia-fotos', () => ({
  useGuiaFotos: () => ({ vista: true, marcarVista: () => undefined }),
}));
