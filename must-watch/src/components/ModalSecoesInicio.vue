<script setup>
/*
 * Organizar a Início (Ajustes → Conteúdo → Seções da Início): mudar a ordem e ligar/desligar cada
 * seção. Vale na hora (config.home, vai com a conta). "Sugestões" é fixa: só muda de lugar.
 * A ordem muda arrastando pela alça (composables/useReordenar.js): só a alça arrasta, então
 * rolar a lista no celular continua igual; perto da borda, o modal rola sozinho. Pelo teclado,
 * as setas ↑ ↓ na alça.
 */
import IconeApp from '@/components/IconeApp.vue'
import { computed, ref } from 'vue'
import ModalBase from './ModalBase.vue'
import Interruptor from './Interruptor.vue'
import { useConfigStore } from '@/stores/config'
import { useListasStore } from '@/stores/listas'
import { sugestoesAplicadas } from '@/utils/aparencia'
import { useReordenar } from '@/composables/useReordenar'
import {
  HOME_PADRAO,
  MAX_LISTAS_NA_INICIO,
  alternarSecao,
  ehPadrao,
  moverSecao,
  promoverLista,
  secoesOrdenadas,
} from '@/utils/secoesInicio'

defineProps({ aberto: { type: Boolean, default: false } })
const emit = defineEmits(['fechar'])
const config = useConfigStore()
const listas = useListasStore()

// banner (o padrão): as Sugestões ficam no topo, fora da ordem — somem da lista e ficam no lugar
const comBanner = computed(() => sugestoesAplicadas(config.aparencia) === 'banner')
const secoes = computed(() => secoesOrdenadas(config.home, listas.listas).filter((s) => !(comBanner.value && s.id === 'sugestoes')))
const padrao = computed(() => ehPadrao(config.home))

/* as listas que ainda dá para trazer (as já promovidas aparecem como seção lá em cima) */
const promovidas = computed(() => new Set((config.home?.listas || []).map(String)))
const naInicio = computed(() => promovidas.value.size)
const disponiveis = computed(() => listas.listas.filter((l) => !promovidas.value.has(String(l.id))))
const cheio = computed(() => naInicio.value >= MAX_LISTAS_NA_INICIO)

const trazer = (listaId) => { config.home = promoverLista(config.home, listaId, true) }

const listaSecoes = ref(null)
const ordem = useReordenar(listaSecoes, (de, para) => {
  config.home = moverSecao(config.home, de, para, listas.listas, { pular: comBanner.value ? 'sugestoes' : null })
})
const alternar = (id, ligada) => { config.home = alternarSecao(config.home, id, ligada) }
const restaurar = () => { config.home = JSON.parse(JSON.stringify(HOME_PADRAO)) }
</script>

<template>
  <ModalBase :aberto="aberto" rotulo="Seções da Início" @fechar="emit('fechar')">
    <h2 class="titulo titulo-modal">Seções da Início</h2>
    <p class="desc">
      Escolha a ordem e o que aparece. Seção desligada não carrega nada.
      <template v-if="comBanner"><br />As Sugestões ficam no topo, em banner. Para mudar o lugar delas, escolha "Cartões" em Configurações → Aparência.</template>
    </p>

    <ol ref="listaSecoes" class="lista d-grid gap-sx lista-limpa">
      <li
        v-for="(s, i) in secoes"
        :key="s.id"
        class="secao d-flex align-center gap-default p-default radius-default"
        :class="{ desligada: !s.ligada }"
      >
        <button
          class="botao-icone alca-arrastar"
          type="button"
          :aria-label="`Mudar a ordem de ${s.rotulo}: arraste, ou use as setas para cima e para baixo`"
          title="Arraste para mudar a ordem"
          @pointerdown="ordem.arrastar($event, i)"
          @keydown="ordem.teclado($event, i)"
        ><IconeApp nome="arrastar" /></button>
        <span class="textos d-grid">
          <strong>{{ s.rotulo }}</strong>
          <small>{{ s.descricao }}</small>
        </span>
        <span v-if="s.fixa" class="fixa">Sempre</span>
        <Interruptor v-else :model-value="s.ligada" :rotulo="`Mostrar ${s.rotulo}`" @update:model-value="alternar(s.id, $event)" />
      </li>
    </ol>

    <!-- promover uma lista: vira a seção `lista:<id>` lá em cima, com as outras -->
    <section v-if="listas.listas.length" class="suas-listas">
      <p class="rotulo-bloco">Suas listas na Início</p>
      <p v-if="!disponiveis.length" class="desc-bloco">
        {{ cheio ? `Você já trouxe ${MAX_LISTAS_NA_INICIO} listas, que é o máximo.` : 'Todas as suas listas já estão na Início.' }}
      </p>
      <div v-else class="chips d-flex flex-wrap gap-sx">
        <button
          v-for="l in disponiveis"
          :key="l.id"
          type="button"
          class="chip-lista radius-pilula p-bl-sx p-i-default"
          :disabled="cheio"
          :title="cheio ? `Máximo de ${MAX_LISTAS_NA_INICIO} listas na Início` : `Trazer ${l.nome} para a Início`"
          @click="trazer(l.id)"
        >+ {{ l.nome }}</button>
      </div>
      <p v-if="cheio && disponiveis.length" class="desc-bloco">
        Tire uma lista da Início para trazer outra.
      </p>
    </section>

    <div class="rodape d-flex align-center justify-between gap-default">
      <button type="button" class="restaurar" :disabled="padrao" @click="restaurar">Restaurar padrão</button>
      <button type="button" class="btn-principal" @click="emit('fechar')">Pronto</button>
    </div>
  </ModalBase>
</template>

<style scoped>
.desc { margin: 0 auto 16px; max-width: 38ch; color: var(--muted); font-size: 0.75rem; line-height: 1.55; text-align: center; }
.secao {
  border: 1px solid rgba(var(--cream-rgb), 0.08);
  background: rgba(var(--cream-rgb), 0.035);
  transition: opacity 0.15s;
}
.secao.desligada .textos { opacity: 0.5; }
.textos { flex: 1; min-width: 0; gap: 4px; }
.textos strong { color: var(--cream); font-family: var(--ui); font-size: 0.8125rem; font-weight: 700; }
.textos small { color: var(--muted); font-size: var(--texto-min); line-height: 1.4; }
.fixa {
  flex: 0 0 auto;
  padding: 4px 8px;
  border-radius: var(--raio-pilula);
  background: rgba(var(--cream-rgb), 0.06);
  color: var(--muted);
  font-size: var(--texto-min);
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}
.suas-listas { margin-top: 24px; }
.rotulo-bloco {
  margin: 0 0 8px;
  color: var(--muted);
  font-size: 0.75rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}
.desc-bloco { margin: 8px 0 0; color: var(--muted); font-size: 0.75rem; }
.chip-lista {
  border: 1px dashed rgba(var(--gold-rgb), 0.5);
  background: rgba(var(--gold-rgb), 0.06);
  color: var(--gold);
  font-family: var(--ui);
  font-size: 0.75rem;
  font-weight: 700;
  cursor: pointer;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.chip-lista:hover:not(:disabled) { background: rgba(var(--gold-rgb), 0.14); }
.chip-lista:disabled { cursor: default; opacity: 0.4; }
.rodape { margin-top: 24px; }
.restaurar {
  padding: 8px 0;
  border: 0;
  background: none;
  color: var(--muted);
  font-family: var(--ui);
  font-size: 0.75rem;
  font-weight: 600;
  text-decoration: underline;
  text-underline-offset: 3px;
  cursor: pointer;
}
.restaurar:hover:not(:disabled) { color: var(--cream); }
.restaurar:disabled { opacity: 0.4; cursor: default; text-decoration: none; }
</style>
