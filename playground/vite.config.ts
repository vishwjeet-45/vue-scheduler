import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath, URL } from 'node:url'

// The playground imports the package exactly like a consumer does
// (`@vishwjeet/vue-scheduler` + `/style.css`); aliases point them at the source.
export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  base: './',
  plugins: [vue()],
  resolve: {
    alias: [
      {
        find: '@vishwjeet/vue-scheduler/style.css',
        replacement: fileURLToPath(new URL('../src/styles/index.css', import.meta.url)),
      },
      {
        find: '@vishwjeet/vue-scheduler',
        replacement: fileURLToPath(new URL('../src/index.ts', import.meta.url)),
      },
    ],
  },
  server: { port: 5173 },
  build: { outDir: 'dist', emptyOutDir: true },
})
