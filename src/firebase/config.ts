// Configuración pública del proyecto de Firebase barberly-f9a2b (D-40). No es un secreto: identifica
// la app ante Firebase Authentication; las reglas de acceso las aplica la API al canjear el ID token.
export const configuracionFirebase = {
  apiKey: 'AIzaSyChH9-mbM6YiTG5zQZGV7EyLG-w4CWaoQo',
  authDomain: 'barberly-f9a2b.firebaseapp.com',
  projectId: 'barberly-f9a2b',
  storageBucket: 'barberly-f9a2b.firebasestorage.app',
  messagingSenderId: '735798237409',
  appId: '1:735798237409:web:fcd41f40eb63457606bfa0',
} as const;

// Cliente web de OAuth: Google Sign-In lo usa para emitir un idToken que Firebase acepta.
export const idClienteWebGoogle =
  '735798237409-km79mmget7516fiq2ppaqi56slii84rm.apps.googleusercontent.com';
