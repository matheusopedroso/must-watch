<script setup>
/*
 * As três opções de foco (utils/foco.js) em cartões de escolha única: usado no passo das
 * boas-vindas (boas-vindas/PassoFoco.vue) e em Perfil → Conteúdo (ajustes/FocoAjuste.vue).
 *   <EscolhaFoco v-model="foco" />
 * Só escolhe: quem usa decide o que aplicar (config.foco e a ordem da Início).
 */
import IconeApp from '@/components/IconeApp.vue'
import { FOCOS } from '@/utils/foco'

const foco = defineModel({ type: String, default: '' })
defineProps({ rotulo: { type: String, default: 'O que mais te interessa no app' } })
</script>

<template>
  <div class="d-grid gap-sx" role="radiogroup" :aria-label="rotulo">
    <button
      v-for="f in FOCOS"
      :key="f.id"
      class="opcao d-flex align-center gap-default p-default radius-default w-full"
      :class="{ ativa: foco === f.id }"
      type="button"
      role="radio"
      :aria-checked="foco === f.id"
      @click="foco = f.id"
    >
      <span class="icone d-grid radius-sx" aria-hidden="true"><IconeApp :nome="f.icone" /></span>
      <span class="d-grid gap-sx">
        <strong class="nome">{{ f.rotulo }}</strong>
        <span class="descricao txt-color-muted">{{ f.descricao }}</span>
      </span>
    </button>
  </div>
</template>

<style scoped>
.opcao {
  border: 1px solid rgba(var(--cream-rgb), 0.1);
  background: rgba(var(--cream-rgb), 0.035);
  color: var(--cream);
  text-align: left;
  cursor: pointer;
  transition: border-color 0.2s, background 0.2s;
}
.opcao:hover { border-color: rgba(var(--gold-rgb), 0.4); }
.opcao.ativa { border-color: var(--gold); background: rgba(var(--gold-rgb), 0.08); }
.icone {
  flex: 0 0 auto; place-items: center; width: 40px; height: 40px;
  background: rgba(var(--gold-rgb), 0.1); color: var(--gold);
}
.icone svg {
  width: 20px; height: 20px;
  fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round;
}
.nome { font-family: var(--ui); font-size: 14px; line-height: 1.3; }
.descricao { font-size: 12px; line-height: 1.5; }
</style>
