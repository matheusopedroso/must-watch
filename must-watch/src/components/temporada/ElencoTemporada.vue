<script setup>
/*
 * A aba Elenco da temporada (views/TemporadaView.vue): a busca no elenco, os cartões (2 por linha;
 * 1 no celular), com os dubladores de cada ator nesta temporada, e "Carregar mais". A lista
 * (busca, visíveis, quantos faltam) vem do composables/useElencoDaTemporada.js, pela página.
 *   <ElencoTemporada v-model:busca="…" :carregando :total :visiveis :aproximado :restantes
 *     :com-foto="comFotoLocal" :dubladores-de="dubladoresNaTemporada" @abrir @ver-dubladores @mais />
 */
import EstadoVazio from '@/components/EstadoVazio.vue'
import BuscaLista from '@/components/BuscaLista.vue'
import CartaoPessoa from '@/components/CartaoPessoa.vue'

defineProps({
  carregando: { type: Boolean, default: false },
  total: { type: Number, default: 0 }, // o elenco inteiro (0: a temporada não tem elenco no TMDB)
  visiveis: { type: Array, default: () => [] },
  aproximado: { type: Boolean, default: false },
  restantes: { type: Number, default: 0 },
  comFoto: { type: Function, required: true },
  dubladoresDe: { type: Function, required: true },
})
const busca = defineModel('busca', { type: String, default: '' })
const emit = defineEmits(['abrir', 'ver-dubladores', 'mais'])
</script>

<template>
  <section>
    <div v-if="carregando" class="grade-elenco">
      <div v-for="n in 8" :key="n" class="esqueleto elenco-esqueleto" aria-hidden="true"></div>
    </div>
    <template v-else-if="total">
      <BuscaLista v-model="busca" :aproximado="aproximado" placeholder="Buscar ator ou personagem" rotulo="Buscar no elenco" />
      <div v-if="visiveis.length" class="grade-elenco">
        <CartaoPessoa
          v-for="pessoa in visiveis"
          :key="pessoa.id"
          :pessoa="comFoto(pessoa)"
          :dubladores="dubladoresDe(pessoa)"
          @abrir="emit('abrir', $event)"
          @ver-dubladores="emit('ver-dubladores', $event)"
        />
      </div>
      <EstadoVazio v-else compacto texto="Ninguém encontrado para essa busca." />
      <div v-if="restantes > 0" class="flex-center-x m-t-sm">
        <button class="btn-secundario pequeno" type="button" @click="emit('mais')">
          Carregar mais ({{ restantes }})
        </button>
      </div>
    </template>
    <p v-else class="vazio-caixa">Elenco desta temporada não disponível.</p>
  </section>
</template>

<style scoped>
/* 2 por linha, como na página do título (1 no celular) */
.grade-elenco { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.elenco-esqueleto { height: 72px; border-radius: var(--raio); }
@media (max-width: 760px) { .grade-elenco { grid-template-columns: minmax(0, 1fr); } }
</style>
