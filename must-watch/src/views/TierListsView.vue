<script setup>
/*
 * /rankear (Mais → Tier List): por onde começar uma Tier List.
 *   Suas Tier Lists  as que você já montou, da mais recente (com os primeiros rankeados na capa)
 *   Para rankear     as franquias e coleções do Must Watch (o mesmo catálogo da faixa Coleções)
 *   Procurar         qualquer franquia do TMDB pelo nome (Star Wars, Velozes…): 1 consulta por busca,
 *                    depois que a pessoa para de digitar (services/tmdb/relacionados.js → buscarFranquias)
 * Cada cartão leva para a Tier List daquela origem (views/TierListView.vue).
 * Custos: o catálogo, 1 leitura guardada no aparelho por 6 horas (a mesma da Início); as suas,
 * 1 leitura por Tier List.
 */
import { computed, onMounted, ref, shallowRef, watch } from 'vue'
import { useDebounceFn } from '@vueuse/core'
import IconeApp from '@/components/IconeApp.vue'
import { buscarFranquias } from '@/services/tmdb/relacionados'
import { nomeDaFranquia } from '@/utils/franquia'
import TopoPagina from '@/components/TopoPagina.vue'
import CartaoColecao from '@/components/colecao/CartaoColecao.vue'
import { carregarCatalogoColecoes } from '@/repositorios/colecoes'
import { listarMinhasTierLists } from '@/repositorios/tierLists'
import { useContaStore } from '@/stores/conta'
import { colecoesEmOrdem } from '@/utils/colecoes'
import { FAIXAS, origemDaEntrada, paramDaOrigem } from '@/utils/tierList'

const conta = useContaStore()
const catalogo = shallowRef({})
const minhas = ref([])
const carregando = ref(true)

onMounted(async () => {
  const [cat, suas] = await Promise.all([
    carregarCatalogoColecoes().catch(() => ({})),
    listarMinhasTierLists(conta.usuario?.uid).catch(() => []),
  ])
  catalogo.value = cat || {}
  minhas.value = suas
  carregando.value = false
})

const rota = (origem) => ({ name: 'tier-list', params: { origem: paramDaOrigem(origem) } })

/* procurar uma franquia do TMDB: a busca sai quando a pessoa para de digitar */
const texto = ref('')
const achadas = ref([])
const buscando = ref(false)
const buscou = ref(false)
let pedido = 0
const procurar = useDebounceFn(async (termo) => {
  const meu = ++pedido
  try {
    const r = await buscarFranquias(termo)
    if (meu === pedido) achadas.value = r
  } catch {
    if (meu === pedido) achadas.value = []
  } finally {
    if (meu === pedido) { buscando.value = false; buscou.value = true }
  }
}, 400)
watch(texto, (t) => {
  const termo = t.trim()
  if (termo.length < 2) { pedido++; achadas.value = []; buscando.value = false; buscou.value = false; return }
  buscando.value = true
  procurar(termo)
})
const resultados = computed(() => achadas.value.map((c) => {
  const origem = { tipo: 'franquia', id: c.id }
  return {
    chave: `busca-${c.id}`,
    entrada: { slug: `franquia-${c.id}`, nome: nomeDaFranquia(c.nome), fundo: c.fundo },
    posteres: c.poster ? [c.poster] : [],
    info: jaTem.value.has(paramDaOrigem(origem)) ? 'Franquia · você já começou' : 'Franquia',
    para: rota(origem),
  }
}))
const jaTem = computed(() => new Set(minhas.value.map((t) => paramDaOrigem(t.origem))))

/* as suas: o cartão da coleção com os primeiros rankeados na capa e "12 rankeados" */
const suas = computed(() => minhas.value.map((t) => {
  const rankeados = FAIXAS.reduce((s, f) => s + (t.faixas?.[f]?.length || 0), 0)
  return {
    chave: paramDaOrigem(t.origem),
    entrada: { slug: paramDaOrigem(t.origem), nome: t.nome || 'Tier List', fundo: t.fundo || null },
    posteres: t.capas || [],
    info: `${rankeados} ${rankeados === 1 ? 'rankeado' : 'rankeados'}`,
    para: rota(t.origem),
  }
}))

/* para rankear: o catálogo, sem as que você já começou (elas estão em cima) */
const paraRankear = computed(() => colecoesEmOrdem(catalogo.value)
  .filter((e) => origemDaEntrada(e) && !jaTem.value.has(paramDaOrigem(origemDaEntrada(e))))
  .map((e) => ({
    chave: e.slug,
    entrada: e,
    posteres: e.posteres || [],
    info: `${e.tmdb ? 'Franquia' : 'Coleção'} · ${e.total || e.chaves?.length || 0} títulos`,
    para: rota(origemDaEntrada(e)),
  })))
</script>

<template>
  <TopoPagina titulo="Tier List" descricao="Rankeie uma franquia inteira, de S a D: escolha uma das suas, procure pelo nome ou use o “Rankear” na página dela." />

  <div class="tier-lists largura-conteudo d-grid gap-md">
    <!-- procurar qualquer franquia do TMDB -->
    <section class="d-grid gap-default" aria-labelledby="procurar-franquia">
      <label id="procurar-franquia" class="busca position-relative d-block">
        <span class="so-leitor">Procurar uma franquia</span>
        <IconeApp nome="lupa" class="busca-icone" />
        <input v-model="texto" class="campo busca-campo" type="search" placeholder="Procure uma franquia: Star Wars, Velozes…" autocomplete="off" enterkeyhint="search" />
      </label>
      <template v-if="texto.trim().length >= 2">
        <!-- buscando: os cartões no tamanho dos prontos (a seção não pula quando chegam) -->
        <div v-if="buscando" class="grade-colecoes" aria-busy="true" aria-label="Procurando">
          <div v-for="n in 4" :key="n" class="d-grid gap-sx" aria-hidden="true">
            <div class="esqueleto palco-esqueleto radius-default" />
            <div class="esqueleto linha-esqueleto" />
            <div class="esqueleto linha-esqueleto curta" />
          </div>
        </div>
        <div v-else-if="resultados.length" class="grade-colecoes">
          <CartaoColecao v-for="c in resultados" :key="c.chave" :entrada="c.entrada" :posteres="c.posteres" :info="c.info" :para="c.para" />
        </div>
        <p v-else-if="buscou" class="txt-color-muted m-0">Nenhuma franquia com esse nome. Tente o nome original (em inglês) — “Fast”, “Toy Story”.</p>
      </template>
    </section>

    <!-- esqueleto: uma seção de cartões no tamanho dos prontos -->
    <section v-if="carregando" class="d-grid gap-default" aria-busy="true" aria-label="Carregando">
      <span class="esqueleto esqueleto-titulo-secao radius-sx" />
      <div class="grade-colecoes">
        <div v-for="n in 8" :key="n" class="d-grid gap-sx" aria-hidden="true">
          <div class="esqueleto palco-esqueleto radius-default" />
          <div class="esqueleto linha-esqueleto" />
          <div class="esqueleto linha-esqueleto curta" />
        </div>
      </div>
    </section>

    <template v-else>
      <section v-if="suas.length" class="d-grid gap-default" aria-labelledby="suas-tier-lists">
        <h2 id="suas-tier-lists" class="secao m-0">Suas Tier Lists <span class="txt-color-muted">{{ suas.length }}</span></h2>
        <div class="grade-colecoes">
          <CartaoColecao v-for="c in suas" :key="c.chave" :entrada="c.entrada" :posteres="c.posteres" :info="c.info" :para="c.para" />
        </div>
      </section>

      <section v-if="paraRankear.length" class="d-grid gap-default" aria-labelledby="para-rankear">
        <h2 id="para-rankear" class="secao m-0">{{ suas.length ? 'Para rankear' : 'Escolha uma franquia' }}</h2>
        <div class="grade-colecoes">
          <CartaoColecao v-for="c in paraRankear" :key="c.chave" :entrada="c.entrada" :posteres="c.posteres" :info="c.info" :para="c.para" />
        </div>
      </section>

      <p v-if="!suas.length && !paraRankear.length" class="txt-color-muted m-0">
        Abra a página de uma franquia (a de um filme, em “Ver a franquia”) e toque em <b>Rankear</b>.
      </p>
    </template>
  </div>
</template>

<style scoped>
.tier-lists { grid-template-columns: minmax(0, 1fr); padding-block: 24px 48px; }
/* o mesmo título das seções (CabecalhoSecao): a fonte do app, com a quantidade em cinza */
.secao { font-family: var(--ui); font-size: 1.125rem; font-weight: 700; line-height: 1; }
.secao .txt-color-muted { font-size: 0.875rem; font-weight: 500; }
.grade-colecoes { display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 24px 16px; }
@media (max-width: 560px) { .grade-colecoes { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px 8px; } .secao { font-size: 1rem; } }
.busca { max-width: 640px; }
.busca-icone { position: absolute; left: 20px; top: 50%; width: 18px; height: 18px; transform: translateY(-50%); color: var(--muted); pointer-events: none; }
.busca-campo { padding-left: 48px; }
.busca-campo::-webkit-search-cancel-button { display: none; }
.palco-esqueleto { aspect-ratio: 16 / 9; }
.linha-esqueleto { height: 12px; width: 70%; border-radius: var(--raio-pilula); }
.linha-esqueleto.curta { width: 40%; height: 10px; }
</style>
