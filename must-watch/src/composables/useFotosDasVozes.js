/*
 * A foto de cada dublador numa lista de vozes, a mesma das telas (stores/pessoas.js → fotoFinal):
 * a enviada pelo admin ou a da wiki quando está marcada para prevalecer, senão a do TMDB, senão a
 * guardada. Sem isto, quem não tem foto no TMDB (os dubladores cadastrados só no app, os "locais")
 * aparecia só com as iniciais. Os complementos vêm de uma consulta por lote, só dos que ainda não
 * estão no cache do aparelho (o mesmo da página do título).
 * Quem usa: as vozes das páginas especiais (SecaoEspecial.vue) e o editor delas no Admin.
 *
 *   const fotoDe = useFotosDasVozes(() => vozes.value)   // (voz) → caminho/URL | null
 */
import { toValue, watch } from 'vue'
import { usePessoasStore } from '@/stores/pessoas'

export function useFotosDasVozes(obterVozes) {
  const pessoas = usePessoasStore()
  watch(() => (toValue(obterVozes) || []).map((v) => v?.id).filter(Boolean).join('|'), (ids) => {
    if (ids) pessoas.carregarVarios(ids.split('|'))
  }, { immediate: true })
  return (v) => (v?.id ? pessoas.fotoFinal(String(v.id), v.foto || null) : v?.foto || null)
}
