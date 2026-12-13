import expo from 'eslint-config-expo/flat.js';
import prettier from 'eslint-config-prettier';

const ignorados = {
  ignores: ['**/node_modules/', '**/dist/', '**/.expo/', '**/coverage/', 'android/', 'ios/'],
};

export default [
  ignorados,
  ...expo,
  {
    files: ['**/*.ts', '**/*.tsx'],
    rules: {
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
      'no-restricted-syntax': 'off',
    },
  },
  prettier,
];
