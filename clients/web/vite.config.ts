import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const DEV_PORT = 5173
const PREVIEW_PORT = 4173
const API_ORIGIN = 'http://localhost:5280'
const CHUNK_SIZE_WARNING_KB = 600

// Higher priority wins when a module matches several groups.
const PRIORITY_CORE = 20
const PRIORITY_FEATURE = 10

const apiProxy = (paths: string[]) =>
  Object.fromEntries(paths.map((p) => [p, { target: API_ORIGIN, changeOrigin: true }]))

// Each regex matches a module path inside node_modules (either slash style).
// React core: matches "node_modules/react/index.js", "node_modules\\react-dom\\client.js";
// rejects "node_modules/react-is/index.js" and "node_modules/recharts/lib/index.js".
// Tester: https://regex101.com/?regex=node_modules%5B%5C%2F%5D%28react%7Creact-dom%7Cscheduler%7C%40tanstack%29%5B%5C%2F%5D&testString=node_modules%2Freact%2Findex.js%0Anode_modules%2Freact-is%2Findex.js&flavor=javascript
const REACT_CORE = /node_modules[\\/](react|react-dom|scheduler|@tanstack)[\\/]/
// three.js: matches "node_modules/three/build/three.module.js"; rejects "node_modules/react/index.js".
// Tester: https://regex101.com/?regex=node_modules%5B%5C%2F%5Dthree&testString=node_modules%2Fthree%2Fbuild%2Fthree.module.js%0Anode_modules%2Freact%2Findex.js&flavor=javascript
const THREE = /node_modules[\\/]three/
// Charts: matches "node_modules/recharts/es6/index.js", "node_modules/d3-shape/src/index.js";
// rejects "node_modules/three/build/three.module.js".
// Tester: https://regex101.com/?regex=node_modules%5B%5C%2F%5D%28recharts%7Cd3-%29&testString=node_modules%2Frecharts%2Fes6%2Findex.js%0Anode_modules%2Fthree%2Fbuild%2Fthree.module.js&flavor=javascript
const CHARTS = /node_modules[\\/](recharts|d3-)/
// Animation: matches "node_modules/framer-motion/dist/es/index.mjs"; rejects "node_modules/motion-dom/index.js".
// Tester: https://regex101.com/?regex=node_modules%5B%5C%2F%5Dframer-motion&testString=node_modules%2Fframer-motion%2Fdist%2Fes%2Findex.mjs%0Anode_modules%2Fmotion-dom%2Findex.js&flavor=javascript
const MOTION = /node_modules[\\/]framer-motion/
// Icons: matches "node_modules/@phosphor-icons/react/dist/index.mjs", "node_modules/lucide-react/x.js";
// rejects "node_modules/react/index.js".
// Tester: https://regex101.com/?regex=node_modules%5B%5C%2F%5D%28%40phosphor-icons%7Clucide-react%29&testString=node_modules%2F%40phosphor-icons%2Freact%2Fdist%2Findex.mjs%0Anode_modules%2Freact%2Findex.js&flavor=javascript
const ICONS = /node_modules[\\/](@phosphor-icons|lucide-react)/

export default defineConfig({
  base: process.env.VITE_BASE_PATH || '/',
  plugins: [react(), tailwindcss()],
  server: {
    host: true,
    port: DEV_PORT,
    strictPort: true,
    allowedHosts: true,
    proxy: apiProxy(['/api', '/health', '/scalar', '/openapi']),
  },
  preview: {
    host: true,
    port: PREVIEW_PORT,
    allowedHosts: true,
    proxy: apiProxy(['/api', '/health']),
  },
  build: {
    target: 'es2022',
    sourcemap: false,
    chunkSizeWarningLimit: CHUNK_SIZE_WARNING_KB,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            // React must win over the feature groups: they pull their dependencies in
            // recursively, and React landing in vendor-charts made every page load recharts.
            { name: 'vendor-react', test: REACT_CORE, priority: PRIORITY_CORE },
            { name: 'vendor-three', test: THREE, priority: PRIORITY_FEATURE },
            { name: 'vendor-charts', test: CHARTS, priority: PRIORITY_FEATURE },
            { name: 'vendor-motion', test: MOTION, priority: PRIORITY_FEATURE },
            { name: 'vendor-icons', test: ICONS, priority: PRIORITY_FEATURE },
          ],
        },
      },
    },
  },
})
