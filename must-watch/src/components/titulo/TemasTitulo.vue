<script setup>
/*
 * "Temas" na aba Detalhes: as palavras-chave do título que têm tradução (midia.temas, da mesma
 * consulta dos detalhes; utils/temasTitulo.js) e, embaixo, os títulos do tema escolhido. O
 * primeiro tema já vem aberto quando a seção chega perto da tela (2 consultas ao TMDB, com
 * cache: services/tmdb/listas.js); quem não rola até aqui não gasta nada. Some sem temas.
 */
import { computed, ref, watch } from 'vue'
import { useIntersectionObserver } from '@vueuse/core'
import { obrasDaPalavraChave } from '@/services/tmdb/listas'
import { useFaixaCartoes } from '@/composables/useFaixaCartoes'
import CartaoMidia from '@/components/CartaoMidia.vue'
import TrilhoComSetas from '@/components/TrilhoComSetas.vue'

const props = defineProps({
  midia: { type: Object, required: true }, // { chave, temas: [{ id, nome }] }
})

const secao = ref(null)
const escolhido = ref(null)  // { id, nome }
const obras = ref(null)      // null = carregando
let pedido = 0

// o próprio título não aparece na faixa do tema dele
const { visiveis, formato, medidas } = useFaixaCartoes(() => (obras.value || []).filter((m) => m.chave !== props.midia.chave))

async function escolher(tema) {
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

const temas = computed(() => props.midia.temas || [])
useIntersectionObserver(secao, ([e]) => {
  if (e?.isIntersecting && !escolhido.value && temas.value.length) escolher(temas.value[0])
}, { rootMargin: '400px 0px' })

// outro título na mesma página: recomeça
watch(() => props.midia.chave, () => {
  pedido++
  escolhido.value = null
  obras.value = null
  const el = secao.value
  if (el && temas.value.length && el.getBoundingClientRect().top < window.innerHeight + 400) escolher(temas.value[0])
})
</script>

<template>
  <section v-if="temas.length" ref="secao" class="temas" aria-labelledby="temas-titulo">
    <h2 id="temas-titulo" class="titulo-secao">Temas</h2>
    <div class="d-flex flex-wrap gap-sx m-t-default" role="group" aria-label="Escolha um tema">
      <button
        v-for="t in temas"
        :key="t.id"
        class="chip"
        :class="{ ativo: escolhido?.id === t.id }"
        type="button"
        :aria-pressed="escolhido?.id === t.id"
        @click="escolher(t)"
      >{{ t.nome }}</button>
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
</style>
