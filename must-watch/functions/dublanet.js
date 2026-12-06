/*
 * Ficha do DubLanet pelo link do tópico (Admin/editor → Importar dublagem → colar o link).
 * O site não deixa o navegador ler de outro endereço (sem CORS), então a função busca a versão
 * simplificada do tópico (archive) e devolve o texto da ficha e as respostas; quem lê e casa com o
 * elenco é o leitor de fichas do app (o mesmo do texto colado). Nenhuma leitura nem gravação no Firestore.
 * Regra da página: src/utils/fichaDublanet.js.
 *
 * O fórum cai e fica lento com frequência (12/2026: 2 s, 3 s, 8 s, 11 s, depois mais de 15 s — o 503):
 *   - a página vem da borda (cloudflare/borda.js → /dados/dublanet/{tid}), que guarda cada tópico lido por
 *     30 dias: uma ficha já lida chega mesmo com o DubLanet fora, e o fórum recebe menos pedidos nossos;
 *   - espera até 25 s (era 15: com o fórum lento, cortava respostas que chegariam);
 *   - a borda fora (sem o carimbo X-Borda): lê direto do DubLanet, como antes;
 *   - cópia guardada sem ficha (uma página de erro do fórum): apaga a cópia e lê de novo.
 *   - soCopia: só a cópia guardada na borda, sem pedir ao fórum (o app, com o DubLanet fora, completa o que o
 *     vigia guardou — functions/vigiaDublanet.js); sem cópia → DublanetFora('sem cópia guardada').
 *   fichaDublanet({ tid, soCopia? }) → { tid, titulo, ficha, respostas: [{ autor, texto }], url, daCopia }
 *   daCopia: veio da cópia (o fórum não foi incomodado) — o app só espaça os pedidos que foram ao fórum.
 */
const { fichaDoArquivoDublanet, urlArquivoDublanet, urlDoTopicoDublanet } = require('./gerado/dublagem.cjs')

const MAX_BYTES = 1_500_000
const ESPERA = 25_000
const BORDA = 'https://mustwatch.com.br/dados/dublanet'
const CABECALHOS = { 'User-Agent': 'MustWatch/1.0 (+https://mustwatch.com.br)', Accept: 'text/html' }

class DublanetFora extends Error {}

/*
 * O HTML do tópico: primeiro a borda; ela fora, o DubLanet direto.
 *   → { html, daCopia }  |  lança DublanetFora (o fórum não respondeu ou deu erro)
 */
async function lerTopico(tid, { buscar = (...a) => fetch(...a), fresco = false, soCopia = false } = {}) {
  let r = null
  if (soCopia) {
    try {
      r = await buscar(`${BORDA}/${tid}?soCopia=1`, { headers: CABECALHOS, signal: AbortSignal.timeout(8000) })
    } catch { r = null }
    if (r?.ok && r.headers?.get('x-borda') === '1') return { html: (await r.text()).slice(0, MAX_BYTES), daCopia: true }
    throw new DublanetFora('fora do ar, e este tópico não tem cópia guardada')
  }
  try {
    if (fresco) await buscar(`${BORDA}/${tid}?esquecer=1`, { signal: AbortSignal.timeout(5000) }).catch(() => null)
    r = await buscar(`${BORDA}/${tid}`, { headers: CABECALHOS, signal: AbortSignal.timeout(ESPERA + 3000) })
  } catch { r = null }
  if (r?.headers?.get('x-borda') === '1') {
    // o fórum demorou demais para a borda: ler direto seria esperar de novo
    if (r.status === 504) throw new DublanetFora('não respondeu (demorou demais)')
    if (r.ok) return { html: (await r.text()).slice(0, MAX_BYTES), daCopia: r.headers.get('x-da-copia') === '1' }
    // o fórum respondeu erro à borda (pode ser só com o Cloudflare): tenta direto uma vez
  }
  // sem a borda (ou o fórum barrou a borda): direto, como antes
  try {
    r = await buscar(urlArquivoDublanet(tid), { headers: CABECALHOS, signal: AbortSignal.timeout(ESPERA) })
  } catch (erro) {
    throw new DublanetFora(`não respondeu (${erro?.name === 'TimeoutError' ? 'demorou demais' : erro?.message || 'sem resposta'})`)
  }
  if (!r.ok) throw new DublanetFora(`respondeu ${r.status}`)
  return { html: (await r.text()).slice(0, MAX_BYTES), daCopia: false }
}

/* a ficha do tópico; a cópia guardada sem ficha (página de erro do fórum) é apagada e lida de novo */
async function lerFicha(tid, opcoes = {}) {
  return (await lerFichaComOrigem(tid, opcoes)).ficha
}

/* → { ficha, daCopia } (daCopia: o fórum não foi incomodado) */
async function lerFichaComOrigem(tid, opcoes = {}) {
  const primeira = await lerTopico(tid, opcoes)
  const ficha = fichaDoArquivoDublanet(primeira.html)
  if (ficha || !primeira.daCopia || opcoes.soCopia) return { ficha, daCopia: primeira.daCopia }
  const segunda = await lerTopico(tid, { ...opcoes, fresco: true })
  return { ficha: fichaDoArquivoDublanet(segunda.html), daCopia: segunda.daCopia }
}

function registrar(exports, { REGION_OPTIONS }) {
  const { onCall, HttpsError } = require('firebase-functions/v2/https')
  const { authRequired } = require('./comum')

  // 60 s: até 25 s pela borda (que espera o fórum) e, se ela estiver fora, até 25 s direto
  exports.fichaDublanet = onCall({ ...REGION_OPTIONS, timeoutSeconds: 60, memory: '256MiB', maxInstances: 2 }, async (request) => {
    authRequired(request)
    const token = request.auth.token || {}
    if (token.admin !== true && token.editor !== true) throw new HttpsError('permission-denied', 'Só para quem edita a dublagem.')
    const tid = Number(request.data?.tid)
    if (!Number.isInteger(tid) || tid <= 0 || tid > 999_999_999) throw new HttpsError('invalid-argument', 'Link do DubLanet inválido.')

    let ficha
    let daCopia = false
    try {
      ({ ficha, daCopia } = await lerFichaComOrigem(tid, { soCopia: request.data?.soCopia === true }))
    } catch (erro) {
      if (erro instanceof DublanetFora) throw new HttpsError('unavailable', `O DubLanet ${erro.message}.`)
      throw erro
    }
    if (!ficha) throw new HttpsError('not-found', 'Não achei a ficha nesse tópico (apagado ou sem texto).')
    return { tid, url: urlDoTopicoDublanet(tid), ...ficha, daCopia }
  })
}

module.exports = { registrar, lerTopico, lerFicha, lerFichaComOrigem, DublanetFora, CABECALHOS, BORDA }
