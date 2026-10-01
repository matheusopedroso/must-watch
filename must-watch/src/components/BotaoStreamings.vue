<script setup>
/*
  Botão compacto de "Meus streamings", ao lado da aba de tipo.
  - Sem filtro: só o ícone.
  - Com filtro: logos dos serviços marcados encavalados (no máximo 5)
    e um selo com o total por cima.
*/
import { ref, computed, watch } from 'vue'
import { listaProvedores, imagem } from '@/services/tmdb'
import { useConfigStore } from '@/stores/config'

const emit = defineEmits(['abrir'])
const config = useConfigStore()
const MAX_LOGOS = 5

const ids = computed(() => (config.filtros.streamingAtivo ? config.filtros.streamingSelecionados || [] : []))
const ligado = computed(() => ids.value.length > 0)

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
const rotulo = computed(() =>
  ligado.value
    ? `Meus streamings: ${ids.value.length} selecionado${ids.value.length > 1 ? 's' : ''}`
    : 'Meus streamings',
)
</script>

<template>
  <button
    class="botao-streamings"
    :class="{ ligado }"
    :aria-label="rotulo"
    :title="rotulo"
    @click="emit('abrir')"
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
  border-color: rgba(232, 184, 75, 0.55);
  background: rgba(232, 184, 75, 0.08);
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
  color: #231803;
  font-family: var(--ui);
font-size: 12px;
  font-weight: 800;
  line-height: 1;
  box-shadow: 0 0 0 2px var(--ink);
}
</style>
