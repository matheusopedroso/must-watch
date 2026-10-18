<script setup>
/*
 * "De 0 a 10, quanto você indicaria o Must Watch?": o cartão flutuante (AvisoFlutuante) que
 * aparece na Início para quem já usa o app há uma semana (regras em utils/satisfacao.js). Conta
 * os dias de uso ao montar; nunca disputa espaço com o "Instale o Must Watch". A nota abre o
 * campo do porquê (opcional). Resposta em satisfacao/{uid} (services/firebase/satisfacao.js).
 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { StorageSerializers, useLocalStorage } from '@vueuse/core'
import { useRoute } from 'vue-router'
import AvisoFlutuante from './AvisoFlutuante.vue'
import { useConfigStore } from '@/stores/config'
import { useInstalacaoStore } from '@/stores/instalacao'
import { useUiStore } from '@/stores/ui'
import { MAX_COMENTARIO, NOTAS, adiar, devePerguntar, registrarUso, responder, respostaValida } from '@/utils/satisfacao'

const ESPERA_MS = 8000 // a pessoa vê a Início antes de ser perguntada

const route = useRoute()
const config = useConfigStore()
const instalacao = useInstalacaoStore()
const ui = useUiStore()
const uso = useLocalStorage('mustwatch:uso', null, { serializer: StorageSerializers.object })
const pergunta = useLocalStorage('mustwatch:satisfacao', null, { serializer: StorageSerializers.object })

const pronto = ref(false)
let relogio = null
onMounted(() => {
  uso.value = registrarUso(uso.value)
  relogio = setTimeout(() => { pronto.value = true }, ESPERA_MS)
})
onBeforeUnmount(() => clearTimeout(relogio))

const nota = ref(null)
const comentario = ref('')
const enviando = ref(false)

const visivel = computed(() => pronto.value && route.name === 'home' && !instalacao.bannerVisivel
  && devePerguntar({ uso: uso.value, pergunta: pergunta.value }))

function agoraNao() {
  pergunta.value = adiar(pergunta.value)
}

async function enviar() {
  const resposta = respostaValida({ nota: nota.value, comentario: comentario.value, foco: config.foco })
  if (!resposta || enviando.value) return
  enviando.value = true
  try {
    const { enviarSatisfacaoFirebase } = await import('@/services/firebase/satisfacao')
    await enviarSatisfacaoFirebase(resposta)
    pergunta.value = responder(pergunta.value)
    ui.avisar('Obrigado pela resposta! 💛')
  } catch (e) {
    ui.avisar(e?.message || 'Não deu para enviar agora. Tente de novo mais tarde.', { icone: 'aviso' })
  } finally {
    enviando.value = false
  }
}
</script>

<template>
  <AvisoFlutuante
    :aberto="visivel"
    titulo="Uma pergunta rápida"
    texto="De 0 a 10, quanto você indicaria o Must Watch para um amigo?"
  >
    <div class="d-grid gap-sx">
      <div class="notas d-grid" role="radiogroup" aria-label="Nota de 0 a 10">
        <button
          v-for="n in NOTAS"
          :key="n"
          class="nota radius-sx"
          :class="{ ativa: nota === n }"
          type="button"
          role="radio"
          :aria-checked="nota === n"
          @click="nota = n"
        >{{ n }}</button>
      </div>
      <div class="extremos d-flex justify-between txt-color-muted" aria-hidden="true">
        <span>Nada provável</span><span>Muito provável</span>
      </div>
      <label v-if="nota !== null" class="d-grid gap-sx">
        <span class="porque txt-color-muted">{{ nota >= 9 ? 'O que você mais gosta?' : 'O que faria a nota subir?' }} (opcional)</span>
        <textarea v-model="comentario" class="campo w-full" rows="2" :maxlength="MAX_COMENTARIO"></textarea>
      </label>
    </div>
    <template #acoes>
      <button class="agora-nao" type="button" @click="agoraNao">Agora não</button>
      <button class="btn primary radius-md smaller" type="button" :disabled="nota === null || enviando" @click="enviar">
        {{ enviando ? 'Enviando…' : 'Enviar' }}
      </button>
    </template>
  </AvisoFlutuante>
</template>

<style scoped>
/* 11 notas numa linha só, até no celular (o espaço de 4px entre elas é o caso extremo) */
.notas { grid-template-columns: repeat(11, minmax(0, 1fr)); gap: 4px; }
.nota {
  min-height: 40px; padding: 0; border: 1px solid rgba(244, 237, 224, 0.14);
  background: rgba(244, 237, 224, 0.04); color: var(--cream);
  font-family: var(--ui); font-size: 13px; font-weight: 700; cursor: pointer;
}
.nota:hover { border-color: rgba(var(--gold-rgb), 0.5); }
.nota.ativa { border-color: var(--gold); background: var(--gold); color: var(--sobre-destaque); }
.extremos { font-size: 11px; }
.porque { font-size: 12px; }
textarea.campo { resize: none; border-radius: 16px; font-size: 13px; }
</style>
