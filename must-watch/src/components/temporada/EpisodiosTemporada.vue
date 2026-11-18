<script setup>
/*
 * A aba Episódios da temporada (views/TemporadaView.vue): "Ir para o E5, o próximo que você não
 * viu" (quem já começou), o esqueleto enquanto carrega e a lista (temporada/CartaoEpisodio.vue),
 * em duas colunas nas telas largas. Cada episódio tem o id `${ancora}-${numero}`: é por ele que a
 * página rola até um episódio (?episodio=N e o "Ir para o próximo").
 */
import EstadoVazio from '@/components/EstadoVazio.vue'
import CartaoEpisodio from '@/components/temporada/CartaoEpisodio.vue'

defineProps({
  episodios: { type: Array, default: () => [] },
  carregando: { type: Boolean, default: false },
  proximo: { type: Number, default: null }, // o primeiro já exibido que a pessoa não marcou
  ancora: { type: String, required: true }, // prefixo do id de cada episódio
  vistoEp: { type: Function, required: true },
  reacaoEp: { type: Function, required: true },
  reagindo: { type: Number, default: null }, // o episódio que acabou de ser marcado
  protegidoEp: { type: Function, default: () => false }, // escudo de spoiler (composables/useSpoiler.js)
})
const emit = defineEmits(['ir-para', 'abrir', 'alternar', 'reagir', 'revelar'])
</script>

<template>
  <section aria-labelledby="titulo-episodios">
    <h2 id="titulo-episodios" class="so-leitor">Episódios</h2>
    <!-- já começou a temporada: um toque leva ao próximo que não viu (a lista no celular é longa) -->
    <button v-if="!carregando && proximo" class="pilula destaque ir-proximo m-b-default" type="button" @click="emit('ir-para', proximo)">
      Ir para o E{{ proximo }}, o próximo que você não viu
    </button>
    <div v-if="carregando" class="episodios-lista">
      <div v-for="n in 3" :key="n" class="esqueleto episodio-esqueleto" aria-hidden="true"></div>
    </div>
    <div v-else-if="episodios.length" class="episodios-lista">
      <CartaoEpisodio
        v-for="episodio in episodios"
        :id="`${ancora}-${episodio.numero}`"
        :key="episodio.id || episodio.numero"
        :episodio="episodio"
        :visto="Boolean(vistoEp(episodio.numero))"
        :reacao="reacaoEp(episodio.numero) || null"
        :reagindo="reagindo === episodio.numero"
        :protegido="protegidoEp(episodio.numero)"
        @abrir="emit('abrir', episodio)"
        @alternar="emit('alternar', episodio)"
        @reagir="emit('reagir', episodio, $event)"
        @revelar="emit('revelar', episodio)"
      />
    </div>
    <EstadoVazio v-else compacto texto="Nenhum episódio disponível para esta temporada." />
  </section>
</template>

<style scoped>
.episodios-lista {
  display: grid;
  gap: 16px;
}
/* telas largas: os episódios em duas colunas (na largura da Início, uma só ficava esticada) */
@media (min-width: 1100px) {
  .episodios-lista { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
.episodio-esqueleto {
  min-height: 132px;
  border-radius: var(--raio);
}
@media (max-width: 560px) {
  .episodios-lista { gap: 8px; }
  .episodio-esqueleto { min-height: 136px; }
  .ir-proximo { width: 100%; }
}
</style>
