<script setup>
/*
 * Aba "Pausadas" da tela de Listas: séries pausadas (no Continuar Assistindo ou na página da série).
 * Pausada não aparece no Continuar Assistindo nem em "Suas estreias"; "Retomar" devolve.
 * Tudo vem do store de acompanhamento (já carregado com a conta): nenhuma leitura extra no Firestore.
 */
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import ItemMidia from '@/components/ItemMidia.vue'
import { useAcompanhamentoStore } from '@/stores/acompanhamento'
import { useHistoricoStore } from '@/stores/historico'
import { useUiStore } from '@/stores/ui'
import { tempoRelativo } from '@/utils/midia'

const acompanhamento = useAcompanhamentoStore()
const historico = useHistoricoStore()
const ui = useUiStore()

const itens = computed(() => acompanhamento.listaPausadas())
// "pausada hoje", "pausada há 3 dias", "pausada em 2 de set."
const quando = (em) => {
  const t = tempoRelativo(em)
  return t && !/^(hoje|ontem|há )/.test(t) ? `em ${t}` : t
}

function retomar(item) {
  acompanhamento.alternarPausa(item)
  ui.avisar(`“${item.titulo}” voltou para o Continuar Assistindo`, {
    desfazer: () => acompanhamento.alternarPausa(item),
  })
}
</script>

<template>
  <TransitionGroup v-if="itens.length" name="lista-item" tag="div" class="lista-itens">
    <ItemMidia
      v-for="item in itens"
      :key="item.chave"
      :item="item"
      :mostrar-visto="false"
      :removivel="false"
      @poster="acompanhamento.completarPosterPausada(item.chave, $event)"
    >
      <span class="d-flex align-center flex-wrap gap-sx">
        <span class="quando">pausada {{ quando(item.em) }}</span>
        <template v-if="historico.episodiosDaSerie(item.chave)">
          <span class="separador" aria-hidden="true">•</span>
          <span>
            {{ historico.episodiosDaSerie(item.chave) }}
            {{ historico.episodiosDaSerie(item.chave) === 1 ? 'episódio visto' : 'episódios vistos' }}
          </span>
        </template>
      </span>
      <button
        class="btn contorno smaller radius-md retomar m-t-sx"
        type="button"
        :aria-label="`Retomar ${item.titulo}`"
        @click.stop="retomar(item)"
      >
        Retomar
      </button>
    </ItemMidia>
  </TransitionGroup>

  <div v-else class="estado">
    <div class="emoji">⏸️</div>
    <h2>Nenhuma série pausada</h2>
    <p>
      Deu um tempo em alguma série? Pause pelo “⋮” do Continuar Assistindo ou na página da série.
      Ela some da Início até você retomar.
    </p>
    <RouterLink to="/" class="btn contorno smaller radius-md m-t-default">Ir para a Início</RouterLink>
  </div>
</template>

<style scoped>
.quando { color: var(--muted); font-style: italic; }
.separador { color: var(--muted); font-weight: 700; }
.retomar { display: inline-flex; }
.emoji {
  font-size: 40px;
  opacity: 0.5;
  margin-bottom: 16px;
}
</style>
