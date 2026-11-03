/*
 * Ficha do DubLanet pelo link do tópico (Admin/editor → Importar dublagem → colar o link).
 * O site não deixa o navegador ler de outro endereço (sem CORS), então a função busca a versão
 * simplificada do tópico (archive) e devolve o texto da ficha e as respostas; quem lê e casa com o
 * elenco é o leitor de fichas do app (o mesmo do texto colado). Uma página por pedido, sem cache
 * no banco (nenhuma leitura nem gravação no Firestore). Regra da página: src/utils/fichaDublanet.js.
 *   fichaDublanet({ tid }) → { tid, titulo, ficha, respostas: [{ autor, texto }], url }
 */
const { fichaDoArquivoDublanet, urlArquivoDublanet, urlDoTopicoDublanet } = require('./gerado/dublagem.cjs')

const MAX_BYTES = 1_500_000

function registrar(exports, { REGION_OPTIONS }) {
  const { onCall, HttpsError } = require('firebase-functions/v2/https')
  const { authRequired } = require('./comum')

  exports.fichaDublanet = onCall({ ...REGION_OPTIONS, timeoutSeconds: 30, memory: '256MiB', maxInstances: 2 }, async (request) => {
    authRequired(request)
    const token = request.auth.token || {}
    if (token.admin !== true && token.editor !== true) throw new HttpsError('permission-denied', 'Só para quem edita a dublagem.')
    const tid = Number(request.data?.tid)
    if (!Number.isInteger(tid) || tid <= 0 || tid > 999_999_999) throw new HttpsError('invalid-argument', 'Link do DubLanet inválido.')

    let resposta
    try {
      resposta = await fetch(urlArquivoDublanet(tid), {
        headers: { 'User-Agent': 'MustWatch/1.0 (+https://mustwatch.com.br)', Accept: 'text/html' },
        signal: AbortSignal.timeout(15_000),
      })
    } catch (erro) {
      throw new HttpsError('unavailable', `O DubLanet não respondeu (${erro.name === 'TimeoutError' ? 'demorou demais' : erro.message}).`)
    }
    if (!resposta.ok) throw new HttpsError('unavailable', `O DubLanet respondeu ${resposta.status}.`)
    const html = (await resposta.text()).slice(0, MAX_BYTES)
    const ficha = fichaDoArquivoDublanet(html)
    if (!ficha) throw new HttpsError('not-found', 'Não achei a ficha nesse tópico (apagado ou sem texto).')
    return { tid, url: urlDoTopicoDublanet(tid), ...ficha }
  })
}

module.exports = { registrar }
