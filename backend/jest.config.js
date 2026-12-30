/** Jest — runs against the TEST database only (thebillion_test_staging, reset before every run). See tests/env.js */
module.exports = {
  testEnvironment: 'node',
  testMatch: ['<rootDir>/tests/**/*.test.js'],
  setupFiles: ['<rootDir>/tests/env.js'],
  globalSetup: '<rootDir>/tests/global-setup.js',
  testTimeout: 180000,
  maxWorkers: 1,
  testSequencer: '<rootDir>/tests/sequencer.js'
};
