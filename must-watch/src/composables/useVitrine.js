/*
 * Os dados da vitrine (views/VitrineView.vue). Custo para quem visita: o "Em alta" do TMDB
 * (filmes e séries), indices/obrasDubladas (1 leitura, guardada no aparelho até virar o dia) e a
 * lista de dubladores (1–2 leituras, cache de 1 dia) — a mesma que os nomes clicáveis já usam.
 * As escolhas (quais vozes, quais títulos, os números) ficam em utils/vitrine.js.
 *
 *   const { vozes, titulos, fundo, numeros, carregando } = useVitrine()
 */
import { computed, onMounted, ref, shallowRef } from 'vue'
import { emAlta } from '@/services/tmdb/descoberta'
import { carregarObrasDubladasFirebase } from '@/services/firebase/indices'
import { useDubladoresStore } from '@/stores/dubladores'
import { numerosDaVitrine, posteresDoFundo, titulosDublados, vozesEmDestaque } from '@/utils/vitrine'

export function useVitrine() {
  const dubladores = useDubladoresStore()
  const alta = shallowRef([])
  const dubladas = shallowRef(new Set())
  const carregando = ref(true)

  onMounted(async () => {
    // cada parte que falhar só some da tela; as outras seguem
    const [filmes, series, obras] = await Promise.allSettled([
      emAlta('filme'),
      emAlta('serie'),
      carregarObrasDubladasFirebase(),
      dubladores.carregar(),
    ])
    const valor = (r, padrao) => (r.status === 'fulfilled' ? r.value : padrao)
    // intercalados: filme, série, filme… (a grade não fica só de um tipo)
    const f = valor(filmes, [])
    const s = valor(series, [])
    alta.value = Array.from({ length: Math.max(f.length, s.length) }, (_, i) => [f[i], s[i]]).flat().filter(Boolean)
    dubladas.value = valor(obras, new Set())
    carregando.value = false
  })

  return {
    carregando,
    vozes: computed(() => vozesEmDestaque(dubladores.itens, 12)),
    titulos: computed(() => titulosDublados(alta.value, dubladas.value, 12)),
    fundo: computed(() => posteresDoFundo(alta.value, dubladas.value, 24)),
    numeros: computed(() => numerosDaVitrine({ dubladas: dubladas.value, dubladores: dubladores.itens })),
  }
}
