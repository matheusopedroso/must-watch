<script setup>
/*
  Chip "Só nos meus streamings" (Início, Descobrir, Sessão): só LIGA e DESLIGA o filtro.
  Quais serviços a pessoa assina se escolhe em Ajustes → Meus streamings; sem nenhum marcado,
  tocar aqui leva direto para lá.
  - Desligado: só o ícone.
  - Ligado: logos dos serviços marcados encavalados (no máximo 5) e um selo com o total por cima.
*/
import { ref, computed, watch } from 'vue'
import { useRouter } from 'vue-router'
import { listaProvedores, imagem } from '@/services/tmdb'
import { useConfigStore } from '@/stores/config'
import { useUiStore } from '@/stores/ui'

const router = useRouter()
const config = useConfigStore()
const ui = useUiStore()
const MAX_LOGOS = 5

const selecionados = computed(() => config.filtros.streamingSelecionados || [])
const ids = computed(() => (config.filtros.streamingAtivo ? selecionados.value : []))
const ligado = computed(() => ids.value.length > 0)

function clicar() {
  if (!selecionados.value.length) {
    router.push({ name: 'ajustes', query: { aba: 'conteudo', abrir: 'streamings' } })
    return
  }
  config.filtros.streamingAtivo = !config.filtros.streamingAtivo
  ui.avisar(config.filtros.streamingAtivo ? 'Só nos seus streamings ✓' : 'Mostrando todos os streamings')
}

/* id → logo, a partir das listas de filmes e séries (ficam em cache no serviço) */
const logos = ref(new Map())
async function carregarLogos() {
  if (!ligado.value || ids.value.every((id) => logos.value.has(id))) return
  const [filmes, series] = await Promise.all([listaProvedores('filme'), listaProvedores('serie')])
  const mapa = new Map()
  for (const p of [...filmes, ...series]) if (p.logo && !mapa.has(p.id)) mapa.set(p.id, { logo: p.logo, nome: p.nome })
  logos.value = mapa
}
watch(ids, carregarLogos, { immediate: true })

const visiveis = computed(() =>
  ids.value
    .map((id) => ({ id, ...logos.value.get(id) }))
    .filter((p) => p.logo)
    .slice(0, MAX_LOGOS),
)
const rotulo = computed(() => {
  if (!selecionados.value.length) return 'Meus streamings: escolher em Ajustes'
  return ligado.value
    ? `Só nos meus streamings (${ids.value.length}): tocar desliga`
    : 'Só nos meus streamings: tocar liga'
})
</script>

<template>
  <button
    class="botao-streamings"
    :class="{ ligado }"
    :aria-label="rotulo"
    :aria-pressed="ligado"
    :title="rotulo"
    @click="clicar"
  >
    <span v-if="ligado && visiveis.length" class="pilha">
      <img
        v-for="(p, i) in visiveis"
        :key="p.id"
        :src="imagem(p.logo, 'p')"
        :alt="p.nome"
        :style="{ zIndex: MAX_LOGOS - i }"
      />
    </span>
    <svg v-else viewBox="0 0 24 24" aria-hidden="true">
      <rect x="3" y="4" width="18" height="13" rx="2" />
      <path d="M8 21h8M12 17v4" />
    </svg>
    <span v-if="ligado" class="total">{{ ids.length }}</span>
  </button>
</template>

<style scoped>
.botao-streamings {
  position: relative;
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 32px;
  height: 32px;
padding: 0 8px;
  border-radius: 999px;
  border: 1px solid rgba(244, 237, 224, 0.12);
  background: rgba(244, 237, 224, 0.025);
  color: var(--muted);
  cursor: pointer;
  transition: border-color 0.15s, color 0.15s, background 0.15s;
}
.botao-streamings:hover {
  color: var(--cream);
  border-color: rgba(244, 237, 224, 0.3);
}
.botao-streamings.ligado {
  border-color: rgba(var(--gold-rgb), 0.55);
  background: rgba(var(--gold-rgb), 0.08);
}
svg {
  width: 16px;
  height: 16px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
}
/* logos encavalados: cada um avança por cima do anterior */
.pilha {
  display: flex;
  align-items: center;
}
.pilha img {
  position: relative;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  object-fit: cover;
  background: var(--ink-2);
  box-shadow: 0 0 0 2px var(--ink);
}
.pilha img + img {
margin-left: -4px;
}
/* no celular, mostra só os 2 primeiros logos para não estourar o layout */
@media (max-width: 600px) {
  .pilha img:nth-child(n + 3) {
    display: none;
  }
}

/* selo com o total, por cima do botão */
.total {
  position: absolute;
top: -8px;
right: -4px;
  z-index: 10;
  min-width: 18px;
  height: 18px;
padding: 0 8px;
  border-radius: 999px;
  display: grid;
  place-items: center;
  background: var(--gold);
  color: var(--sobre-destaque);
  font-family: var(--ui);
font-size: 12px;
  font-weight: 800;
  line-height: 1;
  box-shadow: 0 0 0 2px var(--ink);
}
</style>
