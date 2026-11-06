<script setup>
/*
 * /rankear (Mais → Tier List): por onde começar uma Tier List.
 *   Suas Tier Lists  as que você já montou, da mais recente (com os primeiros rankeados na capa)
 *   Para rankear     as franquias e coleções do Must Watch (o mesmo catálogo da faixa Coleções);
 *                    qualquer outra franquia do TMDB tem o "Rankear" na página dela
 * Cada cartão leva para a Tier List daquela origem (views/TierListView.vue).
 * Custos: o catálogo, 1 leitura guardada no aparelho por 6 horas (a mesma da Início); as suas,
 * 1 leitura por Tier List.
 */
import { computed, onMounted, ref, shallowRef } from 'vue'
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
  <TopoPagina titulo="Tier List" descricao="Rankeie uma franquia inteira, de S a D. Qualquer franquia tem o “Rankear” na página dela." />

  <div class="tier-lists largura-conteudo d-grid gap-md">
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
.palco-esqueleto { aspect-ratio: 16 / 9; }
.linha-esqueleto { height: 12px; width: 70%; border-radius: var(--raio-pilula); }
.linha-esqueleto.curta { width: 40%; height: 10px; }
</style>
