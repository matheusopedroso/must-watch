import { fileURLToPath, URL } from 'node:url'

import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueDevTools from 'vite-plugin-vue-devtools'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig(({ command }) => {
  const plugins = [
    vue(),
    VitePWA({
      registerType: 'autoUpdate',
      // A inscrição é controlada pelo src/main.js para podermos
      // checar atualizações também quando o PWA volta ao primeiro plano.
      injectRegister: false,
      workbox: {
        cleanupOutdatedCaches: true,
        skipWaiting: true,
        clientsClaim: true,
        // Nunca deixe o Service Worker tratar URLs reservadas do Firebase,
        // especialmente /__/auth/handler usado pelo login Google por redirect.
        navigateFallbackDenylist: [/^\/__\//],
      },
      manifest: {
        // id, start_url e scope explícitos: o Chrome usa isso para reconhecer o app
        id: '/',
        start_url: '/',
        scope: '/',
        name: 'Must Watch',
        short_name: 'Must Watch',
        description: 'Filmes e séries para você não deixar de ver.',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#14100A',
        theme_color: '#14100A',
        lang: 'pt-BR',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          // O ícone "maskable" apontava para um arquivo que não existe na pasta public
          // (icon-maskable.png). Um ícone quebrado no manifesto pode impedir o
          // Chrome de oferecer a instalação.
        ],
      },
    }),
  ]

  // DevTools é útil no desenvolvimento, mas não precisa participar do build de produção.
  if (command === 'serve') plugins.push(vueDevTools())

  return {
    plugins,
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    build: {
      // Mantém o aviso útil: não aumentamos o limite só para escondê-lo.
      chunkSizeWarningLimit: 500,
      rolldownOptions: {
        output: {
          // O projeto já usa imports dinâmicos para rotas e Firebase.
          // Aqui damos ao Rolldown uma estratégia adicional para evitar que
          // dependências compartilhadas voltem a formar um único vendor gigante.
          codeSplitting: {
            minSize: 20_000,
            groups: [
              {
                name: 'firebase',
                test: /node_modules[\\/](@firebase|firebase)[\\/]/,
                minSize: 20_000,
                priority: 30,
              },
              {
                name: 'vue-core',
                test: /node_modules[\\/](vue|vue-router|pinia)[\\/]/,
                minSize: 20_000,
                maxSize: 260_000,
                priority: 20,
              },
              {
                name: 'vueuse',
                test: /node_modules[\\/]@vueuse[\\/]/,
                minSize: 10_000,
                maxSize: 180_000,
                priority: 15,
              },
              {
                name: 'vendor',
                test: /node_modules[\\/]/,
                minSize: 20_000,
                maxSize: 260_000,
                priority: 5,
              },
            ],
          },
        },
      },
    },
  }
})
