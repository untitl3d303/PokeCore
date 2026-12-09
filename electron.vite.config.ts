import { resolve } from 'path'
import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const shared = { '@shared': resolve('src/shared') }
// Code livré compressé, noms raccourcis, sans carte des sources (le renderer l'est déjà par Vite).
const release = { minify: true, sourcemap: false }

export default defineConfig({
  main: { resolve: { alias: shared }, build: release },
  preload: { resolve: { alias: shared }, build: release },
  renderer: {
    resolve: { alias: { ...shared, '@renderer': resolve('src/renderer/src') } },
    plugins: [react(), tailwindcss()]
  }
})
