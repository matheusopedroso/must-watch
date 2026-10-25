<script setup>
/*
 * Indicados e vencedores: Oscar, Globo de Ouro, BAFTA, Emmy e os festivais de Cannes, Veneza e
 * Berlim, de 2000 até hoje (utils/premiacoes.js). /premios/<premio>/<ano>, com a categoria em ?categoria=.
 *   - os dados: uma edição por vez, pronta do servidor (services/premios.js → functions/premios.js)
 *   - "você viu X de Y": do histórico que já está no aparelho (nenhuma leitura a mais)
 *   - o selo de dublado: indices/obrasDubladas (1 leitura por dia no aparelho, a mesma do Descobrir)
 *   - onde assistir: já vem no JSON da edição (streamings do Brasil)
 */
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import CabecalhoTela from '@/components/CabecalhoTela.vue'
import ItemIndicado from '@/components/premios/ItemIndicado.vue'
import { carregarEdicao } from '@/services/premios'
import { useHistoricoStore } from '@/stores/historico'
import { useContaStore } from '@/stores/conta'
import { useObrasDubladas } from '@/composables/useObrasDubladas'
import {
  PREMIOS, anosDoPremio, categoriaDe, categoriasParaTela, descricaoDaEdicao, premioDe, progressoDosIndicados, tituloDaEdicao,
} from '@/utils/premiacoes'
import { definirSeo } from '@/utils/seo'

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
const visto = (obra) => Boolean(obra?.chave) && historico.jaAssistiu(obra.chave)
const dublado = (obra) => Boolean(obra?.chave) && obrasDubladas.tem(obra)
const progresso = computed(() => progressoDosIndicados(categoriasParaTela(edicao.value, premio.value, 'todas'), (chave) => historico.jaAssistiu(chave)))
const porcento = computed(() => (progresso.value.total ? Math.round((progresso.value.vistos / progresso.value.total) * 100) : 0))
const vistosNa = (c) => c.indicados.filter((i) => visto(i.obra)).length
const soVencedores = (c) => c.indicados.every((i) => i.venceu)

const subtitulo = computed(() => (premio.value.festival ? `festival de ${premio.value.nome.toLowerCase()}` : 'indicados e vencedores'))
</script>

<template>
  <CabecalhoTela titulo="Premiações" :subtitulo="subtitulo" />

  <div class="premios m-b-default">
    <nav class="linha-chips d-flex gap-sx" aria-label="Premiação">
      <button
        v-for="p in PREMIOS" :key="p.id" class="chip" :class="{ ativo: p.id === premio.id }" type="button"
        :aria-pressed="p.id === premio.id" @click="ir({ premio: p.id })"
      >{{ p.nome }}</button>
    </nav>

    <div class="d-flex align-center justify-between gap-default flex-wrap m-t-default">
      <h2 class="titulo-edicao m-0">{{ premio.nome }} {{ ano }}<span v-if="edicao?.numero && !premio.festival" class="txt-color-muted"> · {{ edicao.numero }}ª edição</span></h2>
      <label class="escolha-ano d-flex align-center gap-sx">
        <span class="txt-color-muted">Ano</span>
        <select class="campo" :value="ano" aria-label="Ano da premiação" @change="ir({ ano: Number($event.target.value) })">
          <option v-for="a in anos" :key="a" :value="a">{{ a }}</option>
        </select>
      </label>
    </div>

    <div v-if="edicao && categoriasDaEdicao.length > 1" class="linha-chips d-flex gap-sx m-t-default" role="group" aria-label="Categorias">
      <button class="chip" :class="{ ativo: filtro === 'principais' }" type="button" :aria-pressed="filtro === 'principais'" @click="ir({ categoria: 'principais' })">Principais</button>
      <button v-if="temOutras" class="chip" :class="{ ativo: filtro === 'todas' }" type="button" :aria-pressed="filtro === 'todas'" @click="ir({ categoria: 'todas' })">Todas</button>
      <button
        v-for="c in categoriasDaEdicao" :key="c.chave" class="chip" :class="{ ativo: filtro === c.chave }" type="button"
        :aria-pressed="filtro === c.chave" @click="ir({ categoria: c.chave })"
      >{{ c.nome }}</button>
    </div>

    <section v-if="edicao && comConta && progresso.total" class="progresso radius-default p-default m-t-default" aria-label="Seu progresso">
      <p class="m-0"><strong class="txt-color-primary">{{ progresso.vistos }}</strong> de {{ progresso.total }} indicados vistos</p>
      <div class="barra radius-pilula m-t-sx" role="progressbar" :aria-valuenow="porcento" aria-valuemin="0" aria-valuemax="100">
        <span class="radius-pilula" :style="{ width: `${porcento}%` }"></span>
      </div>
    </section>

    <div v-if="carregando" class="grade d-grid gap-default m-t-md" aria-busy="true">
      <div v-for="n in 10" :key="n" class="esqueleto radius-default esq-capa"></div>
    </div>

    <template v-else-if="naTela.length">
      <section v-for="c in naTela" :key="c.chave" class="categoria m-t-md" :aria-labelledby="`cat-${c.chave}`">
        <header class="d-flex align-center justify-between gap-sx m-b-default">
          <h3 :id="`cat-${c.chave}`" class="m-0">{{ c.nome }}</h3>
          <span v-if="comConta" class="contagem txt-color-muted">{{ vistosNa(c) }}/{{ c.indicados.length }}</span>
          <span v-else-if="soVencedores(c)" class="contagem txt-color-muted">{{ c.indicados.length > 1 ? 'vencedores' : 'vencedor' }}</span>
        </header>
        <div class="grade d-grid gap-default">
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
/* no computador os chips quebram em linhas (sem barra de rolagem, os que passavam da borda
   ficavam fora de alcance); no celular rolam de lado, com a borda sumindo para avisar que tem mais */
.linha-chips { flex-wrap: wrap; }
.titulo-edicao { font-family: var(--display); font-size: 24px; font-weight: 600; }
.escolha-ano { font-size: 12px; letter-spacing: 0.08em; text-transform: uppercase; }
.escolha-ano .campo { width: auto; padding: 8px 16px; font-size: 16px; }
.progresso { background: rgba(244, 237, 224, 0.04); border: 1px solid rgba(244, 237, 224, 0.1); font-size: 14px; }
.barra { height: 8px; background: rgba(244, 237, 224, 0.08); overflow: hidden; }
.barra span { display: block; height: 100%; background: var(--gold); transition: width 0.4s; }
.categoria h3 { font-family: var(--display); font-size: 18px; font-weight: 600; }
.contagem { font-size: 12px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; white-space: nowrap; }
.grade { grid-template-columns: repeat(auto-fill, minmax(128px, 1fr)); }
.esq-capa { aspect-ratio: 2 / 3; }
.fonte { font-size: 12px; }
.fonte a { color: inherit; }
.vazio { font-size: 14px; }
@media (max-width: 560px) {
  .linha-chips {
    flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none;
    width: calc(100% + 16px); padding: 0 32px 4px 0;
    mask-image: linear-gradient(to right, #000 calc(100% - 32px), transparent);
  }
  .linha-chips::-webkit-scrollbar { display: none; }
  .grade { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
}
</style>
