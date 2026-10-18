<script setup>
/*
 * Jogo da voz → Jogo livre: 10 perguntas com as vozes que a pessoa segue e os destaques da semana
 * (composables/useVozesDoJogo.js), quantas rodadas quiser. No fim, os acertos, o recorde (no
 * aparelho) e o cartão para compartilhar. Regras: utils/jogoVoz.js.
 */
import { computed, onMounted, ref, shallowRef } from 'vue'
import { RouterLink } from 'vue-router'
import { useLocalStorage } from '@vueuse/core'
import EstadoVazio from '@/components/EstadoVazio.vue'
import PerguntaVoz from '@/components/jogo/PerguntaVoz.vue'
import { imagem } from '@/services/tmdb/imagens'
import { useArquivoImagem } from '@/composables/useArquivoImagem'
import { useVozesDoJogo } from '@/composables/useVozesDoJogo'
import { CHAVE_RECORDE, dadosDoCartaoDoJogo, fraseDoResultado, montarRodada, podeJogar, resultadoDaRodada } from '@/utils/jogoVoz'

const { vozes, carregando, carregar } = useVozesDoJogo()
const recorde = useLocalStorage(CHAVE_RECORDE, 0)

const fase = ref('inicio') // 'inicio' | 'jogando' | 'fim'
const rodada = shallowRef([])
const indice = ref(0)
const respostas = ref([])
const escolhida = ref(null)
onMounted(carregar)

const pergunta = computed(() => rodada.value[indice.value] || null)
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
  if (escolhida.value !== null) return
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

  <PerguntaVoz
    v-else-if="fase === 'jogando' && pergunta"
    :pergunta="pergunta"
    :indice="indice"
    :total="rodada.length"
    :respostas="respostas"
    :escolhida="escolhida"
    :ultima="ultima"
    @escolher="escolher"
    @seguir="seguir"
  />

  <section v-else-if="fase === 'fim'" class="cartao-jogo d-grid gap-default p-sm radius-default txt-align-center">
    <strong class="placar-final">{{ resultado.acertos }}/{{ resultado.total }}</strong>
    <p class="frase">{{ fraseDoResultado(resultado.acertos, resultado.total) }}</p>
    <p class="detalhe txt-color-muted">Maior sequência: {{ resultado.sequencia }} · Recorde: {{ recorde }}</p>
    <img v-if="cartao" class="previa radius-default m-i-auto" :src="cartao.url" alt="Cartão com o resultado do Jogo da voz" />
    <div v-else-if="gerandoCartao" class="esqueleto previa radius-default m-i-auto" aria-hidden="true" />
    <div class="d-flex flex-wrap flex-center gap-sx">
      <button v-if="arquivo.podeCompartilhar.value" class="btn primary radius-md small" type="button" @click="arquivo.compartilhar('Jogo da voz — Must Watch')">Compartilhar</button>
      <button v-if="cartao" class="btn contorno radius-md small" type="button" @click="arquivo.baixar">Baixar</button>
      <button class="btn contorno radius-md small" type="button" @click="comecar">Jogar de novo</button>
    </div>
  </section>
</template>

<style scoped>
.cartao-jogo.esqueleto { min-height: 320px; }
.explica, .detalhe { margin: 0; font-size: 14px; line-height: 1.6; }
.recorde { margin: 0; font-family: var(--ui); font-size: 12px; letter-spacing: 0.08em; text-transform: uppercase; }
.placar-final { font-family: var(--display); font-size: 64px; line-height: 1; color: var(--gold); }
.frase { margin: 0; font-family: var(--display); font-size: 20px; }
.previa { display: block; width: min(320px, 100%); aspect-ratio: 4 / 5; object-fit: contain; box-shadow: 0 16px 40px rgba(0, 0, 0, 0.5); }
</style>
