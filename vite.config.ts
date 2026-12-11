import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

// One self contained index.html: models are inlined, so the page opens straight from disk.
export default defineConfig({
  base: './',
  assetsInclude: ['**/*.glb'],
  plugins: [viteSingleFile()],
  build: { chunkSizeWarningLimit: 20000, assetsInlineLimit: 100_000_000 },
})
