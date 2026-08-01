import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
      '@cipherchat/protocol': path.resolve(__dirname, '../../packages/protocol/src'),
    },
  },
  optimizeDeps: {
    exclude: ['libsodium-wrappers'],
  },
  build: {
    target: 'esnext',
    sourcemap: true,
  },
  server: {
    port: 3000,
  },
})
