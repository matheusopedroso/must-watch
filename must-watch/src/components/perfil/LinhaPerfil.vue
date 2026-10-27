<script setup>
/*
 * Uma linha da lista do Perfil: ícone, título, subtítulo e a seta à direita.
 * Vira link (`para`) ou botão (sem `para`, emite "acionar") — assim a mesma peça serve
 * para abrir uma seção dos Ajustes e para uma ação solta como "Sair".
 * O ícone entra pelo slot, no mesmo traço dos outros ícones do app.
 */
import IconeApp from '@/components/IconeApp.vue'
import { RouterLink } from 'vue-router'

defineProps({
  titulo: { type: String, required: true },
  descricao: { type: String, default: '' },
  para: { type: [String, Object], default: null },
  selo: { type: String, default: '' }, // ex.: "3 novos"
  perigo: { type: Boolean, default: false }, // ação destrutiva (Sair)
})
defineEmits(['acionar'])
</script>

<template>
  <component
    :is="para ? RouterLink : 'button'"
    :to="para || undefined"
    :type="para ? undefined : 'button'"
    class="linha d-flex align-center gap-default p-default radius-default"
    :class="{ perigo }"
    @click="$emit('acionar')"
  >
    <span class="icone d-grid grid-center radius-md" aria-hidden="true"><slot name="icone" /></span>

    <span class="textos">
      <span class="titulo">
        {{ titulo }}
        <i v-if="selo" class="selo">{{ selo }}</i>
      </span>
      <span v-if="descricao" class="descricao">{{ descricao }}</span>
    </span>

    <IconeApp nome="seta-direita" class="seta" />
  </component>
</template>

<style scoped>
.linha {
  width: 100%;
  border: 1px solid rgba(var(--cream-rgb), 0.08);
  background: rgba(var(--cream-rgb), 0.035);
  color: var(--cream);
  font-family: var(--ui);
  text-align: left;
  text-decoration: none;
  cursor: pointer;
  transition: background 0.18s ease, border-color 0.18s ease;
}
.linha:hover {
  border-color: rgba(var(--gold-rgb), 0.35);
  background: rgba(var(--cream-rgb), 0.06);
}
.icone {
  flex: 0 0 auto;
  width: 40px;
  height: 40px;
  background: rgba(var(--gold-rgb), 0.1);
  color: var(--gold);
}
.icone :slotted(svg) {
  width: 20px;
  height: 20px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.textos { flex: 1; min-width: 0; }
.titulo {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  font-size: 14px;
  font-weight: 700;
  line-height: 1.3;
}
.descricao {
  display: block;
  margin-top: 4px;
  color: var(--muted);
  font-size: 12px;
  line-height: 1.45;
}
.selo {
  padding: 4px 8px;
  border-radius: 999px;
  background: rgba(var(--gold-rgb), 0.14);
  color: var(--gold);
  font-size: 11px;
  font-style: normal;
  font-weight: 800;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}
.seta {
  flex: 0 0 auto;
  width: 18px;
  height: 18px;
  color: var(--muted);
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.linha:hover .seta { color: var(--gold); }

/* ação destrutiva: o ícone perde o dourado e o texto avisa o que é */
.perigo .icone { background: rgba(var(--erro-rgb), 0.12); color: var(--erro); }
.perigo .titulo { color: var(--erro); }
.perigo:hover { border-color: rgba(var(--erro-rgb), 0.4); }
.perigo:hover .seta { color: var(--erro); }
</style>
