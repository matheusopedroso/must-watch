<script setup>
/*
 * Admin → Divulgação → Mosaicos: os três mosaicos numa tela só, com a escolha no topo.
 *   Voz         a voz e os personagens que ela dublou (GeradorMosaico)
 *   Personagem  o personagem e as vozes que o dublaram (GeradorMosaicoPersonagem)
 *   Obra        o pôster do título e as vozes da dublagem (GeradorMosaicoObra)
 * A escolha fica na URL (?mosaico=obra); ?voz= e ?personagem= já abrem o mosaico certo.
 */
import { defineAsyncComponent } from 'vue'
import { useRoute } from 'vue-router'
import Abas from '@/components/Abas.vue'
import { useAbaNaUrl } from '@/composables/useAbaNaUrl'

const GeradorMosaico = defineAsyncComponent(() => import('./GeradorMosaico.vue'))
const GeradorMosaicoPersonagem = defineAsyncComponent(() => import('./GeradorMosaicoPersonagem.vue'))
const GeradorMosaicoObra = defineAsyncComponent(() => import('./GeradorMosaicoObra.vue'))

const route = useRoute()
const TIPOS = [
  { id: 'voz', rotulo: 'Voz' },
  { id: 'personagem', rotulo: 'Personagem' },
  { id: 'obra', rotulo: 'Obra' },
]
// o link antigo (?personagem=Nome, ou a aba "Mosaico de personagem") abre o do personagem
const padrao = () => (typeof route.query.personagem === 'string' || route.query.aba === 'mosaico-personagem' ? 'personagem' : 'voz')
const tipo = useAbaNaUrl({ validas: TIPOS.map((t) => t.id), padrao, parametro: 'mosaico' })
</script>

<template>
  <div class="d-grid gap-default">
    <div class="tipos">
      <Abas v-model="tipo" :abas="TIPOS" variante="capsula" rotulo="Qual mosaico" />
    </div>
    <GeradorMosaico v-if="tipo === 'voz'" />
    <GeradorMosaicoPersonagem v-else-if="tipo === 'personagem'" />
    <GeradorMosaicoObra v-else />
  </div>
</template>
