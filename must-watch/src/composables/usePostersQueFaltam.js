/*
 * Completa o pôster dos títulos de uma grade que vieram sem ele (Perfil → Filmes / Séries): busca só
 * os da página que está na tela, 4 por vez, e entrega o caminho para quem guarda — o store salva
 * na entrada, então a busca não se repete na próxima abertura.
 *
 *   usePostersQueFaltam(() => pagina.value, (chave, poster) => historico.completarPoster(chave, poster))
 */
import { watch } from 'vue'
import { posterDoTitulo } from '@/services/tmdb/posterDoTitulo'
import { emParalelo } from '@/utils/paralelo'

export function usePostersQueFaltam(obterItens, guardar) {
  const pedidos = new Set()
  watch(() => (obterItens() || []).filter((i) => i?.chave && i.id && !i.poster && !pedidos.has(i.chave)), async (faltam) => {
    if (!faltam.length) return
    faltam.forEach((i) => pedidos.add(i.chave))
    await emParalelo(faltam, 4, async (i) => {
      const caminho = await posterDoTitulo(i.tipo, i.id)
      if (caminho) guardar(i.chave, caminho)
    })
  }, { immediate: true })
}
