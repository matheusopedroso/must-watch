<script setup>
/*
 * Quem não tem foto: as iniciais sobre a cor da pessoa e, no retrato, a onda da voz dela — um
 * desenho de barras tirado do nome (utils/avatarVoz.js). Ocupa o quadro de quem chama (posição
 * absoluta, inset 0): é só pôr dentro do lugar da foto, no v-else da <img>.
 *
 *   <AvatarVoz :nome="d.nome" />                 retrato (cartões de dubladores): iniciais + onda
 *   <AvatarVoz :nome="d.nome" redondo />         foto redonda pequena: só as iniciais
 *
 * As iniciais acompanham o tamanho do quadro (container query), do avatar de 40px ao cartão grande.
 */
import { computed } from 'vue'
import { iniciaisDe, matizDe, ondaDaVoz } from '@/utils/avatarVoz'

const props = defineProps({
  nome: { type: String, default: '' },
  redondo: { type: Boolean, default: false }, // foto redonda pequena: sem a onda
})

const iniciais = computed(() => iniciaisDe(props.nome))
const estilo = computed(() => ({ '--matiz': matizDe(props.nome) }))
const BARRAS = 28
const onda = computed(() => (props.redondo ? [] : ondaDaVoz(props.nome, BARRAS)))
</script>

<template>
  <span class="avatar-voz" :class="{ redondo }" :style="estilo" aria-hidden="true">
    <span class="iniciais">{{ iniciais }}</span>
    <svg aria-hidden="true" v-if="onda.length" class="onda" :viewBox="`0 0 ${BARRAS * 4} 40`" preserveAspectRatio="none">
      <rect v-for="(a, i) in onda" :key="i" :x="i * 4 + 1" :y="20 - a * 20" width="2" :height="a * 40" rx="1" />
    </svg>
  </span>
</template>

<style scoped>
.avatar-voz {
  position: absolute; inset: 0; container-type: inline-size; display: grid; place-items: center;
  overflow: hidden; border-radius: inherit;
  background:
    radial-gradient(circle at 30% 18%, hsl(var(--matiz) 55% 46% / 0.55), transparent 58%),
    linear-gradient(165deg, hsl(var(--matiz) 40% 28%) 0%, hsl(var(--matiz) 34% 13%) 72%, rgb(var(--ink-rgb)) 100%);
}
.iniciais {
  margin-bottom: 18%; color: rgba(var(--cream-rgb), 0.94); font-family: var(--display); font-weight: 800;
  font-size: 30cqi; line-height: 1; letter-spacing: -0.02em; text-shadow: 0 4px 24px rgba(0, 0, 0, 0.35);
}
/* a onda da voz, embaixo */
.onda { position: absolute; left: 12%; right: 12%; bottom: 12%; width: 76%; height: 18%; }
.onda rect { fill: rgba(var(--cream-rgb), 0.5); }
/* redondo (avatar pequeno): as iniciais no centro, um pouco maiores */
.redondo .iniciais { margin: 0; font-size: 38cqi; }
</style>
