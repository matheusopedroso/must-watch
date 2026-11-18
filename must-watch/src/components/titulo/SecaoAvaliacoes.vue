<script setup>
/*
 * Avaliações como seção (no fim da aba Detalhes do título e do episódio):
 *   cabeçalho   "Avaliações", quantas, a média em estrelas (★ 4,1 de 5) e a da dublagem
 *   caixa       avaliar ali mesmo, sem modal: components/avaliacoes/CaixaAvaliacao.vue. O "Avaliar"
 *               do topo da página pede a caixa (composables/useMinhaAvaliacao.js → pedirAvaliacao)
 *   lista       Relevantes (a sua, as com comentário, as só com nota) | Recentes; 5 de início e
 *               "Ver mais" de 10 em 10. Cada uma: components/avaliacoes/ItemAvaliacao.vue
 * Só busca quando a seção chega perto da tela (1 leitura, guardada 10 min pela store). Visitante
 * (página aberta) não vê a seção: as avaliações têm nome e foto de quem avaliou e ficam só para
 * quem está no beta. As regras da lista: utils/listaAvaliacoes.js; a da dublagem: utils/notaDublagem.js.
 */
import Carregando from '@/components/Carregando.vue'
import { computed, ref, watch } from 'vue'
import { useIntersectionObserver } from '@vueuse/core'
import { useAvaliacoesStore } from '@/stores/avaliacoes'
import { useContaStore } from '@/stores/conta'
import { useUiStore } from '@/stores/ui'
import IconeApp from '@/components/IconeApp.vue'
import NotaEstrela from '@/components/NotaEstrela.vue'
import CaixaAvaliacao from '@/components/avaliacoes/CaixaAvaliacao.vue'
import ItemAvaliacao from '@/components/avaliacoes/ItemAvaliacao.vue'
import { aoPedirAvaliacao } from '@/composables/useMinhaAvaliacao'
import { mediaComVirgula, mediaDaDublagem } from '@/utils/notaDublagem'
import { AVALIACOES_A_MAIS, AVALIACOES_POR_VEZ, MODOS_AVALIACOES, ordenarAvaliacoes } from '@/utils/listaAvaliacoes'

const props = defineProps({
  chave: { type: String, required: true },
  titulo: { type: String, default: '' },
  rotulo: { type: String, default: 'título' }, // "filme", "série", "episódio"
})

const avaliacoes = useAvaliacoesStore()
const conta = useContaStore()
const ui = useUiStore()
const secao = ref(null)
const caixa = ref(null)
const carregada = ref(false)
const carregando = ref(false)
const modo = ref('relevantes')
const limite = ref(AVALIACOES_POR_VEZ)
const moderando = ref(null) // id da que está salvando

const ehAdmin = computed(() => Boolean(conta.usuario?.admin))
// a store só traz as ocultas para o admin (ele as vê apagadas, para poder mostrar de novo)
const todas = computed(() => avaliacoes.publicasPara(props.chave))
const visiveis = computed(() => todas.value.filter((a) => !a.oculto))
const media = computed(() => {
  const notas = visiveis.value.map((a) => Number(a.nota)).filter(Number.isFinite)
  // a nota fica de 0 a 10 no banco: a média sai em estrelas (de 5)
  return notas.length ? notas.reduce((s, n) => s + n, 0) / notas.length / 2 : null
})
const dublagem = computed(() => mediaDaDublagem(visiveis.value))
const ordenadas = computed(() => ordenarAvaliacoes(todas.value, modo.value))
const mostradas = computed(() => ordenadas.value.slice(0, limite.value))
const restantes = computed(() => Math.max(0, ordenadas.value.length - limite.value))

async function carregar() {
  if (carregada.value || !props.chave) return
  carregada.value = true
  carregando.value = true
  try { await avaliacoes.carregarPublicas(props.chave) } catch { /* segue com o que houver */ } finally { carregando.value = false }
}
useIntersectionObserver(secao, ([e]) => { if (e?.isIntersecting) carregar() }, { rootMargin: '400px 0px' })
watch(() => props.chave, () => { carregada.value = false; limite.value = AVALIACOES_POR_VEZ; modo.value = 'relevantes' })
watch(modo, () => { limite.value = AVALIACOES_POR_VEZ })
// o "Avaliar" do topo da página: abre a caixa e rola até ela
aoPedirAvaliacao(() => caixa.value?.abrir())

async function moderar(item) {
  if (!ehAdmin.value || moderando.value) return
  moderando.value = item.id
  try {
    const ocultar = !item.oculto
    const ok = await avaliacoes.moderar(props.chave, item.userId, ocultar)
    ui.avisar(ok ? (ocultar ? 'Comentário ocultado ✓' : 'Comentário restaurado ✓') : 'Não foi possível moderar este comentário')
  } finally {
    moderando.value = null
  }
}
</script>

<template>
  <section v-if="conta.acesso" ref="secao" class="secao-avaliacoes m-t-md p-t-sm" aria-labelledby="avaliacoes-titulo">
    <header class="d-flex align-end justify-between flex-wrap gap-default m-b-default">
      <h2 id="avaliacoes-titulo" class="titulo-secao d-flex align-center gap-sx">
        Avaliações<span v-if="visiveis.length" class="contagem">{{ visiveis.length }}</span>
      </h2>
      <p v-if="media !== null" class="resumo d-flex align-center flex-wrap gap-default">
        <NotaEstrela class="media" title="Média das notas, de 5 estrelas">{{ mediaComVirgula(media) }}</NotaEstrela>
        <span v-if="dublagem.media !== null" class="d-inline-flex align-center gap-sx" :title="`${dublagem.total} ${dublagem.total === 1 ? 'nota' : 'notas'} da dublagem, de 5 estrelas`">
          <IconeApp nome="microfone" class="icone-dublagem" />Dublagem <b class="media">{{ mediaComVirgula(dublagem.media) }}</b>
        </span>
      </p>
    </header>

    <CaixaAvaliacao ref="caixa" :chave="chave" :rotulo="rotulo" />

    <template v-if="todas.length">
      <div v-if="todas.length > 1" class="d-flex m-t-sm">
        <div class="segmentos" role="radiogroup" aria-label="Ordem das avaliações">
          <button
            v-for="m in MODOS_AVALIACOES"
            :key="m.id"
            type="button"
            class="segmento"
            :class="{ ativa: modo === m.id }"
            role="radio"
            :aria-checked="modo === m.id"
            @click="modo = m.id"
          >{{ m.rotulo }}</button>
        </div>
      </div>

      <div class="lista m-t-sx">
        <ItemAvaliacao
          v-for="a in mostradas"
          :key="a.id"
          :avaliacao="a"
          :admin="ehAdmin"
          :moderando="moderando === a.id"
          @editar="caixa?.abrir()"
          @moderar="moderar"
        />
      </div>

      <button v-if="restantes" class="pilula m-t-sx" type="button" @click="limite += AVALIACOES_A_MAIS">
        Ver mais avaliações ({{ restantes }})
      </button>
    </template>
    <Carregando v-else-if="carregando" texto="Carregando avaliações…" />
    <p v-else-if="carregada" class="vazio m-t-default">Ainda ninguém avaliou {{ rotulo === 'série' ? 'esta' : 'este' }} {{ rotulo }}. Seja o primeiro.</p>
  </section>
</template>

<style scoped>
.secao-avaliacoes { border-top: 1px solid rgba(var(--cream-rgb), 0.09); }
.contagem { color: var(--muted); font-family: var(--ui); font-size: 0.875rem; font-weight: 600; }
.resumo { margin: 0; color: var(--muted); font-family: var(--ui); font-size: 0.8125rem; }
.media { color: var(--gold); font-weight: 800; }
.icone-dublagem { width: 16px; height: 16px; flex: 0 0 auto; stroke: var(--gold); stroke-width: 1.8; }

.vazio { color: var(--muted); font-size: 0.8125rem; }
</style>
