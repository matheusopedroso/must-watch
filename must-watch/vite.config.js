import { fileURLToPath, URL } from 'node:url'
import { readFileSync } from 'node:fs'

import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueDevTools from 'vite-plugin-vue-devtools'
import { VitePWA } from 'vite-plugin-pwa'

// versão e data do build aparecem na tela Sobre: ao receber um relato de problema,
// dá para saber exatamente qual build a pessoa está rodando
const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'))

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
        /*
         * Cache no aparelho: o que já foi visto abre sem baixar de novo e funciona offline.
         *  - imagens do TMDB: CacheFirst, só respostas 200. As "opacas" (status 0, de <img>
         *    comuns) o Chrome conta como ~7 MB cada na cota: centenas delas estouravam a cota
         *    e o Cache.put falhava ("network error"). Essas seguem no cache HTTP do navegador.
         *  - consultas ao TMDB: NetworkFirst (dado novo online; sem rede em 4 s, usa o guardado);
         *  - fontes do Google: CacheFirst.
         */
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.hostname === 'image.tmdb.org',
            handler: 'CacheFirst',
            options: {
              cacheName: 'tmdb-imagens',
              expiration: { maxEntries: 300, maxAgeSeconds: 30 * 24 * 60 * 60, purgeOnQuotaError: true },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            urlPattern: ({ url, request }) => url.hostname === 'api.themoviedb.org' && request.method === 'GET',
            handler: 'NetworkFirst',
            options: {
              cacheName: 'tmdb-consultas',
              networkTimeoutSeconds: 4,
              expiration: { maxEntries: 400, maxAgeSeconds: 3 * 24 * 60 * 60, purgeOnQuotaError: true },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            urlPattern: ({ url }) => url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com',
            handler: 'CacheFirst',
            options: {
              cacheName: 'fontes',
              expiration: { maxEntries: 30, maxAgeSeconds: 365 * 24 * 60 * 60, purgeOnQuotaError: true },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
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
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icon-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ]

  // DevTools é útil no desenvolvimento, mas não precisa participar do build de produção.
  if (command === 'serve') plugins.push(vueDevTools())

  return {
    plugins,
    define: {
      __APP_VERSAO__: JSON.stringify(version),
      __APP_BUILD__: JSON.stringify(new Date().toISOString().slice(0, 10)),
    },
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
