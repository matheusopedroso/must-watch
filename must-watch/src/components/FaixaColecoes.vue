<script setup>
/*
 * A faixa "Coleções" da Início: as franquias e coleções temáticas do Must Watch (utils/colecoes.js)
 * que o admin marcou para a Início, na ordem dele. Cada cartão (colecao/CartaoColecao.vue) é uma
 * pilha de pôsteres em leque — um conjunto, não um filme — e mostra o seu progresso nela.
 * 1 leitura (colecoes/catalogo), guardada no aparelho por 6 horas. Some sem nenhuma coleção.
 * Entrada antiga do catálogo sem os pôsteres: a franquia do TMDB busca (1 consulta em cache, a
 * mesma da página dela); a montada fica só com a cena até ser publicada de novo.
 */
import { computed, nextTick, onMounted, ref, shallowRef, watch } from 'vue'
import CabecalhoSecao from '@/components/CabecalhoSecao.vue'
import CartaoColecao from '@/components/colecao/CartaoColecao.vue'
import { useTrilho } from '@/composables/useTrilho'
import { carregarCatalogoColecoes } from '@/repositorios/colecoes'
import { useHistoricoStore } from '@/stores/historico'
import { POSTERES_DA_PILHA, colecoesDaInicio, infoDaColecao } from '@/utils/colecoes'

const historico = useHistoricoStore()
const catalogo = shallowRef({})
const carregando = ref(true)
const posteresBuscados = ref({}) // slug → [pôster] (franquias do TMDB sem pôster no catálogo)

const entradas = computed(() => colecoesDaInicio(catalogo.value))

onMounted(async () => {
  try {
    catalogo.value = await carregarCatalogoColecoes()
  } catch {
    catalogo.value = {}
  } finally {
    carregando.value = false
  }
  const faltam = entradas.value.filter((e) => e.tmdb && !e.posteres?.length)
  if (!faltam.length) return
  const { franquiaDoTmdb } = await import('@/services/tmdb/relacionados')
  await Promise.all(faltam.map(async (e) => {
    try {
      const f = await franquiaDoTmdb(e.tmdb)
      posteresBuscados.value = { ...posteresBuscados.value, [e.slug]: f.filmes.map((x) => x.poster).filter(Boolean).slice(0, POSTERES_DA_PILHA) }
    } catch { /* fica só com a cena */ }
  }))
})

const posteresDe = (e) => (e.posteres?.length ? e.posteres : posteresBuscados.value[e.slug] || [])

const trilhoRef = ref(null)
const trilho = useTrilho(trilhoRef)
watch(() => entradas.value.length, () => nextTick(trilho.atualizar))
</script>

<template>
  <section v-if="carregando || entradas.length" class="faixa-colecoes" aria-labelledby="colecoes-titulo" :aria-busy="carregando || undefined">
    <CabecalhoSecao
      id="colecoes"
      titulo="Coleções"
      icone="▦"
      secao-inicio="colecoes"
      :pode-voltar="trilho.podeVoltar.value"
      :pode-avancar="trilho.podeAvancar.value"
      @voltar="trilho.rolar(-1)"
      @avancar="trilho.rolar(1)"
    />
    <div
      ref="trilhoRef"
      class="trilho d-grid gap-default"
      :class="{ arrastando: trilho.arrastando.value }"
      role="group"
      aria-label="Franquias e coleções do Must Watch"
      v-on="trilho.eventos"
    >
      <template v-if="carregando">
        <div v-for="n in 4" :key="n" class="d-grid gap-sx" aria-hidden="true">
          <div class="esqueleto palco-esqueleto radius-default" />
          <div class="esqueleto linha-esqueleto" />
        </div>
      </template>
      <CartaoColecao
        v-for="(e, i) in entradas"
        v-else
        :key="e.slug"
        :entrada="e"
        :com-imagem="trilho.pedeImagem(i)"
        :posteres="posteresDe(e)"
        :info="infoDaColecao(e, historico.jaAssistiu)"
      />
    </div>
  </section>
</template>

<style scoped>
.faixa-colecoes { margin-bottom: 32px; }
/* as mesmas medidas da faixa no formato cena (FaixaTitulos.vue): 3, 4 ou 5 por vez */
.trilho {
  grid-auto-flow: column; grid-auto-columns: calc((100% - (var(--faixa-cenas) - 1) * 16px) / var(--faixa-cenas));
  overflow-x: auto; scrollbar-width: none; scroll-snap-type: x proximity; padding-bottom: 8px;
}
.trilho::-webkit-scrollbar { display: none; }
@media (max-width: 860px) { .trilho { grid-auto-columns: calc((100% - 16px) / 2); } }
@media (max-width: 560px) { .trilho { grid-auto-columns: calc((100% - 16px) / 1.5); } }
@media (hover: hover) and (pointer: fine) { .trilho { cursor: grab; } }
.trilho.arrastando { cursor: grabbing; scroll-snap-type: none; user-select: none; }
.palco-esqueleto { aspect-ratio: 16 / 9; }
.linha-esqueleto { height: 10px; width: 70%; border-radius: var(--raio-pilula); }
</style>
