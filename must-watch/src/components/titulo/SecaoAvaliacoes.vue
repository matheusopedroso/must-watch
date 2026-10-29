<script setup>
/*
 * Avaliações como seção (no fim da aba Detalhes do título e do episódio):
 *   cabeçalho   "Avaliações", quantas, a média (★ 8,4) e a da dublagem (1 a 5, de quem deu)
 *   caixa       a sua foto e "O que você achou do filme?": abre o modal de avaliar da página
 *               (@avaliar → PainelAvaliacoes). Já avaliou: a sua nota e "Editar"
 *   lista       Relevantes (a sua, as com comentário, as só com nota) | Recentes; 5 de início e
 *               "Ver mais" de 10 em 10. Cada uma: components/avaliacoes/ItemAvaliacao.vue
 * Só busca quando a seção chega perto da tela (1 leitura, guardada 10 min pela store). Visitante
 * (página aberta) não vê a seção: as avaliações têm nome e foto de quem avaliou e ficam só para
 * quem está no beta. As regras da lista: utils/listaAvaliacoes.js; a da dublagem: utils/notaDublagem.js.
 */
import { computed, ref, watch } from 'vue'
import { useIntersectionObserver } from '@vueuse/core'
import { useAvaliacoesStore } from '@/stores/avaliacoes'
import { useContaStore } from '@/stores/conta'
import { useUiStore } from '@/stores/ui'
import AvatarConta from '@/components/AvatarConta.vue'
import IconeApp from '@/components/IconeApp.vue'
import NotaEstrela from '@/components/NotaEstrela.vue'
import EstrelasDaNota from '@/components/avaliacoes/EstrelasDaNota.vue'
import ItemAvaliacao from '@/components/avaliacoes/ItemAvaliacao.vue'
import { mediaComVirgula, mediaDaDublagem } from '@/utils/notaDublagem'
import {
  AVALIACOES_A_MAIS, AVALIACOES_POR_VEZ, MODOS_AVALIACOES, ordenarAvaliacoes, perguntaDaAvaliacao,
} from '@/utils/listaAvaliacoes'

const props = defineProps({
  chave: { type: String, required: true },
  titulo: { type: String, default: '' },
  rotulo: { type: String, default: 'título' }, // "filme", "série", "episódio"
})
const emit = defineEmits(['avaliar'])

const avaliacoes = useAvaliacoesStore()
const conta = useContaStore()
const ui = useUiStore()
const secao = ref(null)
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
  return notas.length ? notas.reduce((s, n) => s + n, 0) / notas.length : null
})
const dublagem = computed(() => mediaDaDublagem(visiveis.value))
const ordenadas = computed(() => ordenarAvaliacoes(todas.value, modo.value))
const mostradas = computed(() => ordenadas.value.slice(0, limite.value))
const restantes = computed(() => Math.max(0, ordenadas.value.length - limite.value))

// a sua (a do aparelho vale antes de a lista chegar)
const minha = computed(() => avaliacoes.obter(props.chave))
const pergunta = computed(() => perguntaDaAvaliacao(props.rotulo))

async function carregar() {
  if (carregada.value || !props.chave) return
  carregada.value = true
  carregando.value = true
  try { await avaliacoes.carregarPublicas(props.chave) } catch { /* segue com o que houver */ } finally { carregando.value = false }
}
useIntersectionObserver(secao, ([e]) => { if (e?.isIntersecting) carregar() }, { rootMargin: '400px 0px' })
watch(() => props.chave, () => { carregada.value = false; limite.value = AVALIACOES_POR_VEZ; modo.value = 'relevantes' })
watch(modo, () => { limite.value = AVALIACOES_POR_VEZ })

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
        <NotaEstrela class="media" title="Média das notas, de 0 a 10">{{ mediaComVirgula(media) }}</NotaEstrela>
        <span v-if="dublagem.media !== null" class="d-inline-flex align-center gap-sx" :title="`${dublagem.total} ${dublagem.total === 1 ? 'nota' : 'notas'} da dublagem, de 1 a 5`">
          <IconeApp nome="microfone" class="icone-dublagem" />Dublagem <b class="media">{{ mediaComVirgula(dublagem.media) }}</b>
        </span>
      </p>
    </header>

    <!-- a caixa de avaliar: parece um campo, abre o modal da página -->
    <div class="caixa-avaliar d-flex align-center gap-default p-default radius-default">
      <span class="foto-conta radius-full"><AvatarConta /></span>
      <button class="campo-falso" type="button" @click="emit('avaliar')">
        <template v-if="minha">
          <span class="d-inline-flex align-center gap-sx">Sua nota <EstrelasDaNota :nota="minha.nota ?? 0" /> <b>{{ minha.nota }}/10</b></span>
          <span v-if="!minha.descricao" class="dica-texto">· conte o que achou</span>
        </template>
        <template v-else>{{ pergunta }}</template>
      </button>
      <button class="btn primary radius-md small" type="button" @click="emit('avaliar')">{{ minha ? 'Editar' : 'Avaliar' }}</button>
    </div>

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
          @editar="emit('avaliar')"
          @moderar="moderar"
        />
      </div>

      <button v-if="restantes" class="pilula m-t-sx" type="button" @click="limite += AVALIACOES_A_MAIS">
        Ver mais avaliações ({{ restantes }})
      </button>
    </template>
    <p v-else-if="carregando" class="vazio m-t-default">Carregando avaliações…</p>
    <p v-else-if="carregada" class="vazio m-t-default">Ainda ninguém avaliou {{ rotulo === 'série' ? 'esta' : 'este' }} {{ rotulo }}. Seja o primeiro.</p>
  </section>
</template>

<style scoped>
.secao-avaliacoes { border-top: 1px solid rgba(var(--cream-rgb), 0.09); }
.contagem { color: var(--muted); font-family: var(--ui); font-size: 14px; font-weight: 600; }
.resumo { margin: 0; color: var(--muted); font-family: var(--ui); font-size: 13px; }
.media { color: var(--gold); font-weight: 800; }
.icone-dublagem { width: 16px; height: 16px; flex: 0 0 auto; stroke: var(--gold); stroke-width: 1.8; }

/* a caixa: o mesmo vidro claro dos cartões, a foto da conta e o "campo" */
.caixa-avaliar { border: 1px solid rgba(var(--cream-rgb), 0.1); background: rgba(var(--cream-rgb), 0.03); }
.foto-conta { display: grid; place-items: center; flex: 0 0 auto; width: 40px; height: 40px; overflow: hidden; background: rgba(var(--cream-rgb), 0.08); }
.foto-conta :deep(svg) { width: 24px; height: 24px; }
.campo-falso {
  flex: 1 1 auto; min-width: 0; padding: 8px 0; border: 0; background: none; cursor: text; text-align: left;
  color: var(--muted); font-family: var(--ui); font-size: 14px;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.campo-falso:hover { color: var(--cream); }
.campo-falso b { color: var(--gold); }
.dica-texto { margin-left: 8px; }

.vazio { color: var(--muted); font-size: 13px; }
@media (max-width: 560px) {
  .dica-texto { display: none; }
}
</style>
