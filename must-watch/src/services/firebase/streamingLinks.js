/*
 * "Onde assistir" com links: pela Cloud Function ondeAssistirLinks (functions/streamingLinks.js),
 * que guarda cada título por 14 dias. Aqui, um cache na memória pela sessão (voltar ao título
 * não chama de novo). → [opções] ou null (sem dados: a tela fica com os logos do TMDB)
 */
import { chamarFuncaoFirebase } from './base.js'

const cache = new Map()

export function buscarLinksDeStreaming(tipo, id) {
  const chave = `${tipo}:${id}`
  if (!cache.has(chave)) {
    const pedido = chamarFuncaoFirebase('ondeAssistirLinks', { tipo, id: Number(id) })
      .then((r) => (Array.isArray(r?.opcoes) ? r.opcoes : null))
    pedido.catch(() => cache.delete(chave)) // falhou: tenta de novo na próxima abertura
    cache.set(chave, pedido)
  }
  return cache.get(chave)
}
