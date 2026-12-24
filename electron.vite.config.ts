import { resolve } from 'path'
import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const shared = { '@shared': resolve('src/shared') }
// Code livré compressé, noms raccourcis, sans carte des sources (le renderer l'est déjà par Vite).
const release = { minify: true, sourcemap: false }

export default defineConfig({
  // mapCacheWorker : fil séparé qui lit la ROM (src/main/mapCache.ts) ; sinnohWorker : dessine le décor de la ROM DS ; sinnohSharpWorker : sa version nette
  main: { resolve: { alias: shared }, build: { ...release, rollupOptions: { input: { index: resolve('src/main/index.ts'), mapCacheWorker: resolve('src/main/mapCacheWorker.ts'), sinnohWorker: resolve('src/main/sinnohWorker.ts'), sinnohSharpWorker: resolve('src/main/sinnohSharpWorker.ts') } } } },
  preload: { resolve: { alias: shared }, build: release },
  renderer: {
    resolve: { alias: { ...shared, '@renderer': resolve('src/renderer/src') } },
    plugins: [react(), tailwindcss()]
  }
})
