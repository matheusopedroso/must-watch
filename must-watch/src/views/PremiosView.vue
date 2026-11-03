<script setup>
/*
 * Indicados e vencedores: Oscar, Globo de Ouro, BAFTA, Emmy e os festivais de Cannes, Veneza e
 * Berlim, de 2000 até hoje (utils/premiacoes.js). /premios/<premio>/<ano>, com a categoria em ?categoria=.
 *   - os dados: uma edição por vez, pronta do servidor (services/premios.js → functions/premios.js)
 *   - "você viu X de Y": do histórico que já está no aparelho (nenhuma leitura a mais)
 *   - o selo de dublado: indices/obrasDubladas (1 leitura por dia no aparelho, a mesma do Descobrir)
 *   - onde assistir: já vem no JSON da edição (streamings do Brasil)
 * No padrão das telas de conteúdo: TopoPagina (as premiações em abas à direita), BarraFiltros
 * (categorias à esquerda, o ano à direita) e os indicados em grade de 6 por linha.
 */
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import TopoPagina from '@/components/TopoPagina.vue'
import BarraFiltros from '@/components/BarraFiltros.vue'
import Abas from '@/components/Abas.vue'
import { useColunasGrade } from '@/composables/useColunasGrade'
import ItemIndicado from '@/components/premios/ItemIndicado.vue'
import { carregarEdicao } from '@/services/premios'
import { useHistoricoStore } from '@/stores/historico'
import { useContaStore } from '@/stores/conta'
import { useObrasDubladas } from '@/composables/useObrasDubladas'
import {
  PREMIOS, anosDoPremio, categoriaDe, categoriasParaTela, descricaoDaEdicao, premioDe, progressoDosIndicados, tituloDaEdicao,
} from '@/utils/premiacoes'
import { definirSeo } from '@/utils/seo'
import { situacaoDoBolao } from '@/utils/bolao'
import { anoDoOscar } from '@/utils/temas'

const route = useRoute()
const router = useRouter()
const historico = useHistoricoStore()
const conta = useContaStore()
const obrasDubladas = useObrasDubladas()

const premio = computed(() => premioDe(route.params.premio) || PREMIOS[0])
const anos = computed(() => anosDoPremio(premio.value))
const ano = computed(() => {
  const pedido = Number(route.params.ano)
  return anos.value.includes(pedido) ? pedido : anos.value[0]
})
const filtro = computed(() => {
  const pedido = String(route.query.categoria || '')
  return pedido === 'todas' || categoriaDe(premio.value, pedido) ? pedido : 'principais'
})

const edicao = ref(null)
const carregando = ref(true)
const falhou = ref(false)
let pedidoAtual = 0

async function carregar() {
  const meu = ++pedidoAtual
  carregando.value = true
  falhou.value = false
  try {
    const dados = await carregarEdicao(premio.value.id, ano.value)
    if (meu === pedidoAtual) edicao.value = dados
  } catch {
    if (meu === pedidoAtual) { edicao.value = null; falhou.value = true }
  } finally {
    if (meu === pedidoAtual) carregando.value = false
  }
}
watch(() => [premio.value.id, ano.value], carregar, { immediate: true })
onMounted(() => obrasDubladas.carregar())

watch(() => [premio.value.id, ano.value], () => {
  definirSeo({ titulo: `${tituloDaEdicao(premio.value, ano.value)} | Must Watch`, descricao: descricaoDaEdicao(premio.value, ano.value) })
}, { immediate: true })

/* trocar de premiação, ano ou categoria muda o endereço (dá para compartilhar e voltar) */
function ir({ premio: p = premio.value.id, ano: a, categoria } = {}) {
  const novoPremio = premioDe(p)
  const anoValido = a ?? (p === premio.value.id ? ano.value : anosDoPremio(novoPremio)[0])
  const query = categoria && categoria !== 'principais' ? { categoria } : {}
  router.replace({ name: 'premios', params: { premio: p, ano: anoValido }, query })
}

/* as categorias desta edição (para os chips) e as da tela, já filtradas */
const categoriasDaEdicao = computed(() => (edicao.value?.categorias || [])
  .map((c) => categoriaDe(premio.value, c.chave)).filter(Boolean))
const temOutras = computed(() => categoriasDaEdicao.value.some((c) => !c.principal))
const naTela = computed(() => categoriasParaTela(edicao.value, premio.value, filtro.value))

const comConta = computed(() => Boolean(conta.usuario) && historico.itens.length > 0)
// o bolão do Oscar do ano em jogo (views/BolaoView.vue): o chamado no topo, para quem tem acesso
const bolao = computed(() => {
  if (premio.value.id !== 'oscar' || ano.value !== anoDoOscar() || !conta.acesso) return null
  const situacao = situacaoDoBolao(ano.value)
  return situacao ? { para: `/bolao/${ano.value}`, texto: situacao === 'fechado' ? 'Ver o placar do bolão' : 'Fazer o bolão' } : null
})
const visto = (obra) => Boolean(obra?.chave) && historico.jaAssistiu(obra.chave)
const dublado = (obra) => Boolean(obra?.chave) && obrasDubladas.tem(obra)
const progresso = computed(() => progressoDosIndicados(categoriasParaTela(edicao.value, premio.value, 'todas'), (chave) => historico.jaAssistiu(chave)))
const porcento = computed(() => (progresso.value.total ? Math.round((progresso.value.vistos / progresso.value.total) * 100) : 0))
const vistosNa = (c) => c.indicados.filter((i) => visto(i.obra)).length
const soVencedores = (c) => c.indicados.every((i) => i.venceu)

/* o topo: as premiações em abas (trocar de aba troca o endereço) e a edição no resumo */
const abasPremios = PREMIOS.map((p) => ({ id: p.id, rotulo: p.nome }))
const premioAba = computed({ get: () => premio.value.id, set: (id) => ir({ premio: id }) })
const resumo = computed(() => `${premio.value.nome} ${ano.value}${edicao.value?.numero && !premio.value.festival ? ` · ${edicao.value.numero}ª edição` : ''}`)
const descricao = computed(() => (premio.value.festival
  ? `Os premiados do Festival de ${premio.value.nome}, com onde assistir no Brasil e quais têm dublagem no app.`
  : 'Os indicados e os vencedores de cada categoria, com onde assistir no Brasil e quais têm dublagem no app.'))
// 6 por linha no computador, como as outras grades (sempre no Padrão)
const { estilo: colunas } = useColunasGrade({ densidadeFixa: () => 'padrao' })
</script>

<template>
  <TopoPagina titulo="Premiações" :resumo="resumo" :descricao="descricao">
    <template #direita><Abas v-model="premioAba" :abas="abasPremios" rotulo="Premiação" direita /></template>
  </TopoPagina>

  <!-- as categorias à esquerda (rolam de lado se não couberem); o ano à direita -->
  <BarraFiltros>
    <template v-if="edicao && categoriasDaEdicao.length > 1">
      <button class="chip claro" :class="{ ativo: filtro === 'principais' }" type="button" :aria-pressed="filtro === 'principais'" @click="ir({ categoria: 'principais' })">Principais</button>
      <button v-if="temOutras" class="chip claro" :class="{ ativo: filtro === 'todas' }" type="button" :aria-pressed="filtro === 'todas'" @click="ir({ categoria: 'todas' })">Todas</button>
      <button
        v-for="c in categoriasDaEdicao" :key="c.chave" class="chip claro" :class="{ ativo: filtro === c.chave }" type="button"
        :aria-pressed="filtro === c.chave" @click="ir({ categoria: c.chave })"
      >{{ c.nome }}</button>
    </template>
    <template #direita>
      <label class="escolha-ano d-flex align-center gap-sx radius-pilula">
        <span class="txt-color-muted">Ano</span>
        <select :value="ano" aria-label="Ano da premiação" @change="ir({ ano: Number($event.target.value) })">
          <option v-for="a in anos" :key="a" :value="a">{{ a }}</option>
        </select>
      </label>
    </template>
  </BarraFiltros>

  <div class="premios m-b-default">
    <RouterLink v-if="bolao" :to="bolao.para" class="chamada-bolao d-flex align-center gap-default p-default radius-default m-b-md">
      <span class="emoji" aria-hidden="true">🏆</span>
      <span class="d-grid">
        <strong>Bolão do Oscar {{ ano }}</strong>
        <small class="txt-color-muted">Palpite em cada categoria e jogue com os amigos.</small>
      </span>
      <span class="btn primary radius-md smaller m-l-auto">{{ bolao.texto }}</span>
    </RouterLink>

    <section v-if="edicao && comConta && progresso.total" class="progresso radius-default p-default" aria-label="Seu progresso">
      <p class="m-0"><strong class="txt-color-primary">{{ progresso.vistos }}</strong> de {{ progresso.total }} indicados vistos</p>
      <div class="barra-progresso grossa indicados-barra m-t-sx" role="progressbar" :aria-valuenow="porcento" aria-valuemin="0" aria-valuemax="100">
        <span :style="{ width: `${porcento}%` }"></span>
      </div>
    </section>

    <div v-if="carregando" class="grade-colunas" :style="colunas" aria-busy="true">
      <div v-for="n in 12" :key="n" class="esqueleto radius-default esq-capa"></div>
    </div>

    <template v-else-if="naTela.length">
      <section v-for="c in naTela" :key="c.chave" class="categoria" :aria-labelledby="`cat-${c.chave}`">
        <header class="d-flex align-center gap-sx m-b-default">
          <h3 :id="`cat-${c.chave}`" class="m-0">{{ c.nome }}</h3>
          <span v-if="comConta" class="contagem txt-color-muted">{{ vistosNa(c) }}/{{ c.indicados.length }}</span>
          <span v-else-if="soVencedores(c)" class="contagem txt-color-muted">{{ c.indicados.length > 1 ? 'vencedores' : 'vencedor' }}</span>
        </header>
        <div class="grade-colunas" :style="colunas">
          <ItemIndicado
            v-for="(i, n) in c.indicados" :key="`${c.chave}-${n}`"
            :obra="i.obra" :pessoa="i.pessoa || ''" :foto="i.foto || ''" :venceu="i.venceu && !soVencedores(c)" :visto="visto(i.obra)" :dublado="dublado(i.obra)"
          />
        </div>
      </section>
      <p v-if="edicao?.fonte" class="fonte txt-color-muted txt-align-center m-t-md">
        Fonte: <a :href="edicao.fonte" target="_blank" rel="noopener">Wikipédia (em inglês)</a> · títulos e onde assistir: TMDB
      </p>
    </template>

    <p v-else class="vazio txt-color-muted txt-align-center m-t-md">
      {{ falhou ? 'Não foi possível carregar agora. Tente de novo daqui a pouco.' : `Ainda não há indicados de ${premio.nome} ${ano}.` }}
    </p>
  </div>
</template>

<style scoped>
.premios { width: min(var(--largura-conteudo), calc(100% - 2 * var(--margem-lateral))); margin-inline: auto; }
/* o ano, no mesmo formato do "Ordenar" das outras barras */
.escolha-ano {
  min-height: 40px; padding: 0 8px 0 16px; border: 1px solid rgba(var(--cream-rgb), 0.14); background: rgba(var(--cream-rgb), 0.04);
  font-family: var(--ui); font-size: 12px;
}
.escolha-ano select { border: 0; background: transparent; color: var(--cream); font: inherit; font-weight: 700; padding: 8px; cursor: pointer; }
.escolha-ano select option { background: var(--ink-2); }
.chamada-bolao { border: 1px solid rgba(var(--gold-rgb), 0.45); background: rgba(var(--gold-rgb), 0.08); color: inherit; text-decoration: none; }
.chamada-bolao .emoji { font-size: 24px; }
.chamada-bolao small { font-size: 13px; }
.progresso { margin-bottom: 24px; background: rgba(var(--cream-rgb), 0.04); border: 1px solid rgba(var(--cream-rgb), 0.1); font-size: 14px; }
.indicados-barra { --barra-transicao: width 0.4s; }
.categoria + .categoria { margin-top: 40px; }
.categoria h3 { font-family: var(--display); font-size: 20px; font-weight: 600; }
.contagem { font-size: 12px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; white-space: nowrap; }
.esq-capa { aspect-ratio: 2 / 3; }
.fonte { font-size: 12px; }
.fonte a { color: inherit; }
.vazio { font-size: 14px; }
</style>
