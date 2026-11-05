<script setup>
/*
 * O chamado para o Bolão do Oscar (views/BolaoView.vue): na tela Indicados (PremiosView) e nas
 * páginas especiais (EspecialView). Quem usa decide se aparece (o ano em jogo e a situação do
 * bolão, utils/bolao.js → situacaoDoBolao); aqui só o cartão.
 */
import { computed } from 'vue'
import { RouterLink } from 'vue-router'

const props = defineProps({
  ano: { type: Number, required: true },
  situacao: { type: String, required: true }, // 'antes' | 'aberto' | 'fechado'
})
const textos = computed(() => ({
  antes: { botao: 'Conhecer o bolão', apoio: 'Os palpites abrem quando saírem os indicados.' },
  aberto: { botao: 'Fazer o bolão', apoio: 'Palpite em cada categoria e jogue com os amigos.' },
  fechado: { botao: 'Ver o placar do bolão', apoio: 'Os palpites fecharam. Veja quem acertou mais.' },
}[props.situacao] || { botao: 'Abrir o bolão', apoio: '' }))
</script>

<template>
  <RouterLink :to="`/bolao/${ano}`" class="chamada-bolao d-flex align-center gap-default p-default radius-default m-b-md">
    <span class="emoji" aria-hidden="true">🏆</span>
    <span class="d-grid">
      <strong>Bolão do Oscar {{ ano }}</strong>
      <small v-if="textos.apoio" class="txt-color-muted">{{ textos.apoio }}</small>
    </span>
    <span class="btn-principal pequeno m-l-auto">{{ textos.botao }}</span>
  </RouterLink>
</template>

<style scoped>
.chamada-bolao { border: 1px solid rgba(var(--gold-rgb), 0.45); background: rgba(var(--gold-rgb), 0.08); color: inherit; text-decoration: none; }
.emoji { font-size: 1.5rem; }
small { font-size: 0.8125rem; }
@media (max-width: 560px) {
  .chamada-bolao { flex-wrap: wrap; }
  .chamada-bolao :is(.btn-principal, .btn-secundario) { margin-left: 0; width: 100%; justify-content: center; }
}
</style>
