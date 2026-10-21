/*
 * Trailer dublado pelo YouTube (functions/trailerDublado.js), para o título sem trailer dublado
 * no TMDB. O aparelho guarda cada resposta por 30 dias (achou ou não): o mesmo título não chama
 * o servidor de novo. Até 300 títulos guardados; os mais velhos saem.
 */
import { chamarFuncaoFirebase, firebaseConfigurado } from './base.js'

const CHAVE = 'mustwatch:trailers-dublados'
const VALIDADE = 30 * 24 * 60 * 60 * 1000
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

/* obra: { chave, titulo, tituloOriginal, ano } → { videoId, titulo, canal } | null */
export async function buscarTrailerDubladoFirebase(obra) {
  if (!firebaseConfigurado || !obra?.chave || !obra.titulo) return null
  const salvo = lerCopia()[obra.chave]
  if (salvo && Date.now() - salvo.em < VALIDADE) return salvo.videoId ? salvo : null
  try {
    const r = await chamarFuncaoFirebase('trailerDublado', {
      chave: obra.chave, titulo: obra.titulo, tituloOriginal: obra.tituloOriginal || '', ano: obra.ano || '',
    })
    guardar(obra.chave, { videoId: r?.videoId || null, titulo: r?.titulo || '', canal: r?.canal || '' })
    return r?.videoId ? r : null
  } catch {
    return null // sem rede ou sem acesso: só não mostra
  }
}
