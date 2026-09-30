<script setup>
/*
 * Convite discreto para a dublagem, no topo da aba Detalhes do título:
 *   [rostos] Conheça os dubladores desta obra · Delart · 27 vozes  ›
 * Só aparece quando há dublagem cadastrada. Os rostos seguem a ordem do
 * elenco (protagonistas primeiro). Nenhuma leitura a mais: usa a dublagem
 * que a página já carregou.
 */
import { computed, watch } from 'vue'
import { useDublagensStore } from '@/stores/dublagens'
import { usePessoasStore } from '@/stores/pessoas'
import { imagem } from '@/services/tmdb'
import { idDaPessoa } from '@/utils/pessoaLocal'

const props = defineProps({
  chave: { type: String, default: '' },
  elenco: { type: Array, default: () => [] }, // em ordem de importância
})
const emit = defineEmits(['abrir'])

const dublagens = useDublagensStore()
const pessoas = usePessoasStore()

const resumo = computed(() => {
  const vistos = new Set()
  const vozes = []
  const estudios = new Set()
  for (const ator of props.elenco) {
    for (const d of dublagens.dubladoresDe(props.chave, ator?.id)) {
      if (d.estudio) estudios.add(d.estudio)
      const id = idDaPessoa(d) || d.nome
      if (vistos.has(id)) continue
      vistos.add(id)
      vozes.push(d)
    }
  }
  return { vozes, estudios: [...estudios] }
})

const rostos = computed(() => resumo.value.vozes.slice(0, 4))
const fotoDe = (d) => pessoas.fotoFinal(idDaPessoa(d), d.foto)
const detalhe = computed(() => {
  const { vozes, estudios } = resumo.value
  const partes = []
  if (estudios.length === 1) partes.push(estudios[0])
  else if (estudios.length > 1) partes.push(`${estudios.length} estúdios`)
  partes.push(`${vozes.length} ${vozes.length === 1 ? 'voz' : 'vozes'}`)
  return partes.join(' · ')
})

// fotos locais (ex.: puxadas da wiki) de quem aparece nos rostos
watch(rostos, (lista) => {
  const ids = lista.filter((d) => !d.foto).map(idDaPessoa).filter(Boolean)
  if (ids.length) pessoas.carregarVarios(ids)
}, { immediate: true })
</script>

<template>
  <button v-if="resumo.vozes.length" class="faixa" type="button" @click="emit('abrir')">
    <span class="rostos" aria-hidden="true">
      <span v-for="d in rostos" :key="idDaPessoa(d) || d.nome" class="rosto">
        <img v-if="fotoDe(d)" :src="imagem(fotoDe(d), 'p')" alt="" loading="lazy" />
        <svg v-else viewBox="0 0 24 24"><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg>
      </span>
    </span>
    <span class="textos">
      <strong>Conheça os dubladores desta obra</strong>
      <small>{{ detalhe }}</small>
    </span>
    <svg class="seta" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7" /></svg>
  </button>
</template>

<style scoped>
.faixa {
  display: flex; align-items: center; gap: 14px; width: 100%; margin: 0 0 24px; padding: 12px 16px;
  border-radius: 14px; border: 1px solid rgba(244, 237, 224, 0.08); background: rgba(244, 237, 224, 0.03);
  color: var(--cream); text-align: left; font: inherit; cursor: pointer; transition: border-color 0.15s, background 0.15s;
}
.faixa:hover, .faixa:focus-visible { border-color: rgba(232, 184, 75, 0.4); background: rgba(232, 184, 75, 0.06); outline: none; }
.rostos { display: flex; flex: 0 0 auto; }
.rosto {
  width: 34px; height: 34px; margin-left: -10px; display: grid; place-items: center; overflow: hidden;
  border-radius: 50%; border: 2px solid var(--ink); background: var(--ink-3);
}
.rosto:first-child { margin-left: 0; }
.rosto img { width: 100%; height: 100%; object-fit: cover; }
.rosto svg { width: 16px; height: 16px; fill: none; stroke: var(--muted); stroke-width: 1.8; stroke-linecap: round; }
.textos { display: grid; gap: 2px; min-width: 0; flex: 1; }
.textos strong { font-family: var(--ui); font-size: 11px; font-weight: 800; letter-spacing: 0.12em; text-transform: uppercase; }
.textos small { color: var(--muted); font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.seta { width: 16px; height: 16px; flex: 0 0 auto; fill: none; stroke: var(--gold); stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
@media (max-width: 560px) {
  .faixa { gap: 12px; padding: 10px 12px; }
  .rosto { width: 30px; height: 30px; }
  .rosto:nth-child(n + 4) { display: none; }
}
</style>
