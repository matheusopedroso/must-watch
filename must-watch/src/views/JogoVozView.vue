<script setup>
/*
 * Jogo da voz (/jogo-da-voz): duas abas (?aba=livre).
 *   Desafio do dia  5 perguntas iguais para todo mundo hoje (components/jogo/DesafioDoDia.vue)
 *   Jogo livre      10 perguntas com as suas vozes, quantas vezes quiser (components/jogo/JogoLivre.vue)
 * A pergunta é a mesma peça nos dois (components/jogo/PerguntaVoz.vue). Cada aba só carrega o que é dela.
 */
import { defineAsyncComponent } from 'vue'
import Abas from '@/components/Abas.vue'
import CabecalhoTela from '@/components/CabecalhoTela.vue'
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
  <CabecalhoTela titulo="Jogo da voz" subtitulo="quem dubla quem?" />

  <div class="jogo d-grid gap-default">
    <Abas v-model="aba" :abas="ABAS" variante="capsula" rotulo="Modos do jogo" class="m-i-auto" />
    <DesafioDoDia v-if="aba === 'desafio'" @jogo-livre="aba = 'livre'" />
    <JogoLivre v-else />
  </div>
</template>

<style scoped>
.jogo { width: min(560px, calc(100% - 32px)); margin: 0 auto 40px; }
/* a moldura da pergunta e dos resultados, nas duas abas */
.jogo :deep(.cartao-jogo) { border: 1px solid rgba(244, 237, 224, 0.08); background: rgba(244, 237, 224, 0.035); }
</style>
