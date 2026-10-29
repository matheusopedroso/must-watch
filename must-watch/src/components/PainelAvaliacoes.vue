<script setup>
/*
 * Avaliar (o modal AvaliarMidiaModal + salvar/apagar e publicar): fica escondido na página do
 * título e do episódio, que o abrem pelo "Avaliar" do topo e pela caixa da seção de avaliações
 * (titulo/SecaoAvaliacoes.vue, onde fica a lista). Funciona para qualquer "chave": filme, série
 * ou episódio (ex.: serie:1399:s1e3) — o armazenamento é o mesmo (stores/avaliacoes.js).
 *   <PainelAvaliacoes ref="painel" :chave="midia.chave" :titulo="midia.titulo" />
 *   painel.abrirAvaliacao()
 */
import { computed, ref } from 'vue'
import AvaliarMidiaModal from './AvaliarMidiaModal.vue'
import { useAvaliacoesStore } from '@/stores/avaliacoes'
import { useUiStore } from '@/stores/ui'

const props = defineProps({
  chave: { type: String, required: true },
  titulo: { type: String, default: '' }, // aparece no modal de avaliação
})

const avaliacoes = useAvaliacoesStore()
const ui = useUiStore()
const avaliando = ref(false)
const avaliacaoAtual = computed(() => avaliacoes.obter(props.chave))

async function salvarAvaliacao(avaliacao) {
  const resultado = await avaliacoes.salvar(props.chave, avaliacao)
  await avaliacoes.carregarPublicas(props.chave) // a lista da seção já mostra a nova
  avaliando.value = false
  ui.avisar(
    resultado?.publicada
      ? 'Avaliação salva e publicada ✓'
      : resultado?.pendente
        ? 'Salva no aparelho: publica quando a internet voltar ✓'
        : 'Avaliação salva neste dispositivo ✓',
  )
}

async function removerAvaliacao() {
  await avaliacoes.remover(props.chave)
  await avaliacoes.carregarPublicas(props.chave)
  avaliando.value = false
  ui.avisar('Avaliação removida')
}

async function abrirAvaliacao() {
  if (!(await ui.exigirLogin('avaliar', () => (avaliando.value = true)))) return
  avaliando.value = true
}

defineExpose({ abrirAvaliacao, avaliacaoAtual })
</script>

<template>
  <AvaliarMidiaModal
    :aberto="avaliando"
    :titulo="titulo"
    :avaliacao="avaliacaoAtual"
    @salvar="salvarAvaliacao"
    @remover="removerAvaliacao"
    @fechar="avaliando = false"
  />
</template>
