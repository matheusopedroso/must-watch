<script setup>
/*
 * "Títulos que você pode gostar" na página do título: recomendações do TMDB.
 * Só busca quando a seção chega perto da tela (fica no fim da página; quem não
 * rola até lá não gasta a consulta). Some se não houver nada.
 */
import { ref, watch } from 'vue'
import { useIntersectionObserver } from '@vueuse/core'
import { titulosRelacionados } from '@/services/tmdb'
import CartaoMidia from '@/components/CartaoMidia.vue'
import { useFaixaCartoes } from '@/composables/useFaixaCartoes'
import TrilhoComSetas from '@/components/TrilhoComSetas.vue'

const props = defineProps({
  midia: { type: Object, required: true }, // { tipo, id }
})

const secao = ref(null)
const itens = ref(null) // null = ainda não buscou
// o que está em "Não me mostre" não entra nem aqui
const { visiveis, formato, medidas } = useFaixaCartoes(() => itens.value)
const carregando = ref(false)

async function carregar() {
  if (itens.value || carregando.value || !props.midia?.id) return
  carregando.value = true
  const alvo = `${props.midia.tipo}:${props.midia.id}`
  try {
    const lista = await titulosRelacionados(props.midia.tipo, props.midia.id)
    if (alvo === `${props.midia.tipo}:${props.midia.id}`) itens.value = lista
  } catch {
    itens.value = []
  } finally {
    carregando.value = false
  }
}

useIntersectionObserver(secao, ([e]) => {
  if (e?.isIntersecting) carregar()
}, { rootMargin: '400px 0px' })

// outro título na mesma página: recomeça
watch(() => `${props.midia?.tipo}:${props.midia?.id}`, () => {
  itens.value = null
  carregando.value = false
  // se a seção já está visível, o observer não dispara de novo: busca direto
  const el = secao.value
  if (el && el.getBoundingClientRect().top < window.innerHeight + 400) carregar()
})
</script>

<template>
  <section v-if="itens === null || itens.length" ref="secao" class="relacionados">
    <h2 class="titulo-secao">Títulos que você pode gostar</h2>
    <TrilhoComSetas
      :largura="medidas.largura"
      :largura-media="medidas.larguraMedia"
      :largura-movel="medidas.larguraMovel"
      espaco="16px"
      rotulo="Títulos que você pode gostar">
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
.relacionados { margin-top: 32px; padding-top: 32px; border-top: 1px solid rgba(244, 237, 224, 0.09); }
.titulo-secao { margin: 0 0 16px; font-family: var(--display); font-size: 18px; font-weight: 700; }
.esq-cartao { aspect-ratio: 2 / 3; border-radius: 12px; }
.esq-cartao.cena { aspect-ratio: 16 / 9; }
</style>
