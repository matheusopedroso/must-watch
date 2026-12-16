<script setup>
/*
 * O botão "Filtros" de uma lista de títulos e a janela com as opções (16/12/2026: "Títulos dublados" da pessoa).
 * Os filtros e as opções vêm de utils/filtrosDeTitulos.js (hoje o Ano, por década; para pôr gênero ou
 * classificação, só um item novo lá: esta tela monta tudo sozinha). Escolher aplica na hora; cada opção mostra
 * quantos títulos ela deixa. O botão só aparece se houver algum filtro com 2+ opções.
 *   v-model: { [id do filtro]: [valores] }
 */
import { computed, ref } from 'vue'
import ModalBase from '@/components/ModalBase.vue'
import IconeApp from '@/components/IconeApp.vue'
import { opcoesDosFiltros, passaNosFiltros, quantosEscolhidos } from '@/utils/filtrosDeTitulos'
import { numero, plural } from '@/utils/numeros'

const props = defineProps({
  titulos: { type: Array, required: true },
  modelValue: { type: Object, default: () => ({}) },
})
const emit = defineEmits(['update:modelValue'])

const aberto = ref(false)
const filtros = computed(() => opcoesDosFiltros(props.titulos, props.modelValue))
const ativos = computed(() => quantosEscolhidos(props.modelValue))
const sobram = computed(() => props.titulos.filter((t) => passaNosFiltros(t, props.modelValue)).length)

const marcado = (id, valor) => (props.modelValue[id] || []).includes(valor)
function alternar(id, valor) {
  const atuais = props.modelValue[id] || []
  const novos = atuais.includes(valor) ? atuais.filter((v) => v !== valor) : [...atuais, valor]
  emit('update:modelValue', { ...props.modelValue, [id]: novos })
}
const limpar = () => emit('update:modelValue', {})
</script>

<template>
  <button
    v-if="filtros.length"
    class="chip d-flex align-center gap-sx"
    :class="{ ativo: ativos }"
    type="button"
    :aria-label="ativos ? `Filtros (${ativos} escolhidos)` : 'Filtros'"
    @click="aberto = true"
  >
    <IconeApp nome="filtro" />
    Filtros<template v-if="ativos"> · {{ ativos }}</template>
  </button>

  <ModalBase :aberto="aberto" rotulo="Filtrar os títulos" tamanho="p" @fechar="aberto = false">
    <h2 class="titulo-modal">Filtrar os títulos</h2>
    <p class="descricao-modal">{{ plural(sobram, 'título', 'títulos') }} de {{ numero(titulos.length) }}</p>

    <section v-for="f in filtros" :key="f.id" class="grupo d-grid gap-sx m-b-default" :aria-label="f.rotulo">
      <h3 class="rotulo-grupo m-0">{{ f.rotulo }}</h3>
      <div class="d-flex flex-wrap gap-sx">
        <button
          v-for="o in f.opcoes"
          :key="o.valor"
          class="chip"
          :class="{ ativo: marcado(f.id, o.valor) }"
          type="button"
          :aria-pressed="marcado(f.id, o.valor)"
          :disabled="!o.total && !marcado(f.id, o.valor)"
          @click="alternar(f.id, o.valor)"
        >{{ o.rotulo }} · {{ numero(o.total) }}</button>
      </div>
    </section>

    <div class="rodape-modal">
      <button class="btn-secundario" type="button" :disabled="!ativos" @click="limpar">Limpar</button>
      <button class="btn-principal" type="button" @click="aberto = false">Ver {{ plural(sobram, 'título', 'títulos') }}</button>
    </div>
  </ModalBase>
</template>

<style scoped>
.rotulo-grupo { font-size: 0.75rem; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: var(--muted); }
.chip :deep(svg) { width: 16px; height: 16px; }
</style>
