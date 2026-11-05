<script setup>
/*
 * Coleção do filme (franquia): todos os filmes dela em ordem de lançamento, com o
 * filme atual marcado. Só busca quando a seção chega perto da tela (1 consulta, em cache).
 * "Ver a franquia" leva à página dela (views/FranquiaView.vue, a mesma consulta).
 */
import IconeApp from '@/components/IconeApp.vue'
import { RouterLink } from 'vue-router'
import { computed, nextTick, ref, watch } from 'vue'
import { imagem } from '@/services/tmdb/imagens'
import { useUiStore } from '@/stores/ui'
import { useIntersectionObserver } from '@vueuse/core'
import { useConfigStore } from '@/stores/config'
import { formatoDosCartoes, medidasDaFaixa } from '@/utils/faixa'
import { filmesDaColecao } from '@/services/tmdb/relacionados'
import CartaoMidia from '@/components/CartaoMidia.vue'
import TrilhoComSetas from '@/components/TrilhoComSetas.vue'

const props = defineProps({
  midia: { type: Object, required: true }, // { chave, colecao: { id, nome } }
})

const ui = useUiStore()
const config = useConfigStore()
const secao = ref(null)
const trilho = ref(null)
const colecao = ref(null) // { nome, itens }
/* o formato vale para a coleção INTEIRA: uma linha com 2:3 e 16:9 misturados fica com a
   altura do mais alto, e os deitados sobram com um buraco embaixo (utils/faixa.js).
   Aqui a lista não passa por "Não me mostre": a coleção mostra a franquia completa. */
const formato = computed(() => formatoDosCartoes(colecao.value?.itens || [], config.aparencia))
const medidas = computed(() => medidasDaFaixa(formato.value))
const carregando = ref(false)

async function carregar() {
  const id = props.midia?.colecao?.id
  if (!id || colecao.value || carregando.value) return
  carregando.value = true
  try {
    const dados = await filmesDaColecao(id)
    if (id === props.midia?.colecao?.id) colecao.value = dados
  } catch {
    colecao.value = { nome: props.midia.colecao.nome, itens: [] }
  } finally {
    carregando.value = false
  }
}

// cronologia: o filme anterior e o próximo da coleção (por lançamento)
const posicao = computed(() => colecao.value?.itens.findIndex((m) => m.chave === props.midia.chave) ?? -1)
const anterior = computed(() => (posicao.value > 0 ? colecao.value.itens[posicao.value - 1] : null))
const proximo = computed(() => (posicao.value >= 0 ? colecao.value.itens[posicao.value + 1] || null : null))

// quando a coleção chega, posiciona o trilho no filme atual (pode estar fora da tela em franquias longas)
// (também ao pular para outro filme da mesma coleção pelo Anterior/Próximo)
watch([colecao, () => props.midia?.chave], async ([c]) => {
  if (!c || posicao.value < 0) return
  await nextTick()
  trilho.value?.rolarAte(posicao.value)
})

useIntersectionObserver(secao, ([e]) => { if (e?.isIntersecting) carregar() }, { rootMargin: '400px 0px' })

watch(() => props.midia?.colecao?.id, () => {
  colecao.value = null
  carregando.value = false
  const el = secao.value
  if (el && el.getBoundingClientRect().top < window.innerHeight + 400) carregar()
})
</script>

<template>
  <section v-if="midia.colecao && (colecao === null || colecao.itens.length > 1)" ref="secao" class="colecao secao-separada">
    <div class="d-flex align-center justify-between gap-default">
      <h2 class="titulo-secao m-0">{{ colecao?.nome || midia.colecao.nome }}</h2>
      <RouterLink class="ver-franquia d-inline-flex align-center gap-sx alvo-toque-texto" :to="{ name: 'franquia', params: { id: midia.colecao.id } }">
        Ver a franquia <IconeApp nome="seta-direita-curta" />
      </RouterLink>
    </div>
    <p class="sub">
      {{ colecao ? `${colecao.itens.length} filmes da coleção, em ordem de lançamento` : 'Filmes da mesma coleção' }}
    </p>
    <!-- anterior / próximo: atalho para seguir a franquia sem procurar no trilho -->
    <nav v-if="anterior || proximo" class="cronologia" aria-label="Cronologia da coleção">
      <button v-if="anterior" class="passo" type="button" @click="ui.abrirDetalhes(anterior)">
        <IconeApp nome="seta-esquerda" class="seta" />
        <img :src="imagem(anterior.poster, 'p')" alt="" loading="lazy" />
        <span><small>Anterior</small><strong>{{ anterior.titulo }}</strong></span>
      </button>
      <span v-else></span>
      <button v-if="proximo" class="passo proximo" type="button" @click="ui.abrirDetalhes(proximo)">
        <span><small>Próximo</small><strong>{{ proximo.titulo }}</strong></span>
        <img :src="imagem(proximo.poster, 'p')" alt="" loading="lazy" />
        <IconeApp nome="seta-direita-curta" class="seta" />
      </button>
    </nav>

    <TrilhoComSetas
      ref="trilho"
      :largura="medidas.largura"
      :largura-media="medidas.larguraMedia"
      :largura-movel="medidas.larguraMovel"
      espaco="16px" :rotulo="colecao?.nome || midia.colecao.nome">
      <template v-if="colecao">
        <div v-for="(m, i) in colecao.itens" :key="m.chave" class="parte" :class="{ atual: m.chave === midia.chave }">
          <CartaoMidia :midia="m" :formato="formato" :sizes="medidas.sizes" so-poster />
          <span class="ordem">{{ m.chave === midia.chave ? 'Você está aqui' : `${i + 1}º · ${m.ano || 'em breve'}` }}</span>
        </div>
      </template>
      <template v-else>
        <div v-for="n in 5" :key="n" class="esqueleto esq-cartao" :class="formato" aria-hidden="true"></div>
      </template>
    </TrilhoComSetas>
  </section>
</template>

<style scoped>
.sub { margin: 4px 0 16px; color: var(--muted); font-size: 0.75rem; }
.ver-franquia { flex: 0 0 auto; color: var(--teal); font-family: var(--ui); font-size: 0.75rem; font-weight: 800; letter-spacing: 0.08em; text-decoration: none; text-transform: uppercase; }
.ver-franquia:hover { color: var(--cream); }
.ver-franquia svg { width: 16px; height: 16px; }
.parte { display: grid; gap: 8px; }
/* os mesmos 4px de recuo do título dentro do cartão: as duas linhas começam juntas */
.ordem { padding-inline: 4px; color: var(--muted); font-family: var(--ui); font-size: var(--texto-min); font-weight: 600; }
/* filme atual: véu sutil do dourado (embaixo) para o escuro (em cima) sobre o pôster */
.parte.atual :deep(.poster-wrap) { position: relative; }
/* ::before (e sem z-index): fica acima da imagem e abaixo dos botões e selos do cartão */
.parte.atual :deep(.poster-wrap)::before {
  content: ''; position: absolute; inset: 0; border-radius: var(--raio-sx); pointer-events: none;
  /* dourado subindo de baixo (mais forte) e sumindo até um escuro leve no topo */
  z-index: 2;
  border:2px solid rgba(var(--gold-rgb), 0.5);
}
.parte.atual .ordem { color: var(--gold); }
.esq-cartao { aspect-ratio: 2 / 3; border-radius: var(--raio-sx); }
.esq-cartao.cena { aspect-ratio: 16 / 9; }
.cronologia { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin: 0 0 16px; }
.passo {
  display: flex; align-items: center; gap: 8px; min-width: 0; padding: 8px 16px; border-radius: var(--raio); cursor: pointer;
  border: 1px solid rgba(var(--cream-rgb), 0.08); background: rgba(var(--cream-rgb), 0.03); color: inherit; font: inherit; text-align: left;
}
.passo:hover, .passo:focus-visible { border-color: rgba(var(--gold-rgb), 0.5); outline: none; }
.passo.proximo { justify-content: flex-end; text-align: right; }
.passo img { width: 30px; aspect-ratio: 2 / 3; flex: 0 0 auto; border-radius: var(--raio-sx); object-fit: cover; }
.passo span { display: grid; min-width: 0; }
.passo small { color: var(--muted); font-family: var(--ui); font-size: var(--texto-min); font-weight: 800; letter-spacing: 0.12em; text-transform: uppercase; }
.passo strong { font-family: var(--ui); font-size: 0.8125rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.passo .seta { width: 16px; height: 16px; flex: 0 0 auto; stroke: var(--gold); }
</style>
