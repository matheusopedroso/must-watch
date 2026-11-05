/*
 * Troca de página num app de uma página só, para quem usa teclado ou leitor de tela:
 *   - o foco não se perde: o cartão clicado some com a página antiga e o foco cairia no <body>
 *     (o próximo Tab recomeçaria do topo do documento). Vai para o <main id="conteudo">, sem rolar.
 *   - o leitor de tela anuncia a página nova (o título da aba), como numa navegação normal.
 * Só a ?query ou o #hash mudou (aba, seção): é a mesma página, nada muda.
 * O App.vue mostra o `anuncio` numa região "status" escondida (.so-leitor).
 */
import { onBeforeUnmount, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { textoDoAnuncio } from '@/utils/anuncioPagina'

// a página põe o título dela quando os dados chegam (utils/seo.js): espera um pouco antes de ler
const ESPERA_TITULO = 700

export function useAnunciarPagina() {
  const route = useRoute()
  const anuncio = ref('')
  let relogio = 0

  watch(() => route.path, (caminho, anterior) => {
    if (!anterior) return // a primeira página: o leitor já lê ao abrir
    clearTimeout(relogio)
    relogio = setTimeout(() => {
      const ativo = document.activeElement
      if (!ativo || ativo === document.body || !document.contains(ativo)) {
        document.getElementById('conteudo')?.focus({ preventScroll: true })
      }
      anuncio.value = textoDoAnuncio(document.title)
    }, ESPERA_TITULO)
  })
  onBeforeUnmount(() => clearTimeout(relogio))

  return { anuncio }
}
