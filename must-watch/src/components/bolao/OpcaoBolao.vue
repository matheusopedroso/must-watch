<script setup>
/*
 * Um indicado no Bolão do Oscar (components/bolao/CategoriaBolao.vue): a capa (a foto da pessoa nas
 * categorias de atuação e direção, senão o pôster), a pessoa e a obra. Tocar escolhe (de novo,
 * desmarca). Depois da cerimônia: o selo de quem venceu, e o seu palpite marcado como acerto ou erro.
 */
import { computed } from 'vue'
import IconeApp from '@/components/IconeApp.vue'
import { imagem } from '@/services/tmdb/imagens'

const props = defineProps({
  indicado: { type: Object, required: true }, // { id, obra, pessoa, foto, venceu } (utils/bolao.js → categoriasDoBolao)
  escolhido: { type: Boolean, default: false },
  fechado: { type: Boolean, default: false }, // depois da cerimônia: só mostra
  apurada: { type: Boolean, default: false }, // a categoria já tem vencedor
})
defineEmits(['escolher'])

const obra = computed(() => props.indicado.obra || {})
const acertou = computed(() => props.apurada && props.escolhido && props.indicado.venceu)
const errou = computed(() => props.apurada && props.escolhido && !props.indicado.venceu)
const rotulo = computed(() => [props.indicado.pessoa, obra.value.titulo].filter(Boolean).join(', '))
</script>

<template>
  <button
    class="opcao d-flex d-flex-col gap-sx"
    :class="{ escolhido, venceu: apurada && indicado.venceu, acertou, errou }"
    type="button"
    :disabled="fechado"
    :aria-pressed="escolhido"
    :aria-label="`${rotulo}${escolhido ? ' (seu palpite)' : ''}${apurada && indicado.venceu ? ' — venceu' : ''}`"
    @click="$emit('escolher', indicado.id)"
  >
    <span class="capa position-relative overflow-hidden radius-default d-block">
      <img v-if="indicado.foto" referrerpolicy="no-referrer" :src="imagem(indicado.foto, 'c')" alt="" loading="lazy" decoding="async" />
      <img v-else-if="obra.poster" :src="imagem(obra.poster, 'c')" alt="" loading="lazy" decoding="async" />
      <span v-else class="sem-poster d-flex flex-center p-sx txt-align-center">{{ obra.titulo }}</span>
      <span v-if="apurada && indicado.venceu" class="selo vencedor d-flex align-center gap-sx radius-sx"><IconeApp nome="trofeu" />Venceu</span>
      <span v-if="escolhido" class="marca flex-center radius-full" aria-hidden="true">
        <IconeApp :nome="errou ? 'fechar' : 'visto'" />
      </span>
    </span>
    <span class="texto d-grid">
      <strong v-if="indicado.pessoa" class="pessoa">{{ indicado.pessoa }}</strong>
      <span class="obra" :class="{ 'txt-color-muted': indicado.pessoa }">{{ obra.titulo }}</span>
    </span>
  </button>
</template>

<style scoped>
.opcao { min-width: 0; padding: 0; border: 0; background: none; color: inherit; font: inherit; text-align: left; cursor: pointer; }
.opcao:disabled { cursor: default; }
.capa { aspect-ratio: 2 / 3; background: rgba(var(--cream-rgb), 0.05); box-shadow: 0 0 0 1px rgba(var(--cream-rgb), 0.08); transition: box-shadow 0.15s, transform 0.15s; }
.capa img { display: block; width: 100%; height: 100%; object-fit: cover; }
.opcao:not(:disabled):hover .capa { transform: translateY(-2px); }
.opcao:focus-visible { outline: none; }
.opcao:focus-visible .capa { box-shadow: 0 0 0 2px var(--cream); }
/* o seu palpite: contorno no destaque; depois da cerimônia, teal no acerto e apagado no erro */
.escolhido .capa { box-shadow: 0 0 0 3px var(--selecao); }
.acertou .capa { box-shadow: 0 0 0 3px var(--teal); }
.errou .capa { box-shadow: 0 0 0 3px rgba(var(--cream-rgb), 0.3); }
.errou .capa img { filter: grayscale(0.7) brightness(0.7); }
.sem-poster { height: 100%; color: var(--muted); font-family: var(--display); font-size: 0.875rem; }
.selo { position: absolute; top: 8px; left: 8px; padding: 4px 8px; background: var(--gold); color: var(--sobre-destaque); font-size: var(--texto-min); font-weight: 800; line-height: 1.2; }
.selo svg { width: 14px; height: 14px; }
.marca { position: absolute; right: 8px; bottom: 8px; width: 32px; height: 32px; background: var(--gold); color: var(--sobre-destaque); }
.acertou .marca { background: var(--teal); color: var(--sobre-teal); }
.errou .marca { background: rgba(var(--ink-rgb), 0.8); color: var(--cream); }
.marca svg { width: 16px; height: 16px; }
.texto { gap: 4px; font-size: 0.8125rem; line-height: 1.35; }
.pessoa { overflow-wrap: anywhere; }
.obra { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
</style>
