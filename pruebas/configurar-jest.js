/* global beforeEach */
// Configuracion comun de jest-expo (D-26): Reanimated corre sin motor nativo con su resolutor de Jest.
require('react-native-reanimated').setUpTests();
process.env.EXPO_PUBLIC_URL_API ??= 'http://api.prueba/api/v1';

// D-73: onlineManager es un singleton global de TanStack Query; cada prueba arranca en línea.
const { onlineManager } = require('@tanstack/react-query');
beforeEach(() => {
  onlineManager.setOnline(true);
});
