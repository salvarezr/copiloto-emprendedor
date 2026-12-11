import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: ['packages/**/src/**/*.test.ts', 'services/**/src/**/*.test.ts'],
    environment: 'node',
    setupFiles: ['./vitest.setup.ts'],
    // Los tests de integración comparten la BD copiloto_test.
    fileParallelism: false,
    testTimeout: 20000,
    hookTimeout: 30000
  }
})
