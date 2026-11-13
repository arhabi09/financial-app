import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vitest/config'

// Tests that need the Firebase emulators. Run via `npm run test:emulator`.
export default defineConfig({
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: {
    environment: 'node',
    globals: true,
    include: ['src/**/*.emulator.test.ts'],
    testTimeout: 20000,
    hookTimeout: 20000,
    fileParallelism: false,
  },
})
