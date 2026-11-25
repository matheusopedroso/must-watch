<script setup>
/*
 * Agenda → Padrão da semana: o tipo de post de cada dia (ou nenhum) e o horário. Vale para as próximas
 * semanas preparadas; a semana já preparada não muda sozinha. Regras: utils/agendaPosts.js.
 * Teste A/B: com o 2º horário ligado, os dias alternam entre A e B (horarioDoDia); o horário vale na
 * hora de agendar, então muda também os dias ainda não agendados da semana aberta.
 */
import { computed, ref, watch } from 'vue'
import CampoSelect from '@/components/campos/CampoSelect.vue'
import { NOMES_DOS_DIAS, TIPOS_DE_POST, HORARIO_B_PADRAO, horarioBValido, horarioValido, padraoValido } from '@/utils/agendaPosts'

const props = defineProps({
  padrao: { type: Array, default: () => [] },
  horario: { type: String, default: '' },
  horarioB: { type: String, default: undefined }, // undefined = nunca salvo (o teste começa ligado)
  salvando: { type: Boolean, default: false },
})
const emit = defineEmits(['salvar'])

const local = ref(padraoValido(props.padrao))
const hora = ref(horarioValido(props.horario))
const horaB = ref(horarioBValido(props.horarioB) || HORARIO_B_PADRAO)
const testeAB = ref(Boolean(horarioBValido(props.horarioB)))
watch(() => [props.padrao, props.horario, props.horarioB], () => {
  local.value = padraoValido(props.padrao)
  hora.value = horarioValido(props.horario)
  horaB.value = horarioBValido(props.horarioB) || HORARIO_B_PADRAO
  testeAB.value = Boolean(horarioBValido(props.horarioB))
})
const bSalvo = () => (testeAB.value ? horarioValido(horaB.value) : '')

const OPCOES = [...Object.entries(TIPOS_DE_POST).map(([valor, t]) => ({ valor, rotulo: t.rotulo, descricao: t.descricao })), { valor: '', rotulo: 'Sem post' }]
// a semana começa na segunda (como a agenda), mas o padrão guarda de domingo (0) a sábado (6)
const ORDEM = [1, 2, 3, 4, 5, 6, 0]
const mudou = computed(() => JSON.stringify(local.value) !== JSON.stringify(padraoValido(props.padrao))
  || hora.value !== horarioValido(props.horario)
  || bSalvo() !== horarioBValido(props.horarioB))
const mudar = (i, valor) => { const l = [...local.value]; l[i] = valor || null; local.value = l }
</script>

<template>
  <section class="cartao d-grid gap-default">
    <div>
      <h2 class="m-0">Padrão da semana</h2>
      <p class="texto m-0">O tipo de post de cada dia. Vale para as próximas semanas que você preparar.</p>
    </div>
    <div class="dias d-grid gap-sx">
      <label v-for="i in ORDEM" :key="i" class="d-grid gap-sx">
        <span class="legenda txt-color-muted rotulo-caps">{{ NOMES_DOS_DIAS[i] }}</span>
        <CampoSelect compacto :rotulo="NOMES_DOS_DIAS[i]" :opcoes="OPCOES" :model-value="local[i] || ''" @update:model-value="mudar(i, $event)" />
      </label>
    </div>
    <div class="d-flex flex-wrap align-end gap-sx">
      <label class="d-grid gap-sx">
        <span class="legenda txt-color-muted rotulo-caps">{{ testeAB ? 'Horário A' : 'Horário' }} (Brasília)</span>
        <input v-model="hora" class="campo" type="time" step="300" />
      </label>
      <label v-if="testeAB" class="d-grid gap-sx">
        <span class="legenda txt-color-muted rotulo-caps">Horário B</span>
        <input v-model="horaB" class="campo" type="time" step="300" />
      </label>
      <label class="d-flex align-center gap-sx alternar-ab">
        <input v-model="testeAB" type="checkbox" />
        <span>Testar 2 horários (dias alternados)</span>
      </label>
      <button class="btn-principal" type="button" :disabled="!mudou || salvando" :aria-busy="salvando" @click="emit('salvar', { padrao: local, horario: horarioValido(hora), horarioB: bSalvo() })">
        Salvar o padrão
      </button>
    </div>
  </section>
</template>

<style scoped>
.dias { grid-template-columns: repeat(auto-fill, minmax(144px, 1fr)); }
.alternar-ab { min-height: 40px; cursor: pointer; }
</style>
