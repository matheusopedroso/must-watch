<script setup>
/*
 * O selo que diz que algo é de um plano pago: <SeloPlano recurso="cores" />
 *
 * O hexágono do plano que libera o recurso (HexagonoPlano.vue: a cor dele com a letra dentro).
 * O nome do plano vai na dica e no leitor de tela. Lê de utils/planos.js
 * qual plano libera o recurso — não recebe o texto pronto, para que mudar o que é pago não deixe
 * selo mentindo em canto nenhum da tela.
 *
 * Leva para /planos com o recurso na URL, que é a pergunta que ele provoca ("o que eu ganho
 * assinando?"). `link=false` o deixa como <span>: é obrigatório quando o selo está DENTRO de
 * um botão (link dentro de botão é HTML inválido e o clique fica ambíguo).
 * A tela /planos está fechada para o público por enquanto: para quem não é admin, o selo vira
 * um botão que abre o modal "Plano pago — em breve" (ui.pedirPlano).
 */
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import HexagonoPlano from '@/components/HexagonoPlano.vue'
import { RECURSOS, identidadeDoPlano } from '@/utils/planos'
import { usePlano } from '@/composables/usePlano'
import { useContaStore } from '@/stores/conta'
import { useUiStore } from '@/stores/ui'

const props = defineProps({
  recurso: { type: String, required: true },
  titulo: { type: Boolean, default: true }, // dica explicando o que o plano libera
  link: { type: Boolean, default: true }, // false dentro de <button>
})

const { exige, pronto } = usePlano()
const conta = useContaStore()
const ui = useUiStore()
const comLink = computed(() => props.link && Boolean(conta.usuario?.admin))
/* sem a tela de planos: o selo abre o modal (dentro de outro botão, link=false, segue <span>) */
const comModal = computed(() => props.link && !comLink.value)
const tag = computed(() => (comLink.value ? RouterLink : comModal.value ? 'button' : 'span'))
/* `null` = desligado em todos os planos: ninguém tem, então o selo diz isso */
const liberadoPor = computed(() => exige(props.recurso))
const plano = computed(() => identidadeDoPlano(liberadoPor.value))
const nomeDoRecurso = computed(() => RECURSOS[props.recurso]?.nome || '')
const rotulo = computed(() => (liberadoPor.value ? `Plano ${plano.value.nome}` : 'Indisponível em todos os planos'))
const explicacao = computed(() => {
  if (!props.titulo || !nomeDoRecurso.value) return rotulo.value
  return liberadoPor.value
    ? `${nomeDoRecurso.value} faz parte do plano ${plano.value.nome}`
    : `${nomeDoRecurso.value} está desligado em todos os planos`
})
</script>

<template>
  <!-- só depois de saber o plano da pessoa: senão o selo aparece e some na abertura -->
  <component
    :is="tag"
    v-if="pronto"
    class="selo-plano"
    :class="{ clicavel: comLink || comModal }"
    :style="{ '--cor-plano': plano.cor }"
    :to="comLink ? { name: 'planos', query: { recurso } } : undefined"
    :type="comModal ? 'button' : undefined"
    :role="tag === 'span' ? 'img' : undefined"
    :aria-label="rotulo"
    :title="explicacao"
    @click="comModal && ui.pedirPlano(recurso)"
  >
    <HexagonoPlano :plano="liberadoPor" decorativo />
  </component>
</template>

<style scoped>
.selo-plano { display: inline-flex; flex: 0 0 auto; padding: 0; border: 0; background: none; text-decoration: none; vertical-align: middle; animation: surgir-selo 0.2s ease both; }
@keyframes surgir-selo { from { opacity: 0; } }
@media (prefers-reduced-motion: reduce) { .selo-plano { animation: none; } }
.selo-plano.clicavel { cursor: pointer; }
.selo-plano.clicavel:hover :deep(path) { fill: rgba(var(--cor-plano), 0.32); }
.selo-plano.clicavel:focus-visible { outline: 2px solid rgb(var(--cor-plano)); outline-offset: 2px; border-radius: var(--raio-sx); }
</style>
