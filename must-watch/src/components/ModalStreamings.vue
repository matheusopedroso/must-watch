<script setup>
/*
  "Meus streamings" (aberto em Ajustes, ou como pergunta de boas-vindas na Início): a pessoa marca
  os serviços que assina. Eles aparecem primeiro nos cartões (onde assistir) e, com o chip
  "Só nos meus streamings" ligado (Início, Descobrir), as sugestões ficam só neles.
  A seleção fica em config.filtros e acompanha a conta (Firestore).
*/
import { watch } from 'vue'
import ModalBase from './ModalBase.vue'
import Interruptor from './Interruptor.vue'
import GradeStreamings from './GradeStreamings.vue'
import { useEscolhaStreamings } from '@/composables/useEscolhaStreamings'
import { useConfigStore } from '@/stores/config'
import { useUiStore } from '@/stores/ui'

const props = defineProps({
  aberto: { type: Boolean, default: false },
  boasVindas: { type: Boolean, default: false }, // 1ª vez: pergunta, com "Agora não"
})
const emit = defineEmits(['fechar'])

const config = useConfigStore()
const ui = useUiStore()
// a lista, a busca e a seleção (as mesmas do passo das boas-vindas)
const escolha = useEscolhaStreamings()
const { provedores, carregando, selecionados, busca, visiveis, mudou } = escolha

watch(() => props.aberto, (aberto) => { if (aberto) escolha.iniciar() }, { immediate: true })

function aplicar() {
  const ids = escolha.salvar()
  ui.avisar(
    ids.length
      ? `Mostrando só títulos dos seus ${ids.length} streaming${ids.length > 1 ? 's' : ''} ✓`
      : 'Nenhum streaming marcado — mostrando tudo',
  )
  emit('fechar')
}

/* liga/desliga o filtro sem perder a seleção (a mesma chave dos Ajustes) */
function alternarFiltro(ligado) {
  config.filtros.streamingAtivo = ligado
  ui.avisar(config.filtros.streamingAtivo ? 'Filtro dos seus streamings ligado' : 'Filtro desligado — mostrando tudo')
}
</script>

<template>
  <ModalBase :aberto="aberto" rotulo="Meus streamings" @fechar="emit('fechar')">
    <h2 class="titulo">{{ boasVindas ? 'Quais streamings você assina?' : 'Meus streamings' }}</h2>
    <p class="desc">
      {{ boasVindas ? 'Assim a gente mostra primeiro onde dá para assistir com o que você já tem.' : 'Marque os serviços que você assina.' }}
      Eles aparecem primeiro nos cartões e, com “Só nos meus streamings” ligado na Início, as sugestões ficam só neles.
      Dá para mudar quando quiser em Ajustes.
    </p>

    <div v-if="config.filtros.streamingSelecionados?.length" class="filtro d-flex align-center justify-between gap-default p-default radius-sx">
      <span>Filtrar pelos meus streamings</span>
      <Interruptor
        :model-value="config.filtros.streamingAtivo"
        rotulo="Filtrar pelos meus streamings"
        @update:model-value="alternarFiltro"
      />
    </div>

    <GradeStreamings
      v-model:busca="busca"
      :provedores="provedores"
      :visiveis="visiveis"
      :selecionados="selecionados"
      :carregando="carregando"
      @alternar="escolha.alternar"
    />

    <div class="rodape">
      <button v-if="boasVindas && !selecionados.size" class="limpar" @click="emit('fechar')">Agora não</button>
      <button v-else-if="selecionados.size" class="limpar" @click="escolha.limpar()">Limpar</button>
      <button class="btn primary radius-md medium aplicar" :disabled="!mudou" @click="aplicar">
        {{
          selecionados.size
            ? `Aplicar ${selecionados.size} streaming${selecionados.size > 1 ? 's' : ''}`
            : mudou
              ? 'Mostrar tudo'
              : 'Aplicar'
        }}
      </button>
    </div>
  </ModalBase>
</template>

<style scoped>
.titulo {
  font-family: var(--display);
font-size: 24px;
margin: 8px 0 8px;
  text-align: center;
}
.desc {
margin: 0 auto 16px;
  max-width: 38ch;
  text-align: center;
font-size: 12px;
  line-height: 1.55;
  color: var(--muted);
}
.filtro {
  margin-bottom: 16px;
  background: rgba(var(--cream-rgb), 0.05);
  color: var(--cream);
  font-family: var(--ui);
  font-size: 12px;
  font-weight: 600;
}
/* barra de ação sempre visível no fim da folha */
.rodape {
  position: sticky;
bottom: calc(-32px - env(safe-area-inset-bottom));
  display: flex;
  align-items: center;
gap: 16px;
margin: 16px -24px calc(-32px - env(safe-area-inset-bottom));
padding: 16px 24px calc(16px + env(safe-area-inset-bottom));
  background: linear-gradient(180deg, rgba(var(--ink-rgb), 0), var(--ink) 30%);
}
.aplicar {
  flex: 1;
  text-align: center;
}
.aplicar:disabled {
  opacity: 0.5;
  pointer-events: none;
}
.limpar {
  background: none;
  border: 0;
  color: var(--muted);
  font-family: var(--ui);
font-size: 12px;
  font-weight: 600;
  text-decoration: underline;
  text-underline-offset: 3px;
  cursor: pointer;
}
</style>
