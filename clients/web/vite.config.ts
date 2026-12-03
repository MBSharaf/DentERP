import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  base: process.env.VITE_BASE_PATH || '/',
  plugins: [react(), tailwindcss()],
  server: {
    host: true,
    port: 5173,
    strictPort: true,
    allowedHosts: true,
    proxy: {
      '/api': {
        target: 'http://localhost:5280',
        changeOrigin: true,
      },
      '/health': {
        target: 'http://localhost:5280',
        changeOrigin: true,
      },
      '/scalar': {
        target: 'http://localhost:5280',
        changeOrigin: true,
      },
      '/openapi': {
        target: 'http://localhost:5280',
        changeOrigin: true,
      },
    },
  },
  preview: {
    host: true,
    port: 4173,
    allowedHosts: true,
    proxy: {
      '/api': {
        target: 'http://localhost:5280',
        changeOrigin: true,
      },
      '/health': {
        target: 'http://localhost:5280',
        changeOrigin: true,
      },
    },
  },
  build: {
    target: 'es2022',
    sourcemap: false,
    chunkSizeWarningLimit: 600,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'vendor-three', test: /node_modules[\\/]three/ },
            { name: 'vendor-charts', test: /node_modules[\\/](recharts|d3-)/ },
            { name: 'vendor-motion', test: /node_modules[\\/]framer-motion/ },
            { name: 'vendor-icons', test: /node_modules[\\/](@phosphor-icons|lucide-react)/ },
            { name: 'vendor-react', test: /node_modules[\\/](react|react-dom|@tanstack)/ },
          ],
        },
      },
    },
  },
})
