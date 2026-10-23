<script setup>
/* Vozes em destaque: as com mais títulos no app, cada uma levando à página dela (aberta). */
import { RouterLink } from 'vue-router'
import FotoPessoa from '@/components/FotoPessoa.vue'
import { rotaPessoa } from '@/utils/rotasPessoa'

defineProps({ vozes: { type: Array, default: () => [] } })
</script>

<template>
  <section v-if="vozes.length" class="d-grid gap-md" aria-labelledby="vozes-titulo">
    <header class="d-flex flex-wrap align-center justify-between gap-sx">
      <div class="d-grid gap-sx">
        <span class="section-kicker m-0">Vozes em destaque</span>
        <h2 id="vozes-titulo" class="m-0 titulo-vitrine">Conheça quem está por trás dos personagens</h2>
      </div>
      <RouterLink to="/dubladores" class="tag-credito link alvo-toque">Ver todos os dubladores</RouterLink>
    </header>
    <ul class="grade-vozes m-0 p-0">
      <li v-for="v in vozes" :key="v.id">
        <RouterLink :to="rotaPessoa(v.id)" class="voz d-grid gap-sx justify-center txt-align-center p-default radius-md">
          <FotoPessoa class="m-auto" :foto="v.foto || ''" :alt="v.nome" :tamanho="72" />
          <strong>{{ v.nome }}</strong>
          <small class="txt-color-muted">{{ v.obras }} {{ v.obras === 1 ? 'título' : 'títulos' }}</small>
        </RouterLink>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.grade-vozes { list-style: none; display: grid; grid-template-columns: repeat(auto-fill, minmax(136px, 1fr)); gap: 16px; }
.voz { height: 100%; align-content: start; color: var(--cream); text-decoration: none; border: 1px solid transparent; transition: border-color 0.15s, background 0.15s; }
.voz:hover, .voz:focus-visible { background: rgba(var(--gold-rgb), 0.06); border-color: rgba(var(--gold-rgb), 0.3); }
strong { font-family: var(--ui); font-size: 14px; line-height: 1.3; }
small { font-size: 12px; }
</style>
