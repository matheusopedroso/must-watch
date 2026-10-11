<script setup>
/*
 * O selo que diz que algo é de um plano pago: <SeloPlano recurso="cores" />
 *
 * Mostra o nome do plano que libera o recurso, lendo de utils/planos.js — não recebe o texto
 * pronto, para que mudar o que é pago não deixe selo mentindo em canto nenhum da tela.
 *
 * É um <span>, não um botão: quem clica é o controle bloqueado ao lado dele. O selo só informa.
 */
import { computed } from 'vue'
import { RECURSOS, nomeDoPlano, planoQueLibera } from '@/utils/planos'

const props = defineProps({
  recurso: { type: String, required: true },
  titulo: { type: Boolean, default: true }, // tooltip explicando o que o plano libera
})

const plano = computed(() => nomeDoPlano(planoQueLibera(props.recurso)))
const nomeDoRecurso = computed(() => RECURSOS[props.recurso]?.nome || '')
const explicacao = computed(() => (props.titulo && nomeDoRecurso.value
  ? `${nomeDoRecurso.value} faz parte do plano ${plano.value}`
  : undefined))
</script>

<template>
  <span class="selo-plano radius-pilula" :title="explicacao">{{ plano }}</span>
</template>

<style scoped>
.selo-plano {
  display: inline-grid;
  place-items: center;
  padding: 2px 8px;
  border: 1px solid rgba(var(--gold-rgb), 0.5);
  background: rgba(var(--gold-rgb), 0.12);
  color: var(--gold);
  font-family: var(--ui);
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  white-space: nowrap;
}
</style>
