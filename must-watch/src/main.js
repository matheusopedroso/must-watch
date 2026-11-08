// a fonte do app servida daqui mesmo (antes: Google Fonts, uma conexão a mais e um CSS que
// travava a primeira pintura). Variável: um arquivo só (~35 KB) com todos os pesos, 100 a 900
import '@fontsource-variable/archivo/wght.css'
import './assets/main.scss'
import { CARREGAR_INICIO } from '@/views/carregarInicio'
// antes de tudo (e do roteador): o voltar do celular fecha o modal aberto (utils/voltarDoNavegador.js)
import './utils/voltarDoNavegador'

import { createApp } from 'vue'
import indicador from './diretivas/indicador'
import surgir from './diretivas/surgir'
import preCarregar, { aquecerTopoDiretiva } from './diretivas/preCarregar'
import { instalarDicas } from './diretivas/dicas'
import { createPinia } from 'pinia'
import { registerSW } from 'virtual:pwa-register'
import { atualizarSeEscondido, prepararVersaoNova } from '@/composables/useVersaoNova'

import App from './App.vue'
import router from './router'
import { ehArquivoDeDeployAntigo, recarregarUmaVez } from './utils/recarregarAposDeploy'
import { estilosDoApp } from './utils/estilosDoApp'
import { ligarTransicaoDePagina } from './utils/transicaoPagina'
import { preCarregarTelas } from './router/preCarregarTelas'
import { useHistoricoStore } from './stores/historico'
import { useListasStore } from './stores/listas'
import { useConfigStore } from './stores/config'
import { carregarPlanos as lerPlanosDoBanco, lerPlanosDoAparelho } from '@/repositorios/indices'
import { aplicarMatriz } from './utils/planos'
import { aplicarRegiao } from './utils/regiao'
import { definirMatrizDePlanos } from './composables/usePlano'
import { useContaStore } from './stores/conta'
// Importado cedo: o aviso de "pode instalar" do navegador pode chegar antes da tela montar
import './stores/instalacao'
import { inicializarAutenticacao, noEmulador } from '@/services/firebase/base'
import { identificarUsuario, iniciarSentry, rastrearErro } from './services/sentry'
import { limparCachesGrandes } from './utils/armazenamento'
import { guardarOrigem } from './utils/listaEspera'
import { depoisDaAbertura } from './utils/quandoParado'
import { carregarMenu } from './utils/carregarMenu'
import { enviarDesempenho, iniciarDesempenho } from './services/desempenho'

// antes de tudo: sem espaço no localStorage, até o login do Firebase deixa de ser salvo
limparCachesGrandes()
// de onde veio quem abriu (o ?ref= do link de um post): vai com o pedido da lista de espera
guardarOrigem(window.location.search)

// iPhone: sem um ouvinte de toque, o :active (efeito de pressionar) não dispara
document.addEventListener('touchstart', () => {}, { passive: true })

// O PWA precisa verificar explicitamente por novas versões.
// Sem isso, um Service Worker antigo pode continuar entregando o build
// anterior no celular mesmo depois de um novo deploy.
// Versão nova não entra mais sozinha no meio do uso (misturava arquivos e quebrava telas):
// avisa ("Tem versão nova", components/app/AvisoVersaoNova.vue) e entra quando a pessoa toca
// ou quando o app vai para segundo plano (composables/useVersaoNova.js).
const atualizarSW = registerSW({
  immediate: true,
  onNeedRefresh() {
    prepararVersaoNova(() => atualizarSW(true))
    atualizarSeEscondido()
  },
  onRegisteredSW(swUrl, registration) {
    if (!registration) return

    const verificarAtualizacao = async () => {
      if (registration.installing || !navigator.onLine) return

      try {
        const resposta = await fetch(swUrl, {
          cache: 'no-store',
          headers: {
            'cache-control': 'no-cache',
          },
        })

        if (resposta.status === 200) {
          await registration.update()
        }
      } catch {
        // Sem rede, o app continua usando o cache offline normalmente.
      }
    }

    // Faz uma checagem rápida após abrir o app.
    window.setTimeout(verificarAtualizacao, 1000)

    // Ao voltar para o app no celular, verifica imediatamente se existe um deploy novo.
    const aoVoltar = () => {
      if (document.visibilityState === 'visible') verificarAtualizacao()
      else atualizarSeEscondido() // foi para segundo plano com versão esperando: entra agora
    }

    window.addEventListener('focus', verificarAtualizacao)
    document.addEventListener('visibilitychange', aoVoltar)

    // Mantém uma checagem periódica para sessões longas.
    window.setInterval(verificarAtualizacao, 15 * 60 * 1000)
  },
})

/*
 * A matriz de planos que já está no aparelho entra ANTES de montar: assim o primeiro quadro
 * já sai com o gate certo, em vez de desenhar no padrão e corrigir depois. A versão do
 * servidor chega em seguida, em iniciarFirebase (1 leitura por dia).
 */
aplicarMatriz(lerPlanosDoAparelho())
/* região e idioma do aparelho antes da 1ª consulta ao TMDB (o store reaplica ao sincronizar) */
try {
  aplicarRegiao(JSON.parse(localStorage.getItem('mustwatch:regiao') || 'null'))
} catch { /* sem cópia: vale o padrão */ }

// a recarga depois de um deploy (o script no fim do <head> do index.html) volta com ?v=: tira da barra
if (new URLSearchParams(window.location.search).has('v')) {
  const url = new URL(window.location.href)
  url.searchParams.delete('v')
  history.replaceState(history.state, '', url.pathname + url.search + url.hash)
}

const app = createApp(App)
const pinia = createPinia()

app.use(pinia)
app.use(router)
// a troca de página nas telas de título esmaece em vez de cortar seco (View Transitions; sem suporte, nada muda)
ligarTransicaoDePagina(router)

// deploy novo com a aba antiga aberta: o arquivo pedido já não existe → recarrega uma vez (utils/recarregarAposDeploy.js)
window.addEventListener('vite:preloadError', (evento) => { if (recarregarUmaVez()) evento.preventDefault() })
router.onError((erro, para) => { if (ehArquivoDeDeployAntigo(erro)) recarregarUmaVez(para?.fullPath) })
app.directive('indicador', indicador) // fundo deslizante da aba ativa (v-indicador)
app.directive('surgir', surgir) // imagem aparece com fade ao carregar (v-surgir)
app.directive('pre-carregar', preCarregar) // detalhes do título buscados no toque/hover (v-pre-carregar)
app.directive('aquecer-topo', aquecerTopoDiretiva) // a cena do topo baixada com o mouse em cima (v-aquecer-topo)
// as dicas do app no lugar do title nativo do navegador (todo elemento com title, sem mexer em nada)
instalarDicas()

// O localStorage já está disponível de imediato. A sincronização remota fica
// para depois da primeira tela (iniciarFirebase, no fim), evitando que Auth/Firestore
// concorram com os recursos críticos da tela inicial.
const historico = useHistoricoStore(pinia)
const listas = useListasStore(pinia)
const config = useConfigStore(pinia)
const conta = useContaStore(pinia)
// desempenho real (Admin → Desempenho): os observadores sobem antes da tela, para pegar a abertura
iniciarDesempenho(router)
/*
 * Na "/" do visitante a vitrine já vem desenhada no HTML (vite.config.js → vitrineNoHtml), e nas
 * páginas abertas o conteúdo do servidor (functions/previaLink.js, classe com-ssr): o app
 * monta só depois que ela foi pintada (dois quadros). Assim o título do HTML é a primeira coisa
 * na tela — e o "maior conteúdo" (LCP) — mesmo num aparelho rápido, em que o app montaria antes
 * da primeira pintura; a troca pela vitrine do app é imperceptível (mesmo desenho). Fora dali, na hora.
 */
const raiz = document.getElementById('app')?.classList
const vitrineNoHtml = (raiz?.contains('na-vitrine') || raiz?.contains('com-ssr'))
  && !document.documentElement.classList.contains('com-acesso')
// quem está no beta vê o menu: o código dele (App.vue → TabBar, à parte) começa a baixar já
if (document.documentElement.classList.contains('com-acesso')) carregarMenu()
// o CSS do app não trava mais a pintura (vite.config.js → estiloSemBloquear): monta depois dele
/*
 * Antes de montar, #app perde as marcas do HTML do servidor: o index.html esconde os filhos de
 * #app.com-ssr para quem está no beta (a cortina fica por cima) — e o app, montado dentro dele,
 * herdava a regra: a página aberta direto pelo link (título, pessoa, coleção) ficava em branco.
 */
const montar = () => {
  raiz?.remove('com-ssr', 'na-vitrine')
  app.mount('#app')
}
estilosDoApp().then(() => {
  if (vitrineNoHtml) requestAnimationFrame(() => requestAnimationFrame(montar))
  else montar()
})

// quem está no beta e abriu na "/": o código da Início sai já, junto com a montagem (ele não vem
// mais no arquivo de entrada — o visitante, que vê a vitrine, não precisa dele)
if (conta.acesso && location.pathname === '/') CARREGAR_INICIO()

// depois da primeira tela, com o navegador parado: o código da página do título e do episódio
router.isReady().then(() => preCarregarTelas(router))

// coleta de erros: sobe sozinha quando o navegador estiver ocioso (ver services/sentry.js)
iniciarSentry(app, router)

/*
 * Ao abrir: só restaura a sessão que já existe (Google ou visitante de uma visita
 * anterior). Sem sessão, nada é lido do Firestore — quem só veio olhar fica no
 * localStorage, sem virar conta. O visitante anônimo nasce na primeira ação que
 * precisa guardar algo (ver services/firebase/base.js).
 */
/*
 * Matriz de planos (indices/planos): o que cada plano libera, definido pelo admin. 1 leitura
 * por aparelho por DIA (cópia no localStorage). Vem antes do resto porque é ela que decide o
 * que a pessoa pode ver; sem documento ou sem rede, vale o padrão do código. Nunca segura a
 * primeira tela: se demorar ou falhar, o app abre no padrão e a matriz entra quando chegar.
 */
const carregarPlanos = async () => {
  try {
    definirMatrizDePlanos(await lerPlanosDoBanco())
  } catch (erro) {
    console.error('[Must Watch] Falha ao ler a matriz de planos (vale o padrão):', erro)
    definirMatrizDePlanos(null) // fica o padrão, e os selos podem aparecer
  }
}

/* no emulador (npm run dev:emulador): um selo no canto, para nunca confundir com os dados reais */
if (noEmulador) {
  const selo = Object.assign(document.createElement('div'), { textContent: 'EMULADOR' })
  selo.setAttribute('aria-hidden', 'true')
  selo.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:9999;padding:4px 8px;border-radius:8px;background:#d43c34;color:#fff;font:800 10px/1 sans-serif;letter-spacing:.1em;pointer-events:none'
  document.body.appendChild(selo)
  console.info('[Must Watch] Emulador do Firebase: login, Firestore, Storage e funções na sua máquina (EMULADOR.md)')
}


const iniciarFirebase = async () => {
  try {
    await inicializarAutenticacao()
    void carregarPlanos()
    await conta.atualizar()
    // agrupa os erros por conta no Sentry. Só o uid: nada de e-mail ou nome.
    identificarUsuario(conta.usuario?.uid || null)
    // as medições de desempenho do aparelho (~1 envio por dia); o admin não entra na conta
    if (conta.acesso && !conta.usuario?.admin) void enviarDesempenho()
    await Promise.all([
      historico.inicializarFirebase(),
      listas.inicializarFirebase(),
      config.inicializarFirebase(),
    ])
  } catch (erro) {
    console.error('[Must Watch] Falha ao inicializar autenticação:', erro)
    // erro tratado não vira evento sozinho: sem isto, o app abre sem sincronizar e ninguém fica sabendo
    rastrearErro(erro, { onde: 'inicializacao' })
  }
}

/*
 * Depois da primeira tela (utils/quandoParado.js). O SDK do Firebase baixava e compilava junto
 * com a Início e atrasava os primeiros cartões no celular. O que a tela pede antes disso
 * (salvar, ler um índice) sobe o Firebase sozinho — tudo nele é sob demanda. Voltando do login
 * do Google (redirect), não espera: a sessão nova precisa entrar na hora.
 */
const voltandoDoGoogle = () => {
  try { return Object.keys(sessionStorage).some((k) => k.startsWith('firebase:pendingRedirect')) } catch { return false }
}
if (voltandoDoGoogle()) void iniciarFirebase()
else depoisDaAbertura(router, iniciarFirebase)
