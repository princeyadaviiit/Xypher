import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import path from 'path'

export default defineConfig({
  plugins: [react()],
  test: {
    globals: true,
    environment: 'happy-dom',
    setupFiles: ['./src/test/setup.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      include: ['src/lib/crypto/**', 'src/lib/services/**'],
      exclude: ['**/*.test.ts', '**/*.test.tsx'],
    },
    server: {
      deps: {
        inline: ['libsodium-wrappers', 'libsodium'],
      },
    },
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
      'libsodium-wrappers': path.resolve(__dirname, '../../node_modules/libsodium-wrappers/dist/modules/libsodium-wrappers.js'),
      'libsodium': path.resolve(__dirname, '../../node_modules/libsodium/dist/modules/libsodium.js'),
    },
    conditions: ['node', 'default'],
  },
})
