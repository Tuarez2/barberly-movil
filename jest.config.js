module.exports = {
  preset: 'jest-expo',
  // Memoria acotada: dos procesos fuera del CI, que se reemplazan si pasan de 800 MB.
  ...(process.env.CI ? {} : { maxWorkers: 2 }),
  workerIdleMemoryLimit: '800MB',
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
