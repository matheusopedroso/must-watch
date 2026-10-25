<script setup>
/*
 * O selo que diz que algo é de um plano pago: <SeloPlano recurso="cores" />
 *
 * Mostra o nome do plano que libera o recurso, lendo de utils/planos.js — não recebe o texto
 * pronto, para que mudar o que é pago não deixe selo mentindo em canto nenhum da tela.
 *
 * Leva para /planos com o recurso na URL, que é a pergunta que ele provoca ("o que eu ganho
 * assinando?"). `link=false` o deixa como <span>: é obrigatório quando o selo está DENTRO de
 * um botão (link dentro de botão é HTML inválido e o clique fica ambíguo) — hoje, o formato
 * "Banner" em Aparência.
 * A tela /planos está fechada para o público por enquanto: para quem não é admin, o selo vira
 * um botão que abre o modal "Plano pago — em breve" (ui.pedirPlano).
 */
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { RECURSOS, nomeDoPlano } from '@/utils/planos'
import { usePlano } from '@/composables/usePlano'
import { useContaStore } from '@/stores/conta'
import { useUiStore } from '@/stores/ui'

const props = defineProps({
  recurso: { type: String, required: true },
  titulo: { type: Boolean, default: true }, // tooltip explicando o que o plano libera
  link: { type: Boolean, default: true }, // false dentro de <button>
})

const { exige } = usePlano()
const conta = useContaStore()
const ui = useUiStore()
const comLink = computed(() => props.link && Boolean(conta.usuario?.admin))
/* sem a tela de planos: o selo abre o modal (dentro de outro botão, link=false, segue <span>) */
const comModal = computed(() => props.link && !comLink.value)
const tag = computed(() => (comLink.value ? RouterLink : comModal.value ? 'button' : 'span'))
/* `null` = desligado em todos os planos: ninguém tem, então o selo diz isso */
const liberadoPor = computed(() => exige(props.recurso))
const plano = computed(() => (liberadoPor.value ? nomeDoPlano(liberadoPor.value) : 'Indisponível'))
const nomeDoRecurso = computed(() => RECURSOS[props.recurso]?.nome || '')
const explicacao = computed(() => {
  if (!props.titulo || !nomeDoRecurso.value) return undefined
  return liberadoPor.value
    ? `${nomeDoRecurso.value} faz parte do plano ${plano.value}`
    : `${nomeDoRecurso.value} está desligado em todos os planos`
})
</script>

<template>
  <component
    :is="tag"
    class="selo-plano radius-pilula"
    :class="{ clicavel: comLink || comModal }"
    :to="comLink ? { name: 'planos', query: { recurso } } : undefined"
    :type="comModal ? 'button' : undefined"
    @click="comModal && ui.pedirPlano(recurso)"
    :title="explicacao"
  >{{ plano }}</component>
</template>

<style scoped>
.selo-plano {
  display: inline-grid;
  place-items: center;
  padding: 4px 8px;
  border: 1px solid rgba(var(--gold-rgb), 0.5);
  background: rgba(var(--gold-rgb), 0.12);
  color: var(--gold);
  font-family: var(--ui);
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  white-space: nowrap;
  text-decoration: none;
}
.selo-plano.clicavel { cursor: pointer; transition: background 0.15s, border-color 0.15s; }
.selo-plano.clicavel:hover { background: rgba(var(--gold-rgb), 0.22); border-color: var(--gold); }
.selo-plano.clicavel:focus-visible { outline: 2px solid var(--gold); outline-offset: 2px; }
</style>
