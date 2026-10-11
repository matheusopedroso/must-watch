<script setup>
/*
 * "Mais deste elenco" na página do título: outras obras dos 3 atores principais.
 * Só busca quando a seção chega perto da tela (3 consultas, em cache). Some se vazia.
 */
import { computed, ref, watch } from 'vue'
import { useIntersectionObserver } from '@vueuse/core'
import { obrasDoElenco } from '@/services/tmdb'
import CartaoMidia from '@/components/CartaoMidia.vue'
import TrilhoComSetas from '@/components/TrilhoComSetas.vue'
import { useFaixaCartoes } from '@/composables/useFaixaCartoes'

const props = defineProps({
  midia: { type: Object, required: true }, // { chave, elenco }
})

const secao = ref(null)
const itens = ref(null)
// "Não me mostre" + o formato da faixa inteira (pôster ou cena) — ver useFaixaCartoes.js
const { visiveis, formato, medidas } = useFaixaCartoes(() => itens.value)
const carregando = ref(false)
const principais = computed(() => (props.midia?.elenco || []).slice(0, 3))
const nomes = computed(() => principais.value.map((p) => p.nome).join(', '))

async function carregar() {
  if (itens.value || carregando.value || !principais.value.length) return
  carregando.value = true
  const alvo = props.midia.chave
  try {
    const lista = await obrasDoElenco(principais.value, alvo)
    if (alvo === props.midia.chave) itens.value = lista
  } catch {
    itens.value = []
  } finally {
    carregando.value = false
  }
}

useIntersectionObserver(secao, ([e]) => { if (e?.isIntersecting) carregar() }, { rootMargin: '400px 0px' })

watch(() => props.midia?.chave, () => {
  itens.value = null
  carregando.value = false
  const el = secao.value
  if (el && el.getBoundingClientRect().top < window.innerHeight + 400) carregar()
})
</script>

<template>
  <section v-if="principais.length && (itens === null || itens.length)" ref="secao" class="mais-elenco">
    <h2 class="titulo-secao">Mais deste elenco</h2>
    <p class="sub">Com {{ nomes }}</p>
    <TrilhoComSetas
      :largura="medidas.largura"
      :largura-media="medidas.larguraMedia"
      :largura-movel="medidas.larguraMovel"
      espaco="16px"
      rotulo="Mais deste elenco">
      <template v-if="itens">
        <CartaoMidia v-for="m in visiveis" :key="m.chave" :midia="m" :formato="formato" :sizes="medidas.sizes" so-poster />
      </template>
      <template v-else>
        <div v-for="n in 7" :key="n" class="esqueleto esq-cartao" :class="formato" aria-hidden="true"></div>
      </template>
    </TrilhoComSetas>
  </section>
</template>

<style scoped>
.mais-elenco { margin-top: 32px; padding-top: 32px; border-top: 1px solid rgba(244, 237, 224, 0.09); }
.titulo-secao { margin: 0; font-family: var(--display); font-size: 18px; font-weight: 700; }
.sub { margin: 4px 0 16px; color: var(--muted); font-size: 12px; }
.esq-cartao { aspect-ratio: 2 / 3; border-radius: 12px; }
.esq-cartao.cena { aspect-ratio: 16 / 9; }
</style>
