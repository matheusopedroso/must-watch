<script setup>
/* Ajustes → Conteúdo → "Seções da Início": resumo e o botão que abre o ModalSecoesInicio. */
import { computed, ref } from 'vue'
import CartaoAjuste from './CartaoAjuste.vue'
import ModalSecoesInicio from './ModalSecoesInicio.vue'
import { useConfigStore } from '@/stores/config'
import { useListasStore } from '@/stores/listas'
import { ehPadrao, secoesOrdenadas } from '@/utils/secoesInicio'

const config = useConfigStore()
const listas = useListasStore()
const aberto = ref(false)
const secoes = computed(() => secoesOrdenadas(config.home, listas.listas))
const ligadas = computed(() => secoes.value.filter((s) => s.ligada).length)
const padrao = computed(() => ehPadrao(config.home))
</script>

<template>
  <CartaoAjuste
    titulo="Seções da Início"
    :selo="padrao ? 'Padrão' : `${ligadas} de ${secoes.length}`"
    :ligado="!padrao"
    descricao="Escolha a ordem e quais faixas aparecem na tela inicial — inclusive trazer suas listas para cá."
  >
    <template #icone>
      <svg aria-hidden="true" class="traco" viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="5" rx="1.5" /><rect x="4" y="11" width="16" height="4" rx="1.5" /><rect x="4" y="17" width="10" height="3" rx="1.5" /></svg>
    </template>
    <template #acao>
      <button type="button" class="btn-secundario pequeno" @click="aberto = true">Organizar</button>
    </template>
  </CartaoAjuste>
  <ModalSecoesInicio :aberto="aberto" @fechar="aberto = false" />
</template>
