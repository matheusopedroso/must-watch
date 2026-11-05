<script setup>
/*
 * O progresso no banner (série ou temporada), numa linha: a barra fina e "29/218 episódios · 13%"
 * ao lado; quanto falta e o ritmo vão na dica (`dica`) e, se vier `falta`, numa linha discreta embaixo. Embaixo, o que vier no slot (ex.: as suas
 * reações na temporada) e o próximo episódio, se já tiver data. Sem nada visto e sem próximo, some.
 * Estilo global (assets/components/_hero-banner.scss): é o mesmo nas páginas de título e temporada.
 */
import { computed } from 'vue'
import { codigoEpisodio, rotuloEstreia } from '@/utils/midia'

const props = defineProps({
  vistos: { type: Number, default: 0 }, // o número animado
  total: { type: Number, default: 0 },
  pct: { type: Number, default: 0 }, // o real (barra e leitor de tela)
  pctAnimado: { type: Number, default: 0 },
  dica: { type: String, default: '' },
  falta: { type: String, default: '' }, // "Faltam 14 episódios · ~10h · no seu ritmo, ~5 semanas"
  proximo: { type: Object, default: null }, // { temporada, episodio, data }
  rotulo: { type: String, default: 'Progresso na série' },
  unidade: { type: String, default: 'episódios' }, // "29/218 episódios"; a franquia: "3/8 filmes"
  completo: { type: String, default: 'Em dia ✓' }, // o texto dos 100% (o especial: "Viu todos ✓")
})
const temVistos = computed(() => props.vistos > 0 || props.pct > 0)
</script>

<template>
  <div v-if="temVistos || proximo?.data || $slots.default" class="banner-progresso" :title="dica || undefined">
    <div v-if="temVistos" class="banner-progresso-linha d-flex align-center gap-default">
      <div class="barra-progresso banner-barra" role="progressbar" :aria-valuenow="pct" aria-valuemin="0" aria-valuemax="100" :aria-label="rotulo">
        <span :style="{ width: `${pct}%` }" />
      </div>
      <span class="banner-progresso-texto">
        {{ vistos }}/{{ total }} {{ unidade }} ·
        <strong>{{ pct === 100 ? completo : `${pctAnimado}%` }}</strong>
      </span>
    </div>
    <p v-if="temVistos && falta" class="banner-falta">{{ falta }}</p>
    <slot />
    <p v-if="proximo?.data" class="banner-agenda">
      Próximo: <b>{{ codigoEpisodio(proximo) }}</b> · <b class="banner-data">{{ rotuloEstreia(proximo.data) }}</b>
    </p>
  </div>
</template>
