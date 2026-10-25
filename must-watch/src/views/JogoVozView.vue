<script setup>
/*
 * Jogo da voz (/jogo-da-voz): duas abas (?aba=livre).
 *   Desafio do dia  5 perguntas iguais para todo mundo hoje (components/jogo/DesafioDoDia.vue)
 *   Jogo livre      10 perguntas com as suas vozes, quantas vezes quiser (components/jogo/JogoLivre.vue)
 * A pergunta é a mesma peça nos dois (components/jogo/PerguntaVoz.vue). Cada aba só carrega o que é dela.
 * Topo: o banner com a arte do app (TopoPagina com `arte`) e os modos em abas à direita; o jogo,
 * centralizado embaixo.
 */
import { defineAsyncComponent } from 'vue'
import Abas from '@/components/Abas.vue'
import TopoPagina from '@/components/TopoPagina.vue'
import { useAbaNaUrl } from '@/composables/useAbaNaUrl'

const DesafioDoDia = defineAsyncComponent(() => import('@/components/jogo/DesafioDoDia.vue'))
const JogoLivre = defineAsyncComponent(() => import('@/components/jogo/JogoLivre.vue'))

const ABAS = [
  { id: 'desafio', rotulo: 'Desafio do dia' },
  { id: 'livre', rotulo: 'Jogo livre' },
]
const aba = useAbaNaUrl({ validas: ABAS.map((a) => a.id), padrao: 'desafio' })
</script>

<template>
  <TopoPagina titulo="Jogo da voz" resumo="Quem dubla quem?" descricao="Adivinhe quem dubla cada personagem: o desafio do dia é igual para todo mundo; o jogo livre usa as vozes que você conhece." arte>
    <template #direita><Abas v-model="aba" :abas="ABAS" rotulo="Modos do jogo" direita /></template>
  </TopoPagina>

  <div class="jogo d-grid gap-default">
    <DesafioDoDia v-if="aba === 'desafio'" @jogo-livre="aba = 'livre'" />
    <JogoLivre v-else />
  </div>
</template>

<style scoped>
/* mais largo que antes: a pergunta agora tem o pôster grande ao lado */
.jogo { width: min(880px, calc(100% - 2 * var(--margem-lateral))); margin: 0 auto 40px; }
/* a moldura da pergunta e dos resultados, nas duas abas */
.jogo :deep(.cartao-jogo) { border: 1px solid rgba(244, 237, 224, 0.08); background: rgba(244, 237, 224, 0.035); }
</style>
