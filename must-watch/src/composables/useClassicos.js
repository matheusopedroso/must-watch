/*
 * Os clássicos em domínio público na tela: quais têm legenda (o índice, lido uma vez por dia e
 * dividido por todos os componentes) e o "Assistir" — abre o player do App (PlayerTrailer.vue)
 * na hora e, se o filme tiver legenda, busca o .vtt e liga a legenda quando ele chegar.
 *   const { legendaDe, assistir } = useClassicos()
 */
import { ref } from 'vue'
import { useUiStore } from '@/stores/ui'
import { carregarIndiceLegendas, carregarLegenda } from '@/services/firebase/legendas'
import { filmeDoAcervo, videoDoAcervo } from '@/utils/dominioPublico'

const indice = ref({}) // { "<id TMDB>": { atraso, falas, versao } }
let pedido = null
let urlAtual = ''

function carregar(forcar = false) {
  if (!pedido || forcar) pedido = carregarIndiceLegendas().then((d) => { indice.value = d || {} }).catch(() => { /* sem rede: sem legenda nesta sessão (não tenta de novo a cada quadro) */ })
  return pedido
}

export function useClassicos() {
  const ui = useUiStore()

  /*
   * A legenda do filme do acervo ({ atraso, falas, versao }) ou null. O índice só é lido na
   * primeira vez que alguém pergunta por um clássico (quem nunca vê um não paga a leitura).
   */
  function legendaDe(filme) {
    if (!filme) return null
    carregar()
    return indice.value[String(filme.tmdb)] || null
  }

  async function assistir(midia) {
    const filme = filmeDoAcervo(midia?.chave)
    if (!filme) return
    await Promise.race([carregar(), new Promise((ok) => setTimeout(ok, 1500))])
    const legenda = legendaDe(filme)
    const video = videoDoAcervo(filme, midia.titulo, legenda)
    ui.abrirTrailer(video)
    if (!legenda || !video.video) return
    try {
      const vtt = await carregarLegenda(filme.tmdb, legenda.versao)
      if (!vtt || ui.trailer?.chave !== video.chave) return
      if (urlAtual) URL.revokeObjectURL(urlAtual)
      urlAtual = URL.createObjectURL(new Blob([vtt], { type: 'text/vtt' }))
      ui.trailer = { ...ui.trailer, legenda: urlAtual }
    } catch { /* sem a legenda, o filme segue tocando */ }
  }

  return { indice, legendaDe, assistir, recarregar: () => carregar(true) }
}
