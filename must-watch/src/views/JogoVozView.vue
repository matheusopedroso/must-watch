<script setup>
/*
 * Jogo da voz: o pôster e o personagem; a pessoa adivinha quem dubla, entre 4 vozes. 10 perguntas
 * por rodada, com as vozes que ela segue e os destaques da semana (composables/useVozesDoJogo.js).
 * No fim, os acertos, o recorde (no aparelho) e o cartão para compartilhar.
 * Regras: utils/jogoVoz.js.
 */
import { computed, onMounted, ref, shallowRef } from 'vue'
import { RouterLink } from 'vue-router'
import { useLocalStorage } from '@vueuse/core'
import CabecalhoTela from '@/components/CabecalhoTela.vue'
import EstadoVazio from '@/components/EstadoVazio.vue'
import { imagem } from '@/services/tmdb/imagens'
import { useArquivoImagem } from '@/composables/useArquivoImagem'
import { useVozesDoJogo } from '@/composables/useVozesDoJogo'
import {
  CHAVE_RECORDE, dadosDoCartaoDoJogo, fraseDoResultado, montarRodada, podeJogar, resultadoDaRodada,
} from '@/utils/jogoVoz'

const { vozes, carregando, carregar } = useVozesDoJogo()
const recorde = useLocalStorage(CHAVE_RECORDE, 0)

// fase: 'inicio' | 'jogando' | 'fim'
const fase = ref('inicio')
const rodada = shallowRef([])
const indice = ref(0)
const respostas = ref([])
const escolhida = ref(null)

onMounted(carregar)

const pergunta = computed(() => rodada.value[indice.value] || null)
const respondida = computed(() => escolhida.value !== null)
const ultima = computed(() => indice.value >= rodada.value.length - 1)
const resultado = computed(() => resultadoDaRodada(respostas.value))

function comecar() {
  rodada.value = montarRodada(vozes.value)
  indice.value = 0
  respostas.value = []
  escolhida.value = null
  fase.value = rodada.value.length ? 'jogando' : 'inicio'
}

function escolher(opcao) {
  if (respondida.value) return
  escolhida.value = opcao.id
  respostas.value = [...respostas.value, opcao.id === pergunta.value.certa.id]
}

function seguir() {
  if (!ultima.value) {
    indice.value++
    escolhida.value = null
    return
  }
  fase.value = 'fim'
  if (resultado.value.acertos > recorde.value) recorde.value = resultado.value.acertos
  gerarCartao()
}

const estadoDaOpcao = (o) => {
  if (!respondida.value) return ''
  if (o.id === pergunta.value.certa.id) return 'certa'
  return o.id === escolhida.value ? 'errada' : 'apagada'
}

/* o cartão do resultado (o mesmo desenho dos cartões de divulgação) */
const cartao = ref(null)
const gerandoCartao = ref(false)
async function gerarCartao() {
  gerandoCartao.value = true
  try {
    if (cartao.value?.url) URL.revokeObjectURL(cartao.value.url)
    const d = dadosDoCartaoDoJogo({ ...resultado.value, posteres: rodada.value.map((r) => r.obra.poster) })
    const { gerarCartaoDivulgacao } = await import('@/services/cartaoDivulgacao')
    cartao.value = await gerarCartaoDivulgacao(d, { posteres: d.posteres.map((p) => imagem(p, 'c')) })
  } catch {
    cartao.value = null
  } finally {
    gerandoCartao.value = false
  }
}
const arquivo = useArquivoImagem(cartao, () => `must-watch-jogo-da-voz-${resultado.value.acertos}-de-${resultado.value.total}`)
</script>

<template>
  <CabecalhoTela titulo="Jogo da voz" subtitulo="quem dubla quem?" />

  <div class="jogo d-grid gap-default">
    <div v-if="carregando && fase === 'inicio'" class="esqueleto cartao-jogo radius-default" aria-busy="true" aria-label="Carregando as vozes" />

    <EstadoVazio
      v-else-if="fase === 'inicio' && !podeJogar(vozes)"
      emoji="🎙️"
      titulo="Ainda faltam vozes"
      texto="O jogo precisa de pelo menos 4 vozes. Siga alguns dubladores e volte aqui."
    >
      <RouterLink :to="{ name: 'dubladores' }" class="btn primary radius-md small">Ver dubladores</RouterLink>
    </EstadoVazio>

    <section v-else-if="fase === 'inicio'" class="cartao-jogo d-grid gap-default p-sm radius-default txt-align-center">
      <p class="explica txt-color-muted">
        Aparece um personagem e você escolhe quem deu voz a ele no Brasil, entre 4 dubladores.
        São 10 perguntas, com as vozes que você segue e os destaques da semana.
      </p>
      <p v-if="recorde" class="recorde txt-color-golden txt-weight-bold">Seu recorde: {{ recorde }} acertos</p>
      <button class="btn primary radius-md medium" type="button" @click="comecar">Começar</button>
    </section>

    <section v-else-if="fase === 'jogando' && pergunta" class="cartao-jogo d-grid gap-default p-default radius-default" aria-live="polite">
      <div class="d-flex align-center justify-between gap-sx">
        <span class="contador txt-color-golden txt-weight-bold">Pergunta {{ indice + 1 }} de {{ rodada.length }}</span>
        <span class="placar txt-color-muted">{{ resultado.acertos }} {{ resultado.acertos === 1 ? 'acerto' : 'acertos' }}</span>
      </div>
      <div class="progresso d-flex gap-sx" aria-hidden="true">
        <span v-for="(r, i) in rodada" :key="i" class="parte radius-full" :class="{ certa: respostas[i] === true, errada: respostas[i] === false }" />
      </div>

      <div class="pergunta d-flex align-center gap-default">
        <img class="poster radius-sx" :src="imagem(pergunta.obra.poster, 'c')" :alt="`Pôster de ${pergunta.obra.titulo}`" width="96" height="144" />
        <div class="d-grid gap-sx">
          <span class="txt-color-muted legenda">Quem dubla</span>
          <strong class="personagem">{{ pergunta.obra.personagem }}</strong>
          <span class="txt-color-muted">em {{ pergunta.obra.titulo }}</span>
        </div>
      </div>

      <div class="opcoes d-grid gap-sx">
        <button
          v-for="o in pergunta.opcoes"
          :key="o.id"
          class="opcao radius-md p-default"
          :class="estadoDaOpcao(o)"
          type="button"
          :disabled="respondida"
          @click="escolher(o)"
        >{{ o.nome }}</button>
      </div>

      <div v-if="respondida" class="d-flex flex-wrap align-center justify-between gap-sx">
        <RouterLink class="link-voz" :to="{ name: 'ator', params: { id: pergunta.certa.id }, query: { aba: 'dublados' } }">
          {{ respostas[indice] ? 'Isso!' : 'Era' }} {{ pergunta.certa.nome }} →
        </RouterLink>
        <button class="btn primary radius-md small" type="button" @click="seguir">{{ ultima ? 'Ver resultado' : 'Próxima' }}</button>
      </div>
    </section>

    <section v-else-if="fase === 'fim'" class="cartao-jogo d-grid gap-default p-sm radius-default txt-align-center">
      <strong class="placar-final">{{ resultado.acertos }}/{{ resultado.total }}</strong>
      <p class="frase">{{ fraseDoResultado(resultado.acertos, resultado.total) }}</p>
      <p class="txt-color-muted">Maior sequência: {{ resultado.sequencia }} · Recorde: {{ recorde }}</p>
      <img v-if="cartao" class="previa radius-default m-i-auto" :src="cartao.url" alt="Cartão com o resultado do Jogo da voz" />
      <div v-else-if="gerandoCartao" class="esqueleto previa radius-default m-i-auto" aria-hidden="true" />
      <div class="d-flex flex-wrap flex-center gap-sx">
        <button v-if="arquivo.podeCompartilhar.value" class="btn primary radius-md small" type="button" @click="arquivo.compartilhar('Jogo da voz — Must Watch')">Compartilhar</button>
        <button v-if="cartao" class="btn contorno radius-md small" type="button" @click="arquivo.baixar">Baixar</button>
        <button class="btn contorno radius-md small" type="button" @click="comecar">Jogar de novo</button>
      </div>
    </section>
  </div>
</template>

<style scoped>
.jogo { width: min(560px, calc(100% - 32px)); margin: 0 auto 40px; }
.cartao-jogo { border: 1px solid rgba(244, 237, 224, 0.08); background: rgba(244, 237, 224, 0.035); }
.cartao-jogo.esqueleto { min-height: 320px; }
.explica { margin: 0; font-size: 14px; line-height: 1.6; }
.recorde, .contador { margin: 0; font-family: var(--ui); font-size: 12px; letter-spacing: 0.08em; text-transform: uppercase; }
.placar { font-size: 12px; }
.parte { flex: 1; height: 4px; background: rgba(244, 237, 224, 0.12); }
.parte.certa { background: var(--teal); }
.parte.errada { background: #d98a78; }
.poster { flex: 0 0 96px; width: 96px; height: 144px; object-fit: cover; background: var(--ink-3); }
.legenda { font-size: 11px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; }
.personagem { font-family: var(--display); font-size: 24px; line-height: 1.15; }
.opcoes { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }
.opcao {
  min-height: 56px; border: 1px solid rgba(244, 237, 224, 0.14); background: rgba(244, 237, 224, 0.04);
  color: var(--cream); font-family: var(--ui); font-size: 14px; font-weight: 700; line-height: 1.3; cursor: pointer;
  transition: border-color 0.2s, background 0.2s, opacity 0.2s;
}
.opcao:not(:disabled):hover { border-color: rgba(var(--gold-rgb), 0.5); }
.opcao:disabled { cursor: default; }
.opcao.certa { border-color: var(--teal); background: rgba(111, 168, 160, 0.18); }
.opcao.errada { border-color: #d98a78; background: rgba(217, 138, 120, 0.16); }
.opcao.apagada { opacity: 0.45; }
.link-voz { color: var(--gold); font-size: 13px; font-weight: 700; }
.placar-final { font-family: var(--display); font-size: 64px; line-height: 1; color: var(--gold); }
.frase { margin: 0; font-family: var(--display); font-size: 20px; }
.previa { display: block; width: min(320px, 100%); aspect-ratio: 4 / 5; object-fit: contain; box-shadow: 0 16px 40px rgba(0, 0, 0, 0.5); }
@media (max-width: 560px) {
  .opcoes { grid-template-columns: minmax(0, 1fr); }
}
</style>
