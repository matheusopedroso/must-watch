/*
 * Túnel do Sentry.
 *
 * Bloqueador de anúncios e de rastreadores (uBlock, AdGuard, Ghostery, escudo do Brave)
 * barram os domínios `*.ingest.sentry.io` por lista. Para esses usuários o Sentry
 * simplesmente não existe — e são justamente os erros que ninguém nunca vai relatar.
 *
 * Aqui o app manda o evento para `mustwatch.com.br/erros` (o próprio domínio, que
 * nenhuma lista bloqueia) e esta função repassa ao Sentry.
 *
 * Sobre segurança: o DSN já é público, ele está no JavaScript da página. Quem quisesse
 * encher a cota do Sentry conseguiria mandando direto para lá, sem passar por aqui — então
 * o túnel não abre porta nova. O que ele cria é CUSTO (uma invocação por evento), e é contra
 * isso que valem os limites abaixo: tamanho máximo do corpo, teto de instâncias, e só aceitar
 * envelope endereçado ao nosso próprio projeto.
 */
const HOST_SENTRY = /^o\d+\.ingest\.(us|de)\.sentry\.io$/
const TAMANHO_MAXIMO = 200 * 1024 // o maior evento real fica bem abaixo disso

/* o envelope é texto: a primeira linha é um JSON com o DSN de origem */
function lerCabecalho(corpo) {
  const fim = corpo.indexOf('\n')
  if (fim <= 0) return null
  try { return JSON.parse(corpo.toString('utf8', 0, fim)) } catch { return null }
}

/*
 * Valida o envelope e devolve para onde ele deve ser repassado, ou o código HTTP da recusa.
 * Separado do onRequest de propósito: assim o caminho de decisão é testável sem subir função.
 * → { destino } | { recusa: <status> }
 */
function conferir(corpo) {
  if (!corpo?.length) return { recusa: 400 }
  if (corpo.length > TAMANHO_MAXIMO) return { recusa: 413 }

  const cabecalho = lerCabecalho(corpo)
  if (!cabecalho?.dsn) return { recusa: 400 }

  try {
    const dsn = new URL(cabecalho.dsn)
    const projeto = dsn.pathname.replace(/^\//, '')
    // só o nosso projeto: sem isto, qualquer um usaria o túnel para mandar evento ao Sentry alheio
    if (!HOST_SENTRY.test(dsn.host) || !/^\d+$/.test(projeto)) return { recusa: 400 }
    return { destino: `https://${dsn.host}/api/${projeto}/envelope/` }
  } catch { return { recusa: 400 } }
}

function registrar(exports, { db, REGION_OPTIONS }) {
  // o freio de custo ligado (functions/freioDeCusto.js): o túnel aceita e não repassa nada
  const freioLigado = db ? require('./freioDeCusto').criarLeitorDoFreio(db) : async () => false
  const { onRequest } = require('firebase-functions/v2/https')
  const { logger } = require('firebase-functions')

  exports.tunelErros = onRequest({
    ...REGION_OPTIONS,
    maxInstances: 2, // teto de custo: evento de erro nunca é urgente a ponto de escalar
    // 256MiB: só carregar o código das funções já passa de 95 MB; com 128MiB a instância caía
    // ("Memory limit of 128 MiB exceeded") e o evento do Sentry se perdia (500/503 no /erros)
    memory: '256MiB',
    timeoutSeconds: 10,
    cors: false, // só chega por rewrite do Hosting, mesma origem
  }, async (req, res) => {
    if (req.method !== 'POST') return res.status(405).send('')
    if (await freioLigado()) return res.status(200).send('')

    const corpo = req.rawBody
    const { destino, recusa } = conferir(corpo)
    if (recusa) return res.status(recusa).send('')

    try {
      await fetch(destino, {
        method: 'POST',
        headers: { 'content-type': 'application/x-sentry-envelope' },
        body: corpo,
      })
    } catch (erro) {
      // o app não espera resposta: falhar em silêncio é melhor que um erro dentro do coletor de erros
      logger.warn(`Túnel do Sentry falhou: ${erro.message}`)
    }
    // 200 sempre: a resposta não muda nada do lado do app
    res.status(200).send('')
  })
}

module.exports = { registrar, conferir, lerCabecalho, HOST_SENTRY, TAMANHO_MAXIMO }
