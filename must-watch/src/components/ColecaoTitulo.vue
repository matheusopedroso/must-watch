<script setup>
/*
 * Coleção do filme (franquia): todos os filmes dela em ordem de lançamento, com o
 * filme atual marcado. Só busca quando a seção chega perto da tela (1 consulta, em cache).
 */
import { ref, watch } from 'vue'
import { useIntersectionObserver } from '@vueuse/core'
import { filmesDaColecao } from '@/services/tmdb'
import CartaoMidia from '@/components/CartaoMidia.vue'
import TrilhoComSetas from '@/components/TrilhoComSetas.vue'

const props = defineProps({
  midia: { type: Object, required: true }, // { chave, colecao: { id, nome } }
})

const secao = ref(null)
const colecao = ref(null) // { nome, itens }
const carregando = ref(false)

async function carregar() {
  const id = props.midia?.colecao?.id
  if (!id || colecao.value || carregando.value) return
  carregando.value = true
  try {
    const dados = await filmesDaColecao(id)
    if (id === props.midia?.colecao?.id) colecao.value = dados
  } catch {
    colecao.value = { nome: props.midia.colecao.nome, itens: [] }
  } finally {
    carregando.value = false
  }
}

useIntersectionObserver(secao, ([e]) => { if (e?.isIntersecting) carregar() }, { rootMargin: '400px 0px' })

watch(() => props.midia?.colecao?.id, () => {
  colecao.value = null
  carregando.value = false
  const el = secao.value
  if (el && el.getBoundingClientRect().top < window.innerHeight + 400) carregar()
})
</script>

<template>
  <section v-if="midia.colecao && (colecao === null || colecao.itens.length > 1)" ref="secao" class="colecao">
    <h2 class="titulo-secao">{{ colecao?.nome || midia.colecao.nome }}</h2>
    <p class="sub">
      {{ colecao ? `${colecao.itens.length} filmes da coleção, em ordem de lançamento` : 'Filmes da mesma coleção' }}
    </p>
    <TrilhoComSetas largura="210px" largura-movel="150px" :rotulo="colecao?.nome || midia.colecao.nome">
      <template v-if="colecao">
        <div v-for="(m, i) in colecao.itens" :key="m.chave" class="parte" :class="{ atual: m.chave === midia.chave }">
          <CartaoMidia :midia="m" so-poster />
          <span class="ordem">{{ m.chave === midia.chave ? 'Você está aqui' : `${i + 1}º · ${m.ano || 'em breve'}` }}</span>
        </div>
      </template>
      <template v-else>
        <div v-for="n in 5" :key="n" class="esqueleto esq-cartao" aria-hidden="true"></div>
      </template>
    </TrilhoComSetas>
  </section>
</template>

<style scoped>
.colecao { margin-top: 34px; padding-top: 28px; border-top: 1px solid rgba(244, 237, 224, 0.09); }
.titulo-secao { margin: 0; font-family: var(--display); font-size: 18px; font-weight: 700; }
.sub { margin: 4px 0 14px; color: var(--muted); font-size: 12px; }
.parte { display: grid; gap: 6px; }
.ordem { color: var(--muted); font-family: var(--ui); font-size: 11.5px; font-weight: 600; }
.parte.atual :deep(.poster-wrap) { border-bottom: 1px solid var(--gold); outline-offset: 2px; border-radius: 12px; }
.parte.atual .ordem { color: var(--gold); }
.esq-cartao { aspect-ratio: 2 / 3; border-radius: 12px; }
</style>
