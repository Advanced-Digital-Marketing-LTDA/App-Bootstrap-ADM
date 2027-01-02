// Pages and src/env.ts are left to the browser tests and the build.
export default {
  mutate: ['src/lib/**/*.ts', 'src/routes/**/*.ts'],
  testRunner: 'vitest',
  plugins: ['@stryker-mutator/vitest-runner'],
  reporters: ['clear-text'],
  thresholds: { high: 90, low: 80, break: 80 },
};
