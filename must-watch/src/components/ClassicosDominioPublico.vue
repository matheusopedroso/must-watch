<script setup>
/*
 * Início: "Clássicos grátis" — filmes em domínio público para ver aqui mesmo, pelo player do
 * Internet Archive (o acervo e a regra de entrada: utils/dominioPublico.js). Tocar abre a página
 * do título, onde fica o "Assistir grátis" (titulo/AssistirDominioPublico.vue).
 * Custo: uma consulta ao TMDB por filme (em cache), só quando a faixa chega perto da tela
 * (SecaoPreguicosa.vue). Nenhuma leitura no Firestore. A ordem gira a cada dia; os já vistos vão
 * para o fim.
 */
import { onMounted, ref } from 'vue'
import FaixaTitulos from './FaixaTitulos.vue'
import { filmesDoAcervo } from '@/services/tmdb/acervo'
import { temChave } from '@/services/tmdb/cliente'
import { useHistoricoStore } from '@/stores/historico'
import { useUiStore } from '@/stores/ui'
import { useFaixaMidias } from '@/composables/useFaixaMidias'
import { ACERVO, ordemDoDia } from '@/utils/dominioPublico'
import { useClassicos } from '@/composables/useClassicos'

const historico = useHistoricoStore()
const ui = useUiStore()
const { legendaDe } = useClassicos()
const filmes = ref([])
const carregando = ref(true)

onMounted(async () => {
  try {
    if (temChave() && ACERVO.length) filmes.value = await filmesDoAcervo(ordemDoDia(ACERVO, { jaVisto: (k) => historico.jaAssistiu(k) }))
  } catch { filmes.value = [] }
  carregando.value = false
})

const { formato, itens } = useFaixaMidias(
  () => filmes.value,
  (m) => ({ selo: 'Grátis', seloClasse: 'gratis', info: `${m.ano || ''} · ${m.acervo.video && legendaDe(m.acervo) ? 'legendado' : 'domínio público'}` }),
)
</script>

<template>
  <FaixaTitulos
    id="classicos-gratis"
    secao-inicio="classicos"
    titulo="Clássicos grátis"
    icone="▶"
    :itens="itens"
    :formato="formato"
    :carregando="carregando"
    rotulo="Filmes em domínio público para ver aqui mesmo"
    @abrir="ui.abrirDetalhes"
  />
</template>
