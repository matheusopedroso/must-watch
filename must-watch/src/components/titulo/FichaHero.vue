<script setup>
/*
 * O cartão do canto direito do banner do título (DetalhesView, só no computador): o título
 * original, quem criou (série) ou dirigiu e escreveu (filme), a estreia, a situação e a emissora
 * (série) ou a produção (filme) e os prêmios, cada um numa linha; "Mais detalhes" leva à ficha
 * completa (aba Detalhes). Tudo do que a página já carregou: nenhuma consulta. Aqui só se montam as
 * linhas: o cartão é o banner/CartaoFicha.vue, o mesmo da página da pessoa.
 * Cirílico em letras latinas: os nomes ("Igor Voloshin", o do TMDB quando o aparelho já tem) e o
 * título original com o original junto ("Buratino (Буратино)") — services/nomesLatinos.js.
 */
import { computed } from 'vue'
import CartaoFicha from '@/components/banner/CartaoFicha.vue'
import { nomeLegivel } from '@/services/nomesLatinos'
import { comTransliteracao } from '@/utils/nomeLatino'

const props = defineProps({
  midia: { type: Object, required: true },
})
defineEmits(['mais'])

const primeiros = (nomes, n = 2) => (nomes?.length ? nomes.slice(0, n).join(', ') + (nomes.length > n ? ` +${nomes.length - n}` : '') : '')
const daFicha = (...rotulos) => props.midia.ficha?.find((f) => rotulos.includes(f.rotulo))?.valor || ''

const linhas = computed(() => {
  const m = props.midia
  const serie = m.tipo === 'serie'
  const original = m.tituloOriginal && m.tituloOriginal !== m.titulo ? comTransliteracao(m.tituloOriginal) : ''
  // a direção com os ids (o nome latino do TMDB, se já guardado); o resto só pelo nome
  const direcao = m.direcaoPessoas?.length ? m.direcaoPessoas.map(nomeLegivel) : (m.direcao || []).map((nome) => nomeLegivel({ nome }))
  const legiveis = (nomes) => (nomes || []).map((nome) => nomeLegivel({ nome }))
  return [
    { rotulo: 'Original', valor: original },
    { rotulo: serie ? 'Criada por' : 'Direção', valor: primeiros(serie ? legiveis(m.criacao) : direcao) },
    !serie && { rotulo: 'Roteiro', valor: primeiros(legiveis(m.roteiro)) },
    { rotulo: serie ? 'Estreia' : 'Estreia no Brasil', valor: daFicha('Estreia', 'Estreia no Brasil', 'Estreia mundial') },
    serie && { rotulo: 'Situação', valor: daFicha('Situação') },
    { rotulo: serie ? 'Emissora' : 'Produção', valor: serie ? daFicha('Emissora') : primeiros(daFicha('Produção').split(', ').filter(Boolean), 1) },
    { rotulo: 'Prêmios', valor: m.premios || '', longo: true },
  ].filter((l) => l && l.valor)
})
</script>

<template>
  <CartaoFicha v-if="linhas.length" :linhas="linhas" rotulo="Ficha do título" @mais="$emit('mais')" />
</template>
