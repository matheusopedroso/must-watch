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
    <p class="busca-secao">Personagens</p>
    <PersonagensEncontrados :itens="personagens" />
  </section>

  <!-- dubladores brasileiros: abre a página com todos os trabalhos de dublagem -->
  <section v-if="mostrar('dublador') && dubladores.length" class="busca-grupo">
    <p class="busca-secao">Dubladores</p>
    <PessoasEncontradas :itens="dubladores" rotulo="Dubladores" />
  </section>

  <section v-if="mostrar('ator') && atores.length" class="busca-grupo">
    <p class="busca-secao">Atores</p>
    <PessoasEncontradas :itens="atores" rotulo="Atores" />
  </section>

  <section v-if="mostrar('diretor') && diretores.length" class="busca-grupo">
    <p class="busca-secao">Diretores</p>
    <PessoasEncontradas :itens="diretores" rotulo="Diretores" />
  </section>
</template>
