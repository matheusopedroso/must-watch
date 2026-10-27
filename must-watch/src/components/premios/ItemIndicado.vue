<script setup>
/*
 * Um indicado na tela Indicados (views/PremiosView.vue): o pôster (ou a foto da pessoa, nas
 * categorias de atuação e direção) com os selos (venceu, já vi,
 * dublado), a pessoa (atuação, direção) e a obra, e onde assistir no Brasil (até 3 logos).
 * Obra sem TMDB (raro: curta, documentário sem cadastro) aparece só com o nome, sem link.
 */
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import IconeApp from '@/components/IconeApp.vue'
import { imagem } from '@/services/tmdb/imagens'

const props = defineProps({
  obra: { type: Object, required: true },
  pessoa: { type: String, default: '' },
  foto: { type: String, default: '' }, // profile_path do TMDB: no lugar do pôster
  venceu: { type: Boolean, default: false },
  visto: { type: Boolean, default: false },
  dublado: { type: Boolean, default: false },
})

const destino = computed(() => (props.obra.chave ? { name: 'detalhes', params: { tipo: props.obra.tipo, id: props.obra.id } } : null))
const logos = computed(() => (props.obra.onde || []).slice(0, 3))
const rotulo = computed(() => [props.venceu ? 'Vencedor' : 'Indicado', props.pessoa, props.obra.titulo].filter(Boolean).join(': '))
</script>

<template>
  <component :is="destino ? RouterLink : 'div'" :to="destino || undefined" class="indicado d-flex d-flex-col gap-sx" :class="{ venceu }" :aria-label="rotulo">
    <div class="capa radius-default">
      <img v-if="foto" :src="imagem(foto, 'c')" :alt="`Foto de ${pessoa}`" loading="lazy" decoding="async" />
      <img v-else-if="obra.poster" :src="imagem(obra.poster, 'c')" :alt="`Pôster de ${obra.titulo}`" loading="lazy" decoding="async" />
      <div v-else class="sem-poster d-flex flex-center p-sx txt-align-center">{{ obra.titulo }}</div>
      <span v-if="venceu" class="selo vencedor d-flex align-center gap-sx"><IconeApp nome="trofeu" />Venceu</span>
      <span v-if="visto" class="selo visto d-flex align-center" title="Você já viu" role="img" aria-label="Você já viu"><IconeApp nome="visto" /></span>
      <span v-if="dublado" class="selo dublado d-flex align-center" title="Dublado no app" role="img" aria-label="Dublado"><IconeApp nome="microfone" /></span>
    </div>
    <div class="texto">
      <p v-if="pessoa" class="pessoa txt-weight-bold">{{ pessoa }}</p>
      <p class="obra" :class="{ 'txt-color-muted': pessoa }">{{ obra.titulo }}<span v-if="obra.ano" class="txt-color-muted"> · {{ obra.ano }}</span></p>
    </div>
    <div v-if="logos.length" class="onde d-flex gap-sx" :aria-label="`Onde assistir: ${logos.map((l) => l.nome).join(', ')}`">
      <img v-for="l in logos" :key="l.id" :src="imagem(l.logo, 'p')" :alt="l.nome" :title="l.nome" class="logo radius-sx" loading="lazy" />
    </div>
  </component>
</template>

<style scoped>
.indicado { color: inherit; text-decoration: none; min-width: 0; }
.capa { position: relative; aspect-ratio: 2 / 3; overflow: hidden; background: rgba(var(--cream-rgb), 0.05); }
.capa img { width: 100%; height: 100%; object-fit: cover; display: block; transition: transform 0.25s; }
.indicado:hover .capa img { transform: scale(1.03); }
.venceu .capa { box-shadow: 0 0 0 2px var(--gold); }
.sem-poster { height: 100%; font-family: var(--display); font-size: 14px; color: var(--muted); }
.selo {
  position: absolute;
  background: rgba(var(--ink-rgb), 0.72);
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
  font-size: 11px;
  font-weight: 700;
  padding: 4px 8px;
  border-radius: 8px;
  line-height: 1.4;
}
.selo svg { width: 14px; height: 14px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.vencedor { top: 8px; left: 8px; color: var(--sobre-destaque); background: var(--gold); }
.visto { top: 8px; right: 8px; color: var(--teal); }
.dublado { bottom: 8px; right: 8px; color: var(--gold); border: 1px solid rgba(var(--gold-rgb), 0.45); }
.texto p { margin: 0; font-size: 13px; line-height: 1.35; overflow-wrap: anywhere; }
.obra { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.logo { width: 24px; height: 24px; object-fit: cover; }
</style>
