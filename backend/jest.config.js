module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/tests'],
  testTimeout: 60000,
  collectCoverageFrom: ['src/**/*.ts', '!src/server.ts', '!src/scripts/**'],
};