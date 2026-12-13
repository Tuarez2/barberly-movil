import expo from 'eslint-config-expo/flat.js';
import prettier from 'eslint-config-prettier';
import reactNativeA11y from 'eslint-plugin-react-native-a11y';

// T8.73: reglas de accesibilidad de React Native (basic + android) en modo aviso (warn).
// Se desactiva has-accessibility-hint porque genera ruido sobre cada accessibilityLabel autosuficiente.
const reglasA11yRnAviso = Object.fromEntries(
  Object.entries({
    ...(reactNativeA11y.configs?.basic?.rules ?? {}),
    ...(reactNativeA11y.configs?.android?.rules ?? {}),
  }).map(([regla, configuracion]) => {
    if (regla === 'react-native-a11y/has-accessibility-hint') return [regla, 'off'];
    if (Array.isArray(configuracion)) return [regla, ['warn', ...configuracion.slice(1)]];
    return [regla, configuracion === 'off' || configuracion === 0 ? 'off' : 'warn'];
  }),
);

const reglasA11yRnApagadas = Object.fromEntries(
  Object.keys(reglasA11yRnAviso).map((regla) => [regla, 'off']),
);

const ignorados = {
  ignores: ['**/node_modules/', '**/dist/', '**/.expo/', '**/coverage/', 'android/', 'ios/'],
};

export default [
  ignorados,
  ...expo,
  {
    files: ['**/*.ts', '**/*.tsx'],
    plugins: { 'react-native-a11y': reactNativeA11y },
    rules: {
      ...reglasA11yRnAviso,
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'react-native',
              importNames: ['ActivityIndicator'],
              message:
                'Usa Esqueleto o pulsación suave en lugar de ActivityIndicator (identidad-visual.md §6.1).',
            },
            {
              name: 'firebase/auth',
              importNames: ['sendEmailVerification', 'sendPasswordResetEmail'],
              message:
                'D-81: no uses sendEmailVerification ni sendPasswordResetEmail (exponen apiKey); usa POST /autenticacion/correo-verificacion o /recuperar-clave.',
            },
          ],
        },
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector:
            'CallExpression[callee.name=/^(sendEmailVerification|sendPasswordResetEmail)$/], CallExpression[callee.property.name=/^(sendEmailVerification|sendPasswordResetEmail)$/]',
          message:
            'D-81: no llames a sendEmailVerification ni sendPasswordResetEmail; usa los endpoints propios de la API.',
        },
      ],
    },
  },
  {
    files: ['pruebas/**/*.ts', 'pruebas/**/*.tsx'],
    rules: {
      ...reglasA11yRnApagadas,
      'no-restricted-syntax': 'off',
    },
  },
  prettier,
];
