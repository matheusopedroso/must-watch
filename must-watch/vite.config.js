import { fileURLToPath, URL } from 'node:url'
import { readFileSync } from 'node:fs'

import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueDevTools from 'vite-plugin-vue-devtools'
import { VitePWA } from 'vite-plugin-pwa'
import { htmlDaVitrine } from './src/utils/paginaServidor.js'

// versão e data do build aparecem na tela Sobre: ao receber um relato de problema,
// dá para saber exatamente qual build a pessoa está rodando
const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'))
const build = new Date().toISOString().slice(0, 10)
/*
 * O nome da versão no Sentry. Precisa ser IGUAL nos dois lados (no app, em services/sentry.js,
 * e no envio dos source maps aqui embaixo) — é por ele que o Sentry casa a pilha minificada
 * com o código original. Nomes diferentes = pilha ilegível, que é o mesmo que não ter Sentry.
 */
const release = `must-watch@${version}+${build}`

/*
 * A vitrine no HTML da "/" (SEO). No Hosting a "/" é o arquivo index.html — estático, sem passar
 * pela função —, então o conteúdo da apresentação (utils/paginaServidor.js → htmlDaVitrine) entra
 * nele aqui, no build. As outras rotas usam uma cópia sem a vitrine, app.html (firebase.json →
 * "**", functions/previaLink.js e o navigateFallback do service worker), para nenhuma página
 * levar o texto da apresentação no HTML dela. O app, ao montar, troca tudo pela tela de verdade.
 */
/*
 * Preload da fonte: o arquivo latino da Archivo (com hash no nome) começa a baixar junto com o
 * HTML, em vez de esperar o CSS chegar e ser lido. Sem isto o texto pisca na fonte do sistema.
 * O @font-face dele e as variáveis --ui/--display vão junto, no HTML: o CSS do app não trava mais
 * a primeira pintura (estiloSemBloquear) e o conteúdo do HTML já sai na fonte certa — sem trocar
 * de fonte quando o CSS chega (o que mexia no layout e contava de novo como "maior conteúdo").
 * O mesmo bloco do @fontsource-variable/archivo/wght.css e de assets/base/_variaveis.scss.
 */
const FAIXA_LATINA = 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD'
const FONTES = "'Archivo Variable', 'Archivo', system-ui, -apple-system, sans-serif"
function precarregarFonte() {
  return {
    name: 'mw-precarregar-fonte',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html, { bundle }) {
        const fonte = Object.keys(bundle || {}).find((nome) => /archivo-latin-wght-normal.*\.woff2$/.test(nome))
        if (!fonte) return html
        const faces = `@font-face{font-family:'Archivo Variable';font-style:normal;font-display:swap;font-weight:100 900;src:url(/${fonte}) format('woff2-variations');unicode-range:${FAIXA_LATINA}}`
        const variaveis = `:root{--ui:${FONTES};--display:${FONTES}}`
        return html.replace('</head>', `    <link rel="preload" href="/${fonte}" as="font" type="font/woff2" crossorigin>\n    <style>${faces}${variaveis}</style>\n  </head>`)
      },
    },
  }
}

/*
 * O CSS do app sem travar a primeira pintura: a vitrine, o conteúdo do servidor e a abertura têm
 * o CSS deles no próprio HTML (index.html), então o arquivo do app baixa com prioridade alta
 * (preload) e entra quando chega. O main.js só monta o app depois dele (estilosDoApp), para a
 * tela do app nunca aparecer sem estilo. Antes: ~160 ms de tela parada esperando ~18 KB de CSS.
 */
export function estiloSemBloquear(html) {
  return html.replace(/<link rel="stylesheet" crossorigin href="(\/assets\/[^"]+\.css)">/g, (_, href) =>
    `<link rel="preload" as="style" crossorigin href="${href}" onload="this.onload=null;this.rel='stylesheet'" data-estilo-app>`
    + `<noscript><link rel="stylesheet" crossorigin href="${href}"></noscript>`)
}

function vitrineNoHtml() {
  return {
    name: 'mw-vitrine-no-html',
    apply: 'build',
    enforce: 'post',
    generateBundle(_, bundle) {
      const pagina = bundle['index.html']
      if (!pagina || pagina.type !== 'asset') return
      /*
       * O conteúdo do HTML (a vitrine na "/"; o do servidor nas páginas abertas, previaLink) é a
       * primeira pintura do visitante, sem a cortina do logo por cima. Quem está no beta (o "tem
       * acesso" salvo no navegador, stores/conta.js) não deve ver isso piscar antes do app: um
       * script mínimo marca o <html> e o CSS do index.html devolve a cortina. Vai nos dois arquivos.
       */
      const marcarBeta = '<script>try{if(localStorage.getItem("mustwatch:acesso")==="1")document.documentElement.classList.add("com-acesso")}catch(e){}</script>'
      const html = estiloSemBloquear(String(pagina.source)).replace('</head>', `    ${marcarBeta}\n  </head>`)
      this.emitFile({ type: 'asset', fileName: 'app.html', source: html })
      pagina.source = html.replace('<div id="app">', `<div id="app" class="na-vitrine">${htmlDaVitrine()}`)
    },
  }
}

export default defineConfig(async ({ command }) => {
  /*
   * Source maps só quando há credencial (SENTRY_AUTH_TOKEN no ambiente do deploy). Sem ela o
   * build é exatamente o de antes: nenhum .map gerado, nenhuma dependência carregada.
   * Os mapas são enviados ao Sentry e APAGADOS do dist — ficam lá, não no servidor público.
   */
  const enviarMapas = Boolean(process.env.SENTRY_AUTH_TOKEN && process.env.SENTRY_ORG && process.env.SENTRY_PROJECT)
  const plugins = [
    vue(),
    precarregarFonte(),
    vitrineNoHtml(),
    VitePWA({
      // 'prompt': a versão nova espera e o app avisa (src/composables/useVersaoNova.js), em vez de
      // entrar no meio do uso e misturar arquivos da versão velha com os da nova
      registerType: 'prompt',
      // A inscrição é controlada pelo src/main.js para podermos
      // checar atualizações também quando o PWA volta ao primeiro plano.
      injectRegister: false,
      workbox: {
        cleanupOutdatedCaches: true,
        // sem skipWaiting: quem decide a hora de trocar é o app (updateSW(true) no "Atualizar")
        clientsClaim: true,
        // Nunca deixe o Service Worker tratar URLs reservadas do Firebase,
        // especialmente /__/auth/handler usado pelo login Google por redirect.
        // Nem os arquivos que o servidor responde (abertos direto na barra de endereço, são uma
        // "navegação" e o SW devolvia a Início no lugar): sitemap, robots, imagens e erros
        // as rotas do app abrem pela cópia sem a vitrine (ver vitrineNoHtml)
        navigateFallback: 'app.html',
        globPatterns: ['**/*.{js,css,html}', 'assets/archivo-latin*.woff2'],
        /*
         * Pré-cache ENXUTO: só o que a primeira abertura usa (as páginas HTML, os arquivos que elas
         * chamam — o JS de entrada, os módulos pré-carregados e o CSS — e a fonte). O resto das telas
         * entra no cache quando a pessoa abre cada uma (runtimeCaching "app-arquivos", abaixo).
         * Antes ia o app inteiro (~530 arquivos, 3,2 MB): todo visitante novo baixava tudo em segundo
         * plano, e todo usuário baixava de novo o que mudou a CADA deploy — era o grosso da
         * transferência do Hosting (a única parte paga da conta). Aba velha que pedir um arquivo de
         * um deploy anterior recarrega sozinha (main.js → vite:preloadError, utils/recarregarAposDeploy.js).
         */
        manifestTransforms: [async (entradas) => {
          const { readFileSync, existsSync } = await import('node:fs')
          const pasta = fileURLToPath(new URL('./dist/', import.meta.url))
          const usados = new Set()
          for (const html of ['app.html', 'index.html']) {
            const caminho = `${pasta}${html}`
            if (!existsSync(caminho)) continue
            for (const [, url] of readFileSync(caminho, 'utf8').matchAll(/["'(]\/?(assets\/[^"')?#]+)/g)) usados.add(url)
          }
          const manifest = entradas.filter((e) => e.url.endsWith('.html') || e.url.endsWith('.woff2') || usados.has(e.url))
          return { manifest, warnings: [] }
        }],
        /*
         * Fora do pré-cache: o que só o admin abre. Sem isto, TODO visitante baixava ~1,6 MB a
         * mais na instalação do service worker — quase tudo o codificador de áudio AAC (~1 MB,
         * WebAssembly) e o de vídeo (mediabunny) da Divulgação. Continuam funcionando: baixam da
         * rede quando o admin abre a tela, como qualquer import() sob demanda.
         * Também fica fora o que só admin e editor usam fora do painel: as amostras de voz (o
         * codificador de MP3 lamejs, ~160 KB), a importação de dublagem e a Base de dados.
         * (O cartão de divulgação fica: o Jogo da Voz, público, usa para compartilhar.)
         */
        globIgnores: [
          '**/node_modules/**',
          ...['aac-encoder', 'mediabunny', 'uqr', 'videoDivulgacao', 'GeradorVideo', 'GeradorCarrossel', 'GeradorCartoes',
            'ContatosDivulgacao', 'DivulgacaoView', 'contatosIniciais', 'AdminLayout', 'AdminPainelView', 'AuditoriaView',
            'CompletarDubladoresView', 'ConvitesAdmin', 'DesempenhoView', 'EditoresView', 'FilaDublagemView', 'FilaPopulares',
            'FilaTestadores', 'ImportacaoLoteView', 'ItemFila', 'RegistroView', 'RelatosView', 'RemocoesView', 'SistemaView',
            'SugestoesView', 'TestadoresView', 'BaseDadosView',
            'lamejs', 'audioAmostra', 'ModalAmostrasVoz', 'ModalImportarDublagem', 'importarDublagem'].map((nome) => `assets/${nome}-*`),
        ],
        navigateFallbackDenylist: [/^\/__\//, /^\/sitemap[^/]*\.xml$/, /^\/robots\.txt$/, /^\/(img|erros)(\/|$)/],
        /*
         * Cache no aparelho: o que já foi visto abre sem baixar de novo e funciona offline.
         *  - imagens do TMDB: CacheFirst, só respostas 200. As "opacas" (status 0, de <img>
         *    comuns) o Chrome conta como ~7 MB cada na cota: centenas delas estouravam a cota
         *    e o Cache.put falhava ("network error"). Essas seguem no cache HTTP do navegador.
         *  - consultas ao TMDB: NetworkFirst (dado novo online; sem rede em 4 s, usa o guardado);
         * A fonte (Archivo, latino e latino estendido) vai no pré-cache junto com o app: abre
         * offline já com a letra certa. A vietnamita fica de fora (o unicode-range nunca a pede).
         */
        runtimeCaching: [
          /*
           * O resto do app (as telas que não estão no pré-cache): guardado na primeira vez que a pessoa
           * abre cada uma. Os nomes levam o hash do conteúdo, então o guardado nunca fica velho
           * (CacheFirst); 60 dias sem uso, sai.
           */
          {
            urlPattern: ({ url, sameOrigin }) => sameOrigin && /^\/assets\/.+\.(?:js|css)$/.test(url.pathname),
            handler: 'CacheFirst',
            options: {
              cacheName: 'app-arquivos',
              expiration: { maxEntries: 400, maxAgeSeconds: 60 * 24 * 60 * 60, purgeOnQuotaError: true },
              cacheableResponse: { statuses: [200] },
            },
          },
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
        ],
      },
      manifest: {
        // id, start_url e scope explícitos: o Chrome usa isso para reconhecer o app
        id: '/',
        start_url: '/',
        scope: '/',
        name: 'Must Watch',
        short_name: 'Must Watch',
        // aparece na janela de instalar do Android (junto com as capturas abaixo)
        description: 'Filmes e séries com a dublagem brasileira no centro: onde assistir, quem dubla quem e as suas listas.',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#100F0E',
        theme_color: '#100F0E',
        lang: 'pt-BR',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icon-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        /*
         * Capturas da janela de instalar do Android ("instalação completa", com imagens, no lugar da
         * caixinha simples). Todas do mesmo tamanho, em pé (narrow). Ficam em public/screenshots e
         * não entram no cache do service worker (o globPatterns padrão só leva js, css e html).
         */
        screenshots: [
          ['inicio', 'Sugestões do dia e títulos com a voz dos dubladores que você gosta'],
          ['titulo', 'Quem dubla quem em cada filme e série, e onde assistir'],
          ['dublador', 'A carreira de cada dublador, com todos os trabalhos'],
          ['quero-ver', 'Suas listas, com filtro só do que tem dublagem'],
          ['jogo-da-voz', 'Jogo da voz: adivinhe quem dubla quem'],
        ].map(([nome, label]) => ({ src: `screenshots/${nome}.webp`, sizes: '738x1446', type: 'image/webp', form_factor: 'narrow', label })),
        // "Compartilhar → Must Watch": o app instalado entra na lista de compartilhar do celular
        // (Android/Chrome). GET: não precisa de service worker para receber (views/CompartilhadoView.vue)
        share_target: {
          action: '/compartilhado',
          method: 'GET',
          params: { title: 'titulo', text: 'texto', url: 'link' },
        },
        /*
         * Atalhos do ícone (segurar o ícone do app no Android; menu do ícone no PC). Os endereços
         * são os mesmos do app: "/?abrir=hoje" abre o "O que eu quero ver hoje?" na Início
         * (QueroVerHoje.vue), mesmo com a seção escondida.
         */
        shortcuts: [
          { name: 'Buscar', short_name: 'Buscar', url: '/busca', icons: [{ src: 'atalho-buscar.png', sizes: '192x192', type: 'image/png' }] },
          { name: 'Quero ver', short_name: 'Quero ver', url: '/listas/quero-ver', icons: [{ src: 'atalho-quero-ver.png', sizes: '192x192', type: 'image/png' }] },
          { name: 'O que eu quero ver hoje?', short_name: 'Decidir por mim', url: '/?abrir=hoje', icons: [{ src: 'atalho-hoje.png', sizes: '192x192', type: 'image/png' }] },
        ],
      },
    }),
  ]

  // DevTools é útil no desenvolvimento, mas não precisa participar do build de produção.
  // o botão do Vue DevTools fica fora do teste visual (scripts/telas.mjs liga MW_TELAS)
  if (command === 'serve' && !process.env.MW_TELAS) plugins.push(vueDevTools())

  if (enviarMapas) {
    const { sentryVitePlugin } = await import('@sentry/vite-plugin')
    plugins.push(sentryVitePlugin({
      org: process.env.SENTRY_ORG,
      project: process.env.SENTRY_PROJECT,
      authToken: process.env.SENTRY_AUTH_TOKEN,
      release: { name: release },
      sourcemaps: {
        // o .map não vai para o ar junto com o site: ele é enviado ao Sentry e apagado daqui
        filesToDeleteAfterUpload: ['dist/**/*.map'],
      },
      telemetry: false,
    }))
  }

  return {
    plugins,
    define: {
      __APP_VERSAO__: JSON.stringify(version),
      __APP_BUILD__: JSON.stringify(build),
      __APP_RELEASE__: JSON.stringify(release),
      /*
       * Bandeiras do próprio SDK do Sentry, lidas na hora do build: apagam do pacote o código
       * de depuração e, quando não há rastro de desempenho ligado, o de tracing inteiro.
       */
      __SENTRY_DEBUG__: false,
      __SENTRY_TRACING__: false,
    },
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    build: {
      // 'hidden': gera o mapa para o Sentry, mas sem o comentário no fim do .js — ninguém
      // descobre o código original pelo navegador
      sourcemap: enviarMapas ? 'hidden' : false,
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
              /*
               * O Firebase em pedaços por produto: num grupo só, quem precisava do login baixava
               * junto o Firestore, o Storage e o Messaging (~95 KB). Cada um sobe sob demanda
               * (import() em services/firebase/*), e o núcleo (app, util…) fica no 'firebase'.
               */
              ...['auth', 'firestore', 'app-check', 'storage', 'messaging|installations'].map((produto) => ({
                name: `firebase-${produto.split('|')[0]}`,
                test: new RegExp(`node_modules[\\\\/](@firebase[\\\\/](${produto})|firebase[\\\\/](${produto}))[\\\\/]`),
                minSize: 0,
                priority: 31,
              })),
              {
                // o núcleo (app, util, component, logger e o idb do Auth): sem mínimo de tamanho,
                // senão ele se espalha pelos outros pedaços e um 'vendor' da abertura passa a puxar o Auth
                name: 'firebase',
                // prioridade ACIMA dos produtos: o Rolldown leva para o grupo de maior prioridade as
                // dependências dos módulos dele; com o núcleo abaixo, ele ia parar no pedaço do Auth,
                // e só ler o Firestore (visitante) baixava o Auth inteiro junto
                test: /node_modules[\\/](@firebase[\\/](app|util|component|logger)|firebase[\\/]app|idb)[\\/]/,
                minSize: 0,
                priority: 35,
              },
              {
                name: 'vue-core',
                test: /node_modules[\\/](vue|vue-router|pinia)[\\/]/,
                minSize: 20_000,
                maxSize: 260_000,
                priority: 20,
              },
              {
                // num grupo só dele: sem isto o SDK se espalha pelos "vendor" e acaba sendo
                // baixado junto com a primeira tela, que é justamente o que queremos evitar
                name: 'sentry',
                test: /node_modules[\\/]@sentry[\\/]/,
                minSize: 10_000,
                priority: 25,
              },
              /*
               * Bibliotecas só da Divulgação, cada uma no seu pedaço: o codificador dos vídeos
               * (mediabunny), o de áudio AAC em WebAssembly (só baixado onde o navegador não tem AAC)
               * e o gerador de QR dos convites (uqr). Soltas no 'vendor', iam parar no pedaço que a
               * abertura do app baixa.
               */
              {
                // o ajudante de import() do Vite num pedaço próprio: sem isto ele caía dentro do pedaço de
                // uma biblioteca carregada sob demanda (o aac-encoder) e a abertura baixava o pedaço inteiro
                name: 'preload-helper',
                test: /preload-helper/,
                minSize: 0,
                priority: 40,
              },
              // e a busca tolerante a erro (minisearch): só baixa na primeira busca (utils/buscaNomes.js);
              // e o codificador de mp3 das amostras de voz (lamejs): só ao enviar uma (services/audioAmostra.js);
              // e o arrasto da Tier List (sortablejs, sem dependências): só na tela /rankear
              // e os gráficos da Análise do admin (chart.js e a cor dele, @kurkle; o vue-chartjs fica fora: ele puxaria o Vue junto)
              ...[['graficos', '(chart\\.js|@kurkle)'], ['mediabunny', 'mediabunny'], ['aac-encoder', '@mediabunny[\\\\/]aac-encoder'], ['uqr', 'uqr'], ['minisearch', 'minisearch'], ['lamejs', '@breezystack[\\\\/]lamejs'], ['arrastar', 'sortablejs']].map(([nome, pacote]) => ({
                name: nome,
                test: new RegExp(`node_modules[\\\\/]${pacote}[\\\\/]`),
                minSize: 0,
                priority: 25,
              })),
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
