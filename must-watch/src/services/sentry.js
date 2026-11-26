/*
 * Sentry: coleta de erros em produção.
 *
 * Três decisões que valem o comentário:
 *
 * 1. CARREGA TARDE. O SDK tem ~25 KB comprimidos — mais que várias telas do app. Entrar no
 *    caminho crítico para capturar um erro que quase nunca acontece é mau negócio, então ele
 *    sobe quando o navegador está ocioso, depois da primeira tela.
 * 2. NÃO PERDE O QUE ACONTECE ANTES. Enquanto o SDK não subiu, um ouvinte mínimo guarda os
 *    erros numa fila (ver `fila`), e eles são reenviados assim que ele fica pronto. Erro de
 *    abertura é justamente o mais importante — seria o pior de todos para se perder.
 * 3. FILTRA RUÍDO NA ORIGEM. A cota do Sentry é por evento: extensão do navegador, pedido
 *    cancelado ao trocar de tela e queda de rede não são bugs do app e seriam a maioria dos
 *    eventos. São descartados aqui, antes de virarem evento (ver IGNORAR e beforeSend).
 *
 * Sem VITE_SENTRY_DSN no build, nada disso roda — é o caso do ambiente de desenvolvimento.
 */
import { quandoParado } from '@/utils/quandoParado'
import { ehProducao } from '@/utils/dominio'

const DSN = import.meta.env.VITE_SENTRY_DSN || ''
/*
 * Só erros, de propósito. O rastro de desempenho (browserTracingIntegration) custa 17 KB
 * comprimidos a mais no pacote e consome a cota do Sentry muito mais rápido que erro — e
 * desempenho a gente já mede no Lighthouse, de graça. Para ligar um dia: importar
 * `browserTracingIntegration` junto dos outros, pôr `browserTracingIntegration({ router })`
 * nas integrações e um `tracesSampleRate: 0.05` na configuração.
 */

let sentry = null // o módulo, depois de carregado
const fila = [] // erros que aconteceram antes do SDK subir
let usuarioPendente = null

export const sentryLigado = () => Boolean(DSN)

/* produção e canal de teste viram ambientes diferentes: um alerta de teste não acorda ninguém */
function ambiente() {
  const host = location.hostname
  if (host === 'localhost' || host === '127.0.0.1') return 'desenvolvimento'
  if (ehProducao(host)) return 'producao'
  return 'teste' // canais de pré-visualização do Firebase Hosting
}

/*
 * Mensagens que NÃO são bug do app. Cada uma destas, sem filtro, entope a cota sozinha:
 * o usuário trocou de tela e o fetch foi cancelado, o celular entrou no elevador, uma
 * extensão injetou script na página.
 */
const IGNORAR = [
  /ResizeObserver loop/i, // ruído conhecido do Chrome, sem efeito visível
  /Failed to fetch|NetworkError|Load failed|network error/i, // sem rede
  /AbortError|The operation was aborted|signal is aborted/i, // navegação cancelou o pedido
  /Non-Error promise rejection captured with value: undefined/i,
  /ChunkLoadError|Importing a module script failed|Failed to fetch dynamically imported module/i, // deploy novo com a aba velha aberta
  /quota|QuotaExceeded/i, // armazenamento cheio: o app já trata (limparCachesGrandes)
  /play\(\) request was interrupted|The play\(\) request/i, // trailer: play cancelado pelo usuário
  /Unable to preload CSS/i, // deploy novo com a aba velha aberta (o main.js recarrega a página)
  /reCAPTCHA has already been rendered/i, // App Check iniciado duas vezes: o primeiro segue valendo
  /has no method 'updateFrom'/i, // script injetado pelo navegador (sentry/scripts/views.js), não é nosso
  /Gravação cancelada: perto do limite/i, // o admin escolheu "Agora não" (services/portaoDeGravacao.js)
]

/*
 * Quem abre o app é um robô? (navegador automatizado, ou o user-agent de robô de busca/indexador)
 * O Google e outros abrem o app para ler a página; não vale mandar erro deles para o Sentry.
 */
export function ehRobo(nav = typeof navigator === 'undefined' ? null : navigator) {
  if (!nav) return false
  if (nav.webdriver) return true
  return /bot\b|bot\/|crawler|spider|crawling|HeadlessChrome|Google-|Chrome-Lighthouse|meta-|facebookexternalhit|Bytespider|PetalBot|Yandex|Baidu|Applebot|DuckDuck/i.test(nav.userAgent || '')
}

/* scripts que não são nossos: extensão, tradutor da página, injeção de terceiro */
const DENY = [/^chrome-extension:\/\//, /^moz-extension:\/\//, /^safari-extension:\/\//, /extensions\//i, /sentry\/scripts\//i]

const ehDeFora = (nome) => /^(chrome|moz|safari|webkit)-extension:/.test(nome)
  || (/^https?:\/\//.test(nome) && !nome.startsWith(location.origin))

/*
 * A pilha é INTEIRA de código de terceiro? Só aí o erro não é nosso.
 * Repare na direção: a regra pergunta se TODO quadro identificável veio de fora, não se
 * ALGUM veio de dentro. A primeira versão fazia o contrário e engolia erro de verdade —
 * script embutido na página, eval e alguns callbacks nativos têm quadro "<anonymous>", sem
 * arquivo nenhum, e eram contados como se fossem de terceiro. Na dúvida, o erro passa.
 */
function soCodigoDeFora(evento) {
  const nomes = (evento.exception?.values || [])
    .flatMap((v) => v.stacktrace?.frames || [])
    .map((q) => String(q.filename || ''))
    .filter((n) => /^[a-z-]+:/i.test(n)) // só quadros com origem identificável
  return nomes.length > 0 && nomes.every(ehDeFora)
}

function configuracao(app, router, { vueIntegration }) {
  const integracoes = [vueIntegration({ app, attachProps: true, tracingOptions: { trackComponents: false } })]
  return {
    dsn: DSN,
    /*
     * O evento vai para o NOSSO domínio e de lá para o Sentry (functions/tunelErros.js).
     * Bloqueador de rastreador barra `*.ingest.sentry.io` por lista — sem o túnel, o usuário
     * com bloqueador some do Sentry, e é dele que vêm os erros que ninguém relata.
     * Em desenvolvimento não há função para atender, então vai direto.
     */
    ...(ambiente() === 'desenvolvimento' ? {} : { tunnel: '/erros' }),
    environment: ambiente(),
    release: __APP_RELEASE__, // igual ao que o build sobe de source map: a pilha vira legível
    /*
     * Sem a "sessão" do Sentry: ela manda um evento a cada página aberta (não só nos erros), e cada
     * evento é uma chamada do túnel (functions/tunelErros.js). Com robôs abrindo o app milhares de
     * vezes, eram 145 mil chamadas num dia. Os erros continuam chegando normalmente.
     */
    integrations: (padrao) => [...padrao.filter((i) => i.name !== 'BrowserSession'), ...integracoes],
    sendDefaultPii: false, // nada de IP nem dados do formulário
    ignoreErrors: IGNORAR,
    denyUrls: DENY,
    // console.log vira migalha e pode levar junto o que a pessoa digitou na busca
    beforeBreadcrumb: (migalha) => (migalha.category === 'console' ? null : migalha),
    beforeSend(evento, dica) {
      // (nada de descartar por estar offline: este app é um PWA, funciona offline de
      // propósito — bug que só acontece sem rede é justamente o que ninguém reporta)
      if (soCodigoDeFora(evento)) return null
      const original = dica?.originalException
      if (original?.name === 'FirebaseError' && /permission-denied|unauthenticated/.test(original.code || '')) {
        return null // visitante sem conta esbarrando nas regras: é o esperado, não é bug
      }
      return evento
    },
  }
}

/*
 * Guarda os erros que acontecem antes do SDK subir. É propositalmente minúsculo: só
 * ouvinte, nada de processar nem formatar — isso é trabalho do SDK, mais tarde.
 */
function ouvirCedo() {
  const guardar = (erro) => { if (erro && fila.length < 10) fila.push(erro) }
  window.addEventListener('error', (e) => guardar(e.error || new Error(e.message)))
  window.addEventListener('unhandledrejection', (e) => guardar(e.reason))
  return guardar
}

/* roda quando o navegador estiver à toa — e no máximo em 5 s, se ele nunca ficar */
const quandoOcioso = (fn) => quandoParado(fn, { limite: 5_000 })

/*
 * Liga o Sentry. Chamado no main.js depois do app.mount().
 * Sem DSN, devolve na hora e o app segue exatamente como antes.
 */
export function iniciarSentry(app, router) {
  if (!DSN || sentry) return
  // robô abrindo o app (o Google renderiza as páginas): erro dele não é erro de ninguém
  if (ehRobo()) return
  ouvirCedo()
  quandoOcioso(async () => {
    try {
      /*
       * Importar só o que se usa, por nome. Com `import * as Sentry` o empacotador não
       * consegue descartar nada e vêm junto o Replay e o Feedback, que este app não usa —
       * eram 144 KB comprimidos contra ~30 KB assim.
       */
      const { init, setUser, captureException, addBreadcrumb, vueIntegration } =
        await import('@sentry/vue')
      init(configuracao(app, router, { vueIntegration }))
      sentry = { setUser, captureException, addBreadcrumb }
      if (usuarioPendente !== null) setUser(usuarioPendente)
      // o que aconteceu enquanto ele carregava entra agora, marcado para não confundir
      for (const erro of fila.splice(0)) {
        captureException(erro, { tags: { antes_do_sentry: 'sim' } })
      }
    } catch {
      // sem Sentry o app funciona igual: nunca deixar a coleta de erro virar um erro
    }
  })
}

/*
 * Quem é a pessoa, para agrupar os erros por conta. Só o uid — nada de e-mail ou nome.
 * `null` limpa (logout).
 */
export function identificarUsuario(uid) {
  const usuario = uid ? { id: uid } : null
  usuarioPendente = usuario
  sentry?.setUser(usuario)
}

/*
 * Reporta um erro de propósito, de dentro de um catch que já trata o problema.
 * Use onde hoje há um console.error que ninguém nunca vai ver no celular de outra pessoa.
 */
export function rastrearErro(erro, contexto = {}) {
  if (!sentry) { if (fila.length < 10) fila.push(erro); return }
  sentry.captureException(erro, { extra: contexto })
}

/* marca um passo importante, que aparece na linha do tempo do erro */
export function registrarPasso(mensagem, dados = {}) {
  sentry?.addBreadcrumb({ category: 'app', message: mensagem, level: 'info', data: dados })
}
