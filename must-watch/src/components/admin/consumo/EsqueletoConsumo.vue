<script setup>
/*
 * O consumo do Firestore carregando, no desenho da tela pronta (nada pula quando os dados chegam):
 * só os 4 cartões da cota (Visão geral) ou a Análise inteira (completo: as 24 h, o mês, as funções
 * e a prévia das páginas). O brilho é o .esqueleto do app (assets/components/_esqueleto.scss).
 */
defineProps({ completo: { type: Boolean, default: false } })
</script>

<template>
  <div class="d-grid gap-lg" aria-busy="true" aria-label="Carregando o consumo do Firestore">
    <div class="grade-esqueleto d-grid gap-sx">
      <div class="cartao d-grid gap-default">
        <span class="esqueleto radius-sx linha rotulo" />
        <span v-for="n in 3" :key="n" class="d-grid gap-sx">
          <span class="d-flex justify-between gap-sx"><span class="esqueleto radius-sx linha curta" /><span class="esqueleto radius-sx linha media" /></span>
          <span class="esqueleto trilho" />
        </span>
      </div>
      <div v-for="n in 3" :key="n" class="cartao d-grid gap-default">
        <span class="esqueleto radius-sx linha rotulo-cartao" />
        <span class="esqueleto radius-sx numero" />
        <span class="esqueleto radius-sx linha rodape" />
      </div>
    </div>

    <template v-if="completo">
      <div class="cartao d-grid gap-default">
        <span class="esqueleto radius-sx titulo" />
        <span class="esqueleto radius-sx grafico" />
      </div>
      <div class="grade-dupla d-grid gap-default">
        <div v-for="n in 2" :key="n" class="cartao d-grid gap-default">
          <span class="esqueleto radius-sx titulo" />
          <span class="esqueleto radius-sx grafico" />
        </div>
      </div>
      <div class="cartao d-grid gap-default">
        <span class="esqueleto radius-sx titulo" />
        <div class="grade-dupla d-grid gap-default">
          <span class="esqueleto radius-sx grafico baixo" />
          <span class="esqueleto radius-sx grafico baixo" />
        </div>
      </div>
    </template>
  </div>
</template>

<style scoped>
/* dentro do cartão do admin (fundo já claro), o brilho precisa de mais contraste que o padrão */
.cartao .esqueleto {
  background: linear-gradient(100deg, rgba(var(--cream-rgb), 0.06) 30%, rgba(var(--cream-rgb), 0.13) 50%, rgba(var(--cream-rgb), 0.06) 70%);
  background-size: 240% 100%;
}
/* as mesmas grades da tela pronta (ResumoConsumo.vue e AnaliseView.vue) */
.grade-esqueleto { grid-template-columns: repeat(auto-fit, minmax(176px, 1fr)); }
.grade-esqueleto > :first-child { grid-column: span 2; }
@media (max-width: 560px) { .grade-esqueleto > :first-child { grid-column: 1 / -1; } }
.grade-dupla { grid-template-columns: repeat(auto-fit, minmax(min(100%, 320px), 1fr)); }
.linha { display: block; height: 8px; }
.curta { width: 64px; } .media { width: 96px; } .rotulo { width: 136px; } .rotulo-cartao { width: 112px; } .rodape { width: 144px; }
.trilho { display: block; height: 8px; border-radius: 8px; }
.numero { display: block; width: 136px; height: 32px; }
.titulo { display: block; width: 176px; height: 24px; }
.grafico { display: block; height: 240px; }
.grafico.baixo { height: 176px; }
</style>
