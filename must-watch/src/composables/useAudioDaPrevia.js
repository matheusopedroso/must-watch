/*
 * O som da prévia dos vídeos de divulgação (Admin → Divulgação → Vídeos): toca os trechos da
 * dublagem junto com a animação e o "ouvir" de cada trecho. Um AudioContext só, criado no primeiro
 * uso (o navegador só libera som depois de um toque/clique de quem está na tela).
 *
 *   const som = useAudioDaPrevia()
 *   som.ouvir(trecho)                          // { buffer, inicio, duracao }: só o trecho
 *   som.sincronizar(t, audios, trechos, ativo)  // a cada quadro da prévia (audios: utils → audiosDoVideo)
 *   som.parar()
 * A gravação não passa por aqui: lá o áudio é mixado e codificado (services/videoDivulgacao.js).
 */
import { onBeforeUnmount } from 'vue'

let contexto = null
const obterContexto = () => {
  if (!contexto) {
    const Contexto = globalThis.AudioContext || globalThis.webkitAudioContext
    if (!Contexto) return null
    contexto = new Contexto()
  }
  if (contexto.state === 'suspended') contexto.resume().catch(() => {})
  return contexto
}

export function useAudioDaPrevia() {
  let atual = null // { chave, no }

  function parar() {
    const no = atual?.no
    atual = null
    try { no?.stop() } catch { /* já tinha parado */ }
  }

  function tocar(chave, buffer, deslocamento, duracao) {
    const ctx = obterContexto()
    if (!ctx || !buffer || duracao <= 0) return
    parar()
    const no = ctx.createBufferSource()
    no.buffer = buffer
    no.connect(ctx.destination)
    no.start(0, Math.max(0, deslocamento), duracao)
    const este = { chave, no }
    no.onended = () => { if (atual === este) atual = null }
    atual = este
  }

  /* "ouvir": o trecho sozinho, do começo marcado */
  const ouvir = (t) => tocar('ouvir', t?.buffer, t?.inicio || 0, t?.duracao || 0)

  /*
   * Mantém o som no ponto da prévia: entra no trecho da cena em que o tempo está (do ponto certo, se
   * a pessoa arrastou a linha do tempo) e para fora dele, com a prévia pausada ou gravando.
   */
  function sincronizar(t, audios = [], trechos = {}, ativo = true) {
    if (!ativo || !contexto) { if (atual && atual.chave !== 'ouvir') parar(); return }
    const a = audios.find((x) => t >= x.inicio && t < x.inicio + x.duracao)
    if (!a) { if (atual && atual.chave !== 'ouvir') parar(); return }
    if (atual?.chave === a.chave) return
    const trecho = trechos[a.chave]
    const dentro = t - a.inicio
    tocar(a.chave, trecho?.buffer, (trecho?.inicio || 0) + dentro, a.duracao - dentro)
  }

  /* o primeiro toque em "Tocar" libera o som da prévia */
  const liberar = () => { obterContexto() }

  onBeforeUnmount(parar)
  return { ouvir, sincronizar, parar, liberar }
}
