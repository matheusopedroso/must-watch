<script setup>
/*
 * Grade de listas de outras pessoas (abas Salvas e Populares): capa com 4 pôsteres, nome,
 * quem fez, quantos títulos e quantas pessoas salvaram. Abre a página pública (/lista/:id).
 */
import CapaLista from './CapaLista.vue'
import { plural } from '@/utils/midia'

defineProps({
  listas: { type: Array, default: () => [] }, // [{ id, nome, dono, capa, capas, total, salvos? }]
  carregando: { type: Boolean, default: false },
})
/* `capa` é o pôster que o dono escolheu; sem ela, o mosaico das 4 primeiras */
const capaDe = (l) => (l.capas || []).map((poster) => ({ poster }))
</script>

<template>
  <div class="grade-publicas d-grid gap-default">
    <template v-if="carregando && !listas.length">
      <div v-for="n in 4" :key="n" aria-hidden="true">
        <div class="esqueleto capa-esqueleto radius-md" />
        <div class="esqueleto linha m-t-sx" />
      </div>
    </template>
    <RouterLink v-for="l in listas" :key="l.id" :to="{ name: 'lista-publica', params: { id: l.id } }" class="cartao-publica">
      <CapaLista :itens="capaDe(l)" :capa="l.capa || null" />
      <h3>{{ l.nome }}</h3>
      <p>por {{ l.dono?.nome || 'Alguém' }} · {{ plural(l.total || 0, 'título', 'títulos') }}</p>
      <p v-if="l.salvos" class="salvos">★ {{ plural(l.salvos, 'pessoa salvou', 'pessoas salvaram') }}</p>
    </RouterLink>
  </div>
</template>

<style scoped>
.grade-publicas {
  grid-template-columns: repeat(2, minmax(0, 1fr));
  width: min(var(--largura-conteudo), calc(100% - 2 * var(--margem-lateral)));
  margin: 0 auto;
}
@media (min-width: 720px) { .grade-publicas { grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); } }
.cartao-publica { color: var(--cream); text-decoration: none; animation: subir 0.35s ease both; }
.cartao-publica:hover :deep(.capa) { transform: translateY(-3px); }
h3 { margin: 8px 4px 4px; font-family: var(--display); font-size: 1rem; font-weight: 700; line-height: 1.2; overflow-wrap: anywhere; }
p { margin: 0 4px; color: var(--muted); font-size: 0.75rem; }
.salvos { margin-top: 4px; color: var(--gold); }
.capa-esqueleto { aspect-ratio: 2 / 3; }
.linha { height: 10px; width: 70%; border-radius: 999px; }
</style>
