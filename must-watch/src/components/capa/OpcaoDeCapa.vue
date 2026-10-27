<script setup>
/*
 * Um título como opção de capa, no modal de "Capa da lista".
 *
 * Mostra o pôster SEM O NOME da obra — a mesma arte limpa do carrossel da Início. A consulta
 * é a mesma e o cache também (services/tmdb/relacionados.js), então para quem já passou pela
 * Início isto não custa request nenhum; e só sai do lugar quando a opção entra na tela, de
 * modo que uma lista de 200 títulos não dispara 200 consultas ao abrir o modal.
 *
 * Até a arte limpa chegar — ou quando o título não tem uma —, fica o pôster normal. Trocar
 * um pelo outro é melhor que segurar a grade inteira esperando: a escolha já pode ser feita.
 */
import { onMounted, ref } from 'vue'
import { useIntersectionObserver } from '@vueuse/core'
import { imagem } from '@/services/tmdb/imagens'
import { posterSemTitulo } from '@/services/tmdb/relacionados'

const props = defineProps({
  item: { type: Object, required: true },
  ativa: { type: Boolean, default: false },
})
const emit = defineEmits(['escolher'])

const raiz = ref(null)
/* a arte que vale: enquanto a limpa não chega, o pôster normal */
const arteLimpa = ref(null)
const arte = ref(props.item.poster)
let buscou = false

async function buscarArteLimpa() {
  if (buscou) return
  buscou = true
  const limpa = await posterSemTitulo(props.item.tipo, props.item.id)
  if (!limpa) return
  arteLimpa.value = limpa
  arte.value = limpa
}

useIntersectionObserver(raiz, ([entrada]) => {
  if (entrada?.isIntersecting) buscarArteLimpa()
}, { rootMargin: '200px' })

// o que já está na tela ao abrir não espera o observador
onMounted(() => {
  if (raiz.value?.getBoundingClientRect().top < window.innerHeight + 200) buscarArteLimpa()
})
</script>

<template>
  <button
    ref="raiz"
    type="button"
    class="titulo-opcao radius-default"
    :class="{ ativa }"
    role="radio"
    :aria-checked="ativa"
    :aria-label="`Usar ${item.titulo} como capa`"
    :title="item.titulo"
    @click="emit('escolher', { chave: item.chave, arte: arteLimpa })"
  >
    <img :src="imagem(arte, 'm')" :alt="`Pôster de ${item.titulo}`" loading="lazy" />
    <span class="nome">{{ item.titulo }}</span>
  </button>
</template>

<style scoped>
.titulo-opcao {
  display: grid;
  gap: 4px;
  padding: 4px;
  min-width: 0;
  border: 1px solid rgba(var(--cream-rgb), 0.1);
  background: rgba(var(--cream-rgb), 0.035);
  color: var(--cream);
  cursor: pointer;
  text-align: left;
  transition: border-color 0.15s, background 0.15s;
}
.titulo-opcao:hover { border-color: rgba(var(--cream-rgb), 0.26); }
.titulo-opcao.ativa { border-color: var(--gold); background: rgba(var(--gold-rgb), 0.1); }
.titulo-opcao:focus-visible { outline: 2px solid var(--gold); outline-offset: 2px; }
img {
  width: 100%;
  aspect-ratio: 1;
  object-fit: cover;
  object-position: 50% 35%; /* o mesmo corte da capa de verdade */
  border-radius: 8px;
  display: block;
  background: var(--ink-2);
}
.nome {
  font-size: 12px;
  line-height: 1.3;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
</style>
