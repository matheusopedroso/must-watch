<script setup>
/*
 * Início: "Porque você viu {título}" — recomendações do TMDB a partir de um dos 3 títulos vistos
 * mais recentemente (muda a cada dia, sem sortear). Já assistidos ficam de fora.
 * Custo: 1 consulta ao TMDB (em cache), nenhuma leitura no Firestore.
 */
import { computed, ref, watch } from 'vue'
import FaixaTitulos from './FaixaTitulos.vue'
import { temChave } from '@/services/tmdb/cliente'
import { titulosRelacionados } from '@/services/tmdb/relacionados'
import { useHistoricoStore } from '@/stores/historico'
import { useUiStore } from '@/stores/ui'
import { useConfigStore } from '@/stores/config'
import { baseDoPorqueViu } from '@/utils/inicio'
import { useFaixaMidias } from '@/composables/useFaixaMidias'
import { infoDoTitulo } from '@/utils/aparencia'

const historico = useHistoricoStore()
const ui = useUiStore()
const config = useConfigStore()
const lista = ref([])

const base = computed(() => baseDoPorqueViu(historico.itens))
watch(() => base.value?.chave, async (chave) => {
  lista.value = []
  if (!chave || !temChave()) return
  const b = base.value
  try {
    const r = await titulosRelacionados(b.tipo, b.id)
    if (base.value?.chave === chave) lista.value = r
  } catch { /* sem faixa */ }
}, { immediate: true })

const { formato, itens } = useFaixaMidias(
  () => lista.value.filter((m) => !historico.jaAssistiu(m.chave)).slice(0, 15),
  (m) => ({ info: infoDoTitulo(m, config.aparencia) }),
)
</script>

<template>
  <FaixaTitulos
    v-if="base"
    id="porque-viu"
    secao-inicio="porque"
    :titulo="`Porque você viu ${base.titulo}`"
    icone="↺"
    :itens="itens"
    :formato="formato"
    :rotulo="`Recomendações parecidas com ${base.titulo}`"
    @abrir="ui.abrirDetalhes"
  />
</template>
