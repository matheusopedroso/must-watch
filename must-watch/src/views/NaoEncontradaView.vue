<script setup>
/*
 * Endereço que não existe. Antes voltava para a Início, e o Google via a Início em todo link
 * quebrado ("soft 404"); agora diz o que houve, fica fora da busca (noindex, no route.meta) e
 * oferece o caminho de volta.
 */
import { RouterLink } from 'vue-router'
import EstadoVazio from '@/components/EstadoVazio.vue'
</script>

<template>
  <main class="d-grid p-i-default">
    <EstadoVazio emoji="🎬" titulo="Página não encontrada" texto="O link pode estar incompleto ou a página saiu do ar.">
      <div class="d-flex flex-wrap justify-center gap-sx">
        <RouterLink to="/" class="btn primary radius-md smaller">Ir para a Início</RouterLink>
        <RouterLink to="/dubladores" class="btn contorno radius-md smaller">Ver os dubladores</RouterLink>
      </div>
    </EstadoVazio>
  </main>
</template>
