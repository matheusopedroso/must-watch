<script setup>
/*
 * O cartão do canto direito do banner do título (DetalhesView, só no computador): o título
 * original, quem criou (série) ou dirigiu e escreveu (filme), a estreia, a situação e a emissora
 * (série) ou a produção (filme) e os prêmios, cada um numa linha; "Mais detalhes" leva à ficha
 * completa (aba Detalhes). Tudo do que a página já carregou: nenhuma consulta. Aqui só se montam as
 * linhas: o cartão é o banner/CartaoFicha.vue, o mesmo da página da pessoa.
 */
import { computed } from 'vue'
import CartaoFicha from '@/components/banner/CartaoFicha.vue'

const props = defineProps({
  midia: { type: Object, required: true },
})
defineEmits(['mais'])

const primeiros = (nomes, n = 2) => (nomes?.length ? nomes.slice(0, n).join(', ') + (nomes.length > n ? ` +${nomes.length - n}` : '') : '')
const daFicha = (...rotulos) => props.midia.ficha?.find((f) => rotulos.includes(f.rotulo))?.valor || ''

const linhas = computed(() => {
  const m = props.midia
  const serie = m.tipo === 'serie'
  const original = m.tituloOriginal && m.tituloOriginal !== m.titulo ? m.tituloOriginal : ''
  return [
    { rotulo: 'Original', valor: original },
    { rotulo: serie ? 'Criada por' : 'Direção', valor: primeiros(serie ? m.criacao : m.direcao) },
    !serie && { rotulo: 'Roteiro', valor: primeiros(m.roteiro) },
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
