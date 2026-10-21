/*
 * Trailer dublado pelo YouTube (functions/trailerDublado.js), para o título sem trailer dublado
 * no TMDB. O aparelho guarda cada resposta: achou → 30 dias; não achou → 7 dias (assim um trailer
 * que o admin colar depois chega logo). Até 300 títulos guardados; os mais velhos saem.
 * O admin cola ou remove o trailer pela página do título (definirTrailerDublado).
 */
import { chamarFuncaoFirebase, firebaseConfigurado } from './base.js'

const CHAVE = 'mustwatch:trailers-dublados'
const DIA = 24 * 60 * 60 * 1000
const VALIDADE_ACHOU = 30 * DIA
const VALIDADE_NAO_ACHOU = 7 * DIA
const MAXIMO = 300

const lerCopia = () => {
  try { return JSON.parse(localStorage.getItem(CHAVE) || '{}') || {} } catch { return {} }
}
function guardar(chave, resposta) {
  try {
    const copia = { ...lerCopia(), [chave]: { ...resposta, em: Date.now() } }
    const ordem = Object.entries(copia).sort((a, b) => b[1].em - a[1].em).slice(0, MAXIMO)
    localStorage.setItem(CHAVE, JSON.stringify(Object.fromEntries(ordem)))
  } catch { /* sem espaço: só não guarda */ }
}
const limpar = (r) => ({ videoId: r?.videoId || null, titulo: r?.titulo || '', canal: r?.canal || '', manual: r?.manual === true })

/* obra: { chave, titulo, tituloOriginal, ano } → { videoId, titulo, canal, manual } | null */
export async function buscarTrailerDubladoFirebase(obra) {
  if (!firebaseConfigurado || !obra?.chave || !obra.titulo) return null
  const salvo = lerCopia()[obra.chave]
  if (salvo && Date.now() - salvo.em < (salvo.videoId ? VALIDADE_ACHOU : VALIDADE_NAO_ACHOU)) return salvo.videoId ? salvo : null
  try {
    const r = limpar(await chamarFuncaoFirebase('trailerDublado', {
      chave: obra.chave, titulo: obra.titulo, tituloOriginal: obra.tituloOriginal || '', ano: obra.ano || '',
    }))
    guardar(obra.chave, r)
    return r.videoId ? r : null
  } catch {
    return null // sem rede ou sem acesso: só não mostra
  }
}

/* admin: cola (url) ou remove (url = null) o trailer dublado do título. Lança com a mensagem do servidor. */
export async function definirTrailerDubladoFirebase(chave, url) {
  const r = limpar(await chamarFuncaoFirebase('definirTrailerDublado', { chave, url: url || null }))
  guardar(chave, r)
  return r.videoId ? r : null
}
