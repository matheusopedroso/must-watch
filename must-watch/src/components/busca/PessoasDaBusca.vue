<script setup>
/*
 * As pessoas na Busca (views/BuscaView.vue): personagens ("quem dubla o Goku?": o personagem, a obra
 * e as vozes), dubladores brasileiros, atores e diretores — cada grupo numa faixa baixa, só quando
 * o filtro mostra o grupo e há resultado. A página põe este bloco depois de filmes e séries, ou antes
 * quando a busca é o nome de alguém (utils/busca.js → pessoasPrimeiro).
 */
import PessoasEncontradas from '@/components/busca/PessoasEncontradas.vue'
import PersonagensEncontrados from '@/components/busca/PersonagensEncontrados.vue'

defineProps({
  mostrar: { type: Function, required: true }, // o filtro mostra este grupo? (utils/busca.js → mostraGrupo)
  personagens: { type: Array, default: () => [] },
  dubladores: { type: Array, default: () => [] }, // já em cartão (cartaoDublador)
  atores: { type: Array, default: () => [] },
  diretores: { type: Array, default: () => [] },
})
</script>

<template>
  <section v-if="mostrar('personagem') && personagens.length" class="busca-grupo">
    <h2 class="busca-secao">Personagens</h2>
    <PersonagensEncontrados :itens="personagens" />
  </section>

  <!-- dubladores brasileiros: abre a página com todos os trabalhos de dublagem -->
  <section v-if="mostrar('dublador') && dubladores.length" class="busca-grupo">
    <h2 class="busca-secao">Dubladores</h2>
    <PessoasEncontradas :itens="dubladores" rotulo="Dubladores" />
  </section>

  <section v-if="mostrar('ator') && atores.length" class="busca-grupo">
    <h2 class="busca-secao">Atores</h2>
    <PessoasEncontradas :itens="atores" rotulo="Atores" />
  </section>

  <section v-if="mostrar('diretor') && diretores.length" class="busca-grupo">
    <h2 class="busca-secao">Diretores</h2>
    <PessoasEncontradas :itens="diretores" rotulo="Diretores" />
  </section>
</template>
