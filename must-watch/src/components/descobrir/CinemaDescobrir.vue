<script setup>
/*
 * Descobrir → Cinema (?aba=cinema): Estreias da semana, Em cartaz e Em breve (uma faixa por quinta),
 * no mesmo visual da linha do tempo. As datas: utils/cinema.js; a consulta: estreiasNosCinemas
 * (services/tmdb/descoberta.js). São 2 + SEMANAS_EM_BREVE consultas, todas em cache, e nenhuma por
 * filme (no cinema não há "onde assistir"). "Com dublagem" filtra na tela (prop `filtrar`).
 */
import EstadoVazio from '@/components/EstadoVazio.vue'
import { computed, onMounted, ref } from 'vue'
import DiaDescobrir from '@/components/descobrir/DiaDescobrir.vue'
import { estreiasNosCinemas } from '@/services/tmdb/descoberta'
import { blocosDoCinema } from '@/utils/cinema'

const props = defineProps({
  filtrar: { type: Function, default: (itens) => itens },
  comDublagem: { type: Boolean, default: false },
  esperando: { type: Boolean, default: false }, // o índice do "Com dublagem" ainda não chegou
})

const ICONE = { semana: 'cinema', cartaz: 'cinema', breve: 'calendario' }
// [{ id, rotulo, estado, periodos: [{ chave, nome, itens }] }]
const blocos = ref(blocosDoCinema().map((b) => ({ ...b, estado: 'carregando', periodos: b.periodos.map((p) => ({ ...p, itens: [] })) })))

async function carregar(bloco) {
  bloco.estado = 'carregando'
  try {
    const listas = await Promise.all(bloco.periodos.map((p) => estreiasNosCinemas(p.inicio, p.fim, { selo: p.selo })))
    bloco.periodos.forEach((p, i) => { p.itens = listas[i] })
    bloco.estado = 'pronto'
  } catch {
    bloco.estado = 'erro'
  }
}
onMounted(() => blocos.value.forEach(carregar))

// pronto vira linhas (sem as vazias depois do filtro); o bloco sem nenhuma some
const dias = computed(() => blocos.value.map((b) => ({
  chave: b.id,
  rotulo: b.rotulo,
  estado: b.estado,
  linhas: b.estado !== 'pronto' ? [] : b.periodos
    .map((p) => ({ chave: p.chave, nome: p.nome, icone: ICONE[b.id], itens: props.filtrar(p.itens) }))
    .filter((l) => l.itens.length),
})).filter((d) => d.estado !== 'pronto' || d.linhas.length))
const vazio = computed(() => !props.esperando && blocos.value.every((b) => b.estado === 'pronto') && !dias.value.length)
</script>

<template>
  <DiaDescobrir v-for="dia in dias" :key="dia.chave" :dia="dia" @tentar="carregar(blocos.find((b) => b.id === dia.chave))" />
  <EstadoVazio v-if="vazio" compacto><template #texto>Nenhum filme {{ comDublagem ? 'com dublagem no app ' : '' }}nos cinemas nestas semanas.</template></EstadoVazio>
</template>

<style scoped>
</style>
