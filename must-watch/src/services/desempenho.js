/*
 * Desempenho real: o que os testadores sentem no aparelho deles (Admin → Desempenho).
 *
 * Só o que o navegador já mede (PerformanceObserver), sem biblioteca e sem Sentry — o rastro de
 * desempenho do Sentry custa ~17 KB e a cota (ver services/sentry.js). Aqui:
 *   - abertura: TTFB, FCP e LCP, da tela em que o app abriu;
 *   - cada tela visitada: INP (o pior atraso entre tocar e a tela reagir) e CLS (o quanto pulou).
 * As amostras ficam numa fila no aparelho (localStorage, gravação síncrona: sobrevive ao app
 * ser fechado) e vão para o Firestore no máximo ~1 vez por dia, num documento só
 * (services/firebase/desempenho.js, chamado do main.js depois que a conta é conferida).
 * Regras puras e limites: utils/desempenho.js.
 *
 * Fora do ar (localhost) não mede — a não ser com localStorage 'mustwatch:medir-desempenho'.
 */
import {
  aparelhoDaAmostra, amostraDeCarga, amostraDeTravada, amostraDeVisita, clsDe, horaDeEnviar, inpDe, juntarAmostras,
} from '@/utils/desempenho'

const CHAVE = 'mustwatch:desempenho' // { fila: [], ultimoEnvio, id }
const suporta = (tipo) => typeof PerformanceObserver !== 'undefined' && (PerformanceObserver.supportedEntryTypes || []).includes(tipo)

let iniciado = false
let tela = null
let carga = { ttfb: null, fcp: null, lcp: null, registrada: false }
let lcpParado = false
let deslocamentos = []
const interacoes = new Map() // interactionId → maior duração
let travadasNaTela = 0 // as travadas guardadas nesta passagem pela tela (no máximo MAX_TRAVADAS_POR_TELA)
const MAX_TRAVADAS_POR_TELA = 5

function lerEstado() {
  try {
    const e = JSON.parse(localStorage.getItem(CHAVE) || 'null')
    return e && Array.isArray(e.fila) ? e : { fila: [], ultimoEnvio: 0, id: null }
  } catch {
    return { fila: [], ultimoEnvio: 0, id: null }
  }
}
function gravarEstado(estado) {
  try { localStorage.setItem(CHAVE, JSON.stringify(estado)) } catch { /* sem espaço: perde a amostra, não o app */ }
}

function medindo() {
  if (!['localhost', '127.0.0.1'].includes(location.hostname)) return true
  try { return Boolean(localStorage.getItem('mustwatch:medir-desempenho')) } catch { return false }
}

function observar(tipo, aoLer, opcoes = {}) {
  if (!suporta(tipo)) return
  try {
    new PerformanceObserver((lista) => lista.getEntries().forEach(aoLer)).observe({ type: tipo, buffered: true, ...opcoes })
  } catch { /* navegador sem esse tipo: segue sem ele */ }
}

/* fecha a passagem pela tela atual: grava a abertura (1ª vez) e a visita, e zera para a próxima */
function fecharVisita() {
  if (!tela) return
  const versao = __APP_BUILD__
  let estado = lerEstado()
  if (!carga.registrada) {
    carga.registrada = true
    estado = { ...estado, fila: juntarAmostras(estado.fila, amostraDeCarga({ tela, versao, ...carga })) }
  }
  const visita = amostraDeVisita({
    tela,
    versao,
    inp: inpDe([...interacoes.values()]) ?? undefined,
    // sem suporte (Safari), CLS fica de fora: 0 seria mentira
    cls: suporta('layout-shift') ? clsDe(deslocamentos) : undefined,
  })
  deslocamentos = []
  interacoes.clear()
  travadasNaTela = 0
  gravarEstado({ ...estado, fila: juntarAmostras(estado.fila, visita) })
}

/* Chamado no main.js, antes do app montar (os observadores pegam o que já aconteceu: buffered) */
export function iniciarDesempenho(router) {
  if (iniciado || typeof PerformanceObserver === 'undefined' || !medindo()) return
  iniciado = true

  const nav = performance.getEntriesByType?.('navigation')?.[0]
  if (nav) carga.ttfb = Math.max(0, nav.responseStart - (nav.activationStart || 0))

  observar('paint', (e) => { if (e.name === 'first-contentful-paint') carga.fcp = e.startTime })
  observar('largest-contentful-paint', (e) => { if (!lcpParado) carga.lcp = e.startTime })
  observar('layout-shift', (e) => { deslocamentos.push({ startTime: e.startTime, value: e.value, hadRecentInput: e.hadRecentInput }) })
  observar('event', (e) => {
    if (!e.interactionId) return
    interacoes.set(e.interactionId, Math.max(interacoes.get(e.interactionId) || 0, e.duration))
  }, { durationThreshold: 40 })

  /*
   * As travadas (23/12/2026): o quadro que segurou a tela 400 ms ou mais, com os scripts culpados (Chrome 123+; no
   * Safari não existe e segue sem). Vai direto para a fila (até 5 por tela): é o que diz onde o app trava no aparelho.
   */
  observar('long-animation-frame', (quadro) => {
    if (travadasNaTela >= MAX_TRAVADAS_POR_TELA) return
    const amostra = amostraDeTravada({ tela: tela || 'abertura', versao: __APP_BUILD__, quadro })
    if (!amostra) return
    travadasNaTela++
    const estado = lerEstado()
    gravarEstado({ ...estado, fila: juntarAmostras(estado.fila, amostra) })
  })

  // o LCP para no primeiro toque (o que aparece depois é resposta, não carregamento)
  const pararLcp = () => { lcpParado = true }
  addEventListener('pointerdown', pararLcp, { once: true, capture: true })
  addEventListener('keydown', pararLcp, { once: true, capture: true })

  router.afterEach((para, de) => {
    if (tela && para.path === de.path) return // só mudou a query (aba, modal): mesma tela
    if (tela) fecharVisita()
    tela = String(para.name || 'outra')
  })
  // app para o fundo ou fechado: fecha a visita (a gravação é síncrona)
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') fecharVisita() })
}

/*
 * Envia a fila, se for hora (~1 vez por dia). Chamado no main.js com a conta conferida.
 * → true (enviou) | false
 */
// forcar: o admin manda as medições do aparelho dele na hora (Admin → Desempenho; o envio diário não inclui o admin)
export async function enviarDesempenho({ forcar = false } = {}) {
  if (!iniciado) return false
  if (forcar) fecharVisita() // a tela atual entra também
  const estado = lerEstado()
  if (forcar ? !estado.fila.length : !horaDeEnviar({ fila: estado.fila, ultimoEnvio: estado.ultimoEnvio })) return false
  const id = estado.id || Math.random().toString(36).slice(2, 12)
  const aparelho = aparelhoDaAmostra({
    largura: window.innerWidth,
    rede: navigator.connection?.effectiveType,
    memoria: navigator.deviceMemory,
    instalado: window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true,
  })
  try {
    const { enviarAmostras } = await import('@/repositorios/desempenho')
    const enviadas = estado.fila
    if (!(await enviarAmostras({ aparelhoId: id, aparelho, amostras: enviadas }))) return false
    // o que entrou na fila durante o envio fica para a próxima
    const atual = lerEstado()
    gravarEstado({ ...atual, id, ultimoEnvio: Date.now(), fila: atual.fila.slice(enviadas.length) })
    return true
  } catch (e) {
    console.warn('[Must Watch] Não foi possível enviar as medições de desempenho:', e)
    return false
  }
}

/* quantas medições e travadas o aparelho tem guardadas (Admin → Desempenho: "Enviar as deste aparelho") */
export function filaDoAparelho() {
  const fila = lerEstado().fila
  return { total: fila.length, travadas: fila.filter((a) => a.k === 'travada').length }
}
