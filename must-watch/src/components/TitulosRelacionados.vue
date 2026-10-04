<script setup>
/*
 * "Títulos que você pode gostar" na página do título: recomendações do TMDB.
 * Só busca quando a seção chega perto da tela (fica no fim da página; quem não
 * rola até lá não gasta a consulta). Some se não houver nada.
 */
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useIntersectionObserver } from '@vueuse/core'
import { titulosRelacionados } from '@/services/tmdb'
import CartaoMidia from '@/components/CartaoMidia.vue'

const props = defineProps({
  midia: { type: Object, required: true }, // { tipo, id }
})

const secao = ref(null)
const itens = ref(null) // null = ainda não buscou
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

/* setas: rolam o trilho uma "página" para cada lado; só aparecem se houver para onde ir */
const trilho = ref(null)
const podeEsq = ref(false)
const podeDir = ref(false)
function atualizarSetas() {
  const el = trilho.value
  if (!el) return
  podeEsq.value = el.scrollLeft > 4
  podeDir.value = el.scrollLeft + el.clientWidth < el.scrollWidth - 4
}
function rolar(direcao) {
  const el = trilho.value
  if (el) el.scrollBy({ left: direcao * el.clientWidth * 0.85, behavior: 'smooth' })
}
watch(itens, () => nextTick(atualizarSetas))
onMounted(() => window.addEventListener('resize', atualizarSetas, { passive: true }))
onBeforeUnmount(() => window.removeEventListener('resize', atualizarSetas))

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
    <div class="trilho-wrap">
    <button v-show="podeEsq" class="seta esquerda" type="button" aria-label="Títulos anteriores" @click="rolar(-1)">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 18-6-6 6-6" /></svg>
    </button>
    <div ref="trilho" class="trilho" @scroll.passive="atualizarSetas">
      <template v-if="itens">
        <CartaoMidia v-for="m in itens" :key="m.chave" :midia="m" so-poster class="trilho-item" />
      </template>
      <template v-else>
        <div v-for="n in 7" :key="n" class="trilho-item esqueleto esq-cartao" aria-hidden="true"></div>
      </template>
    </div>
    <button v-show="podeDir" class="seta direita" type="button" aria-label="Próximos títulos" @click="rolar(1)">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 18 6-6-6-6" /></svg>
    </button>
    </div>
  </section>
</template>

<style scoped>
.relacionados { margin-top: 34px; padding-top: 28px; border-top: 1px solid rgba(244, 237, 224, 0.09); }
.titulo-secao { margin: 0 0 14px; font-family: var(--display); font-size: 18px; font-weight: 700; }
.trilho-wrap { position: relative; }
.seta {
  position: absolute; top: 50%; z-index: 2; width: 38px; height: 38px; transform: translateY(-50%);
  display: grid; place-items: center; border-radius: 50%; cursor: pointer;
  border: 1px solid rgba(244, 237, 224, 0.2); background: rgba(20, 16, 10, 0.82); color: var(--cream);
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.45); backdrop-filter: blur(6px); transition: background 0.2s, transform 0.2s;
}
.seta:hover { background: var(--gold); color: #231803; }
.seta svg { width: 20px; height: 20px; fill: none; stroke: currentColor; stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round; }
.seta.esquerda { left: -10px; }
.seta.direita { right: -10px; }
/* no toque, arrastar com o dedo já basta: as setas ficam escondidas */
@media (hover: none) { .seta { display: none !important; } }
.trilho {
  display: flex; gap: 14px; overflow-x: auto; padding-bottom: 8px;
  scroll-snap-type: x proximity; scrollbar-width: none;
}
.trilho-item { flex: 0 0 210px; scroll-snap-align: start; }
.esq-cartao { aspect-ratio: 2 / 3; border-radius: 12px; }
@media (max-width: 560px) { .trilho-item { flex-basis: 150px; } }
.trilho::-webkit-scrollbar { display: none; }
</style>
