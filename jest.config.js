module.exports = {
  preset: 'jest-expo',
  testMatch: ['**/*.prueba.tsx'],
  resolver: 'react-native-reanimated/jest/resolver',
  setupFilesAfterEnv: ['<rootDir>/pruebas/configurar-jest.js'],
  moduleNameMapper: {
    // Lucide publica ESM para React Native; en Jest se usa su versión CommonJS.
    '^lucide-react-native$':
      '<rootDir>/node_modules/lucide-react-native/dist/cjs/lucide-react-native.js',
    '^@/assets/(.*)$': '<rootDir>/assets/$1',
    '^@/(.*)$': '<rootDir>/src/$1',
  },
};
