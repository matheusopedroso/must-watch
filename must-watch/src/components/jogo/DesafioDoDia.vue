<script setup>
/*
 * Jogo da voz → Desafio do dia: 5 perguntas, as mesmas para todo mundo hoje (sorteio fixo pela
 * data sobre os destaques da semana: nenhuma leitura a mais). Uma vez por dia; a resposta fica
 * guardada ao escolher (sair no meio não deixa tentar de novo). No fim, os quadradinhos para
 * compartilhar e a sequência de dias. Regras: utils/desafioVoz.js.
 */
import { computed, onMounted, ref, shallowRef } from 'vue'
import { StorageSerializers, useLocalStorage } from '@vueuse/core'
import PerguntaVoz from '@/components/jogo/PerguntaVoz.vue'
import EstadoVazio from '@/components/EstadoVazio.vue'
import { carregarDestaquesDublagemFirebase } from '@/services/firebase/indices'
import { useUiStore } from '@/stores/ui'
import {
  CHAVE_DESAFIO, PERGUNTAS_DO_DESAFIO, diaDoDesafio, estadoDeHoje, perguntasDoDia, responderDesafio, sequenciaAtual, textoDoDesafio,
} from '@/utils/desafioVoz'

const emit = defineEmits(['jogo-livre'])
const ui = useUiStore()
const dia = diaDoDesafio()
const salvo = useLocalStorage(CHAVE_DESAFIO, null, { serializer: StorageSerializers.object })
const estado = computed(() => estadoDeHoje(salvo.value, dia))

const perguntas = shallowRef([])
const carregando = ref(true)
onMounted(async () => {
  try { perguntas.value = perguntasDoDia(await carregarDestaquesDublagemFirebase(), dia) } catch { perguntas.value = [] }
  carregando.value = false
})

const respostas = computed(() => estado.value.hoje.respostas)
// a pergunta respondida agora fica na tela (com a certa) até "Próxima"
const vendo = ref(null) // { indice, escolhida }
const indice = computed(() => vendo.value?.indice ?? respostas.value.length)
const terminou = computed(() => respostas.value.length >= PERGUNTAS_DO_DESAFIO && !vendo.value)
const pergunta = computed(() => perguntas.value[indice.value] || null)

function escolher(opcao) {
  if (vendo.value) return
  vendo.value = { indice: indice.value, escolhida: opcao.id }
  salvo.value = responderDesafio(estado.value, opcao.id === pergunta.value.certa.id)
}
const seguir = () => { vendo.value = null }

const acertos = computed(() => respostas.value.filter(Boolean).length)
const sequencia = computed(() => sequenciaAtual(estado.value.historico, dia))
const texto = computed(() => textoDoDesafio({ dia, respostas: respostas.value, sequencia: sequencia.value }))

async function compartilhar() {
  try {
    if (navigator.share) { await navigator.share({ text: texto.value }); return }
    await navigator.clipboard.writeText(texto.value)
    ui.avisar('Resultado copiado ✓ — é só colar')
  } catch (e) {
    if (e?.name !== 'AbortError') ui.avisar('Não deu para compartilhar agora')
  }
}
</script>

<template>
  <div v-if="carregando" class="esqueleto cartao-jogo radius-default" aria-busy="true" aria-label="Carregando o desafio" />

  <EstadoVazio
    v-else-if="perguntas.length < PERGUNTAS_DO_DESAFIO"
    emoji="🎙️"
    titulo="Sem desafio hoje"
    texto="As vozes da semana ainda não chegaram. Enquanto isso, dá para jogar com as vozes que você segue."
  >
    <button class="btn primary radius-md small" type="button" @click="emit('jogo-livre')">Jogo livre</button>
  </EstadoVazio>

  <PerguntaVoz
    v-else-if="!terminou && pergunta"
    :pergunta="pergunta"
    :indice="indice"
    :total="PERGUNTAS_DO_DESAFIO"
    :respostas="respostas"
    :escolhida="vendo?.escolhida ?? null"
    :ultima="indice === PERGUNTAS_DO_DESAFIO - 1"
    @escolher="escolher"
    @seguir="seguir"
  />

  <section v-else class="cartao-jogo d-grid gap-default p-sm radius-default txt-align-center">
    <span class="legenda txt-color-golden txt-weight-bold">Desafio de hoje</span>
    <div class="quadrados d-flex flex-center gap-sx" :aria-label="`${acertos} de ${PERGUNTAS_DO_DESAFIO}`">
      <span v-for="(r, i) in respostas" :key="i" class="quadrado radius-sx" :class="r ? 'certa' : 'errada'" />
    </div>
    <strong class="placar-final">{{ acertos }}/{{ PERGUNTAS_DO_DESAFIO }}</strong>
    <p class="detalhe txt-color-muted">
      <template v-if="sequencia > 1">🔥 {{ sequencia }} dias seguidos · </template>
      Melhor sequência: {{ estado.historico.melhor }} · Volte amanhã para um desafio novo.
    </p>
    <div class="d-flex flex-wrap flex-center gap-sx">
      <button class="btn primary radius-md small" type="button" @click="compartilhar">Compartilhar resultado</button>
      <button class="btn contorno radius-md small" type="button" @click="emit('jogo-livre')">Jogo livre</button>
    </div>
  </section>
</template>

<style scoped>
.cartao-jogo.esqueleto { min-height: 320px; }
.legenda { font-family: var(--ui); font-size: 12px; letter-spacing: 0.08em; text-transform: uppercase; }
.quadrado { width: 40px; height: 40px; }
.quadrado.certa { background: var(--teal); }
.quadrado.errada { background: #d98a78; }
.placar-final { font-family: var(--display); font-size: 48px; line-height: 1; color: var(--gold); }
.detalhe { margin: 0; font-size: 14px; line-height: 1.6; }
</style>
