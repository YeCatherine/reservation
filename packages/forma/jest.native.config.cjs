// React Native component tests (test/native). Vitest runs everything else.
// Babel is configured inline so no babel.config.js affects the web build.
module.exports = {
  preset: 'react-native',
  rootDir: __dirname,
  testMatch: ['<rootDir>/test/native/**/*.test.{ts,tsx}'],
  setupFilesAfterEnv: ['<rootDir>/test/native/setup.ts'],
  transform: {
    '^.+\\.(js|jsx|ts|tsx)$': [
      'babel-jest',
      {
        configFile: false,
        babelrc: false,
        presets: ['module:@react-native/babel-preset'],
      },
    ],
  },
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?)/)',
  ],
};
