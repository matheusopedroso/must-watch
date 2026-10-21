/*
 * Empacota as regras de gravação da dublagem (src/utils/paraServidor.js) para as Cloud Functions:
 * functions/gerado/dublagem.cjs. Um arquivo só, sem dependências, sem os atalhos "@/" do app.
 *   npm run build:funcoes   (o deploy:functions já roda antes de subir)
 */
import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'

export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  build: {
    lib: { entry: fileURLToPath(new URL('./src/utils/paraServidor.js', import.meta.url)), formats: ['cjs'], fileName: () => 'dublagem.cjs' },
    outDir: 'functions/gerado',
    emptyOutDir: false,
    minify: false,
    copyPublicDir: false,
    sourcemap: false,
  },
})
