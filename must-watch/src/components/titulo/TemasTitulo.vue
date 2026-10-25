<script setup>
/*
 * "Descobrir por palavra-chave" na aba Detalhes: TODAS as palavras-chave do título (em português
 * quando o app tem a tradução; midia.palavrasChave, da mesma consulta dos detalhes —
 * utils/temasTitulo.js) e, embaixo, os títulos da palavra escolhida.
 *
 * Ver as palavras é livre; abrir os títulos de uma é do plano pago (recurso 'palavrasChave',
 * utils/planos.js): sem o plano, cada chip leva o cadeado e o toque explica qual plano libera.
 * Com o plano, a primeira já vem aberta quando a seção chega perto da tela (2 consultas ao TMDB,
 * com cache: services/tmdb/listas.js); quem não rola até aqui, ou não tem o plano, não gasta nada.
 * Títulos abertos antes desta versão (sem palavrasChave no cache) mostram os temas de antes.
 */
import { computed, ref, watch } from 'vue'
import { useIntersectionObserver } from '@vueuse/core'
import { obrasDaPalavraChave } from '@/services/tmdb/listas'
import { useFaixaCartoes } from '@/composables/useFaixaCartoes'
import { usePlano } from '@/composables/usePlano'
import { useUiStore } from '@/stores/ui'
import { nomeDoPlano } from '@/utils/planos'
import IconeApp from '@/components/IconeApp.vue'
import CartaoMidia from '@/components/CartaoMidia.vue'
import TrilhoComSetas from '@/components/TrilhoComSetas.vue'

const props = defineProps({
  midia: { type: Object, required: true }, // { chave, temas: [{ id, nome }] }
})

const plano = usePlano()
const ui = useUiStore()
const liberado = computed(() => plano.pode('palavrasChave'))

const secao = ref(null)
const escolhido = ref(null)  // { id, nome }
const obras = ref(null)      // null = carregando
let pedido = 0

// o próprio título não aparece na faixa do tema dele
const { visiveis, formato, medidas } = useFaixaCartoes(() => (obras.value || []).filter((m) => m.chave !== props.midia.chave))

async function escolher(tema) {
  if (!liberado.value) {
    const libera = plano.exige('palavrasChave')
    ui.avisar(libera ? `Descobrir por palavra-chave faz parte do plano ${nomeDoPlano(libera)}` : 'Descobrir por palavra-chave ainda não está disponível', { icone: 'aviso' })
    return
  }
  if (escolhido.value?.id === tema.id && obras.value) return
  escolhido.value = tema
  obras.value = null
  const meu = ++pedido
  try {
    const lista = await obrasDaPalavraChave(tema.id)
    if (meu === pedido) obras.value = lista
  } catch {
    if (meu === pedido) obras.value = []
  }
}

const temas = computed(() => props.midia.palavrasChave || props.midia.temas || [])
useIntersectionObserver(secao, ([e]) => {
  if (e?.isIntersecting && liberado.value && !escolhido.value && temas.value.length) escolher(temas.value[0])
}, { rootMargin: '400px 0px' })

// outro título na mesma página: recomeça
watch(() => props.midia.chave, () => {
  pedido++
  escolhido.value = null
  obras.value = null
  const el = secao.value
  if (el && liberado.value && temas.value.length && el.getBoundingClientRect().top < window.innerHeight + 400) escolher(temas.value[0])
})
</script>

<template>
  <section v-if="temas.length" ref="secao" class="temas" aria-labelledby="temas-titulo">
    <h2 id="temas-titulo" class="titulo-secao">Descobrir por palavra-chave</h2>
    <div class="d-flex flex-wrap gap-sx m-t-default" role="group" aria-label="Escolha uma palavra-chave">
      <button
        v-for="t in temas"
        :key="t.id"
        class="chip d-inline-flex align-center gap-sx"
        :class="{ ativo: escolhido?.id === t.id, travado: !liberado }"
        type="button"
        :aria-pressed="escolhido?.id === t.id"
        :title="liberado ? `Títulos com ${t.nome}` : 'Do plano pago'"
        @click="escolher(t)"
      >
        {{ t.nome }}
        <IconeApp v-if="!liberado" nome="cadeado" class="cadeado" />
      </button>
    </div>
    <div v-if="escolhido" class="m-t-default">
      <TrilhoComSetas
        v-if="obras === null || visiveis.length"
        :largura="medidas.largura"
        :largura-media="medidas.larguraMedia"
        :largura-movel="medidas.larguraMovel"
        espaco="16px"
        :rotulo="`Títulos com o tema ${escolhido.nome}`"
      >
        <template v-if="obras">
          <CartaoMidia v-for="m in visiveis" :key="m.chave" :midia="m" :formato="formato" :sizes="medidas.sizes" so-poster />
        </template>
        <template v-else>
          <div v-for="n in 7" :key="n" class="esqueleto esq-cartao" :class="formato" aria-hidden="true"></div>
        </template>
      </TrilhoComSetas>
      <p v-else class="txt-color-muted vazio">Nenhum outro título com este tema por enquanto.</p>
    </div>
  </section>
</template>

<style scoped>
.temas { margin-top: 32px; padding-top: 32px; border-top: 1px solid rgba(244, 237, 224, 0.09); }
.titulo-secao { margin-bottom: 0; }
.esq-cartao { aspect-ratio: 2 / 3; border-radius: 12px; }
.esq-cartao.cena { aspect-ratio: 16 / 9; }
.vazio { margin: 0; font-size: 13px; }
.cadeado { width: 12px; height: 12px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; opacity: 0.7; }
</style>
