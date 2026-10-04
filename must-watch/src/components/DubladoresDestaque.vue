<script setup>
/*
 * "Dubladores desta obra" na aba Detalhes do título: trilho com as vozes principais
 * (foto, nome, quem dubla e o estúdio). Cabeçalho com estúdio(s) e total de vozes,
 * e "Ver todos" leva à aba Elenco. Sem leitura extra: usa a dublagem já carregada.
 */
import { computed, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useDublagensStore } from '@/stores/dublagens'
import { usePessoasStore } from '@/stores/pessoas'
import { imagem } from '@/services/tmdb'
import { idDaPessoa } from '@/utils/pessoaLocal'
import { nomesDosEstudios } from '@/utils/estudiosDublagem'
import TrilhoComSetas from '@/components/TrilhoComSetas.vue'

const props = defineProps({
  chave: { type: String, default: '' },
  elenco: { type: Array, default: () => [] }, // em ordem de importância
})
const emit = defineEmits(['ver-todos'])

const router = useRouter()
const dublagens = useDublagensStore()
const pessoas = usePessoasStore()
const MAX = 12

// uma entrada por dublador (o primeiro papel dele, seguindo a ordem do elenco)
const vozes = computed(() => {
  const vistos = new Set()
  const lista = []
  for (const ator of props.elenco) {
    for (const d of dublagens.dubladoresDe(props.chave, ator?.id)) {
      const id = idDaPessoa(d) || d.nome
      if (vistos.has(id)) continue
      vistos.add(id)
      lista.push({ dublador: d, ator })
    }
  }
  return lista
})
const estudios = computed(() => [...new Set(vozes.value.flatMap((v) => nomesDosEstudios(v.dublador)))])
const resumo = computed(() => {
  const partes = []
  if (estudios.value.length === 1) partes.push(estudios.value[0])
  else if (estudios.value.length > 1) partes.push(`${estudios.value.length} estúdios`)
  partes.push(`${vozes.value.length} ${vozes.value.length === 1 ? 'voz' : 'vozes'}`)
  return partes.join(' · ')
})
const visiveis = computed(() => vozes.value.slice(0, MAX))

const fotoDe = (d) => pessoas.fotoFinal(idDaPessoa(d), d.foto)
watch(visiveis, (lista) => {
  const ids = lista.map((v) => idDaPessoa(v.dublador)).filter(Boolean)
  if (ids.length) pessoas.carregarVarios(ids)
}, { immediate: true })

function abrir(d) {
  const id = idDaPessoa(d)
  if (id) router.push({ name: 'ator', params: { id } })
}
</script>

<template>
  <section v-if="vozes.length" class="destaque">
    <div class="cabecalho">
      <div>
        <h2 class="titulo">Dubladores desta obra</h2>
        <small class="resumo">{{ resumo }}</small>
      </div>
      <button class="pilula destaque-todos" type="button" @click="emit('ver-todos')">Ver todos</button>
    </div>

    <TrilhoComSetas largura="132px" largura-movel="108px" espaco="12px" espaco-movel="10px" rotulo="Dubladores desta obra">
      <button
        v-for="v in visiveis"
        :key="idDaPessoa(v.dublador) || v.dublador.nome"
        class="voz"
        type="button"
        :title="`${v.dublador.nome}: voz de ${v.ator.nome}`"
        @click="abrir(v.dublador)"
      >
        <span class="foto">
          <img v-if="fotoDe(v.dublador)" :src="imagem(fotoDe(v.dublador), 'm')" :alt="v.dublador.nome" loading="lazy" />
          <svg v-else viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg>
        </span>
        <strong class="nome">{{ v.dublador.nome }}</strong>
        <span class="papel">voz de {{ v.ator.personagem || v.ator.nome }}</span>
        <span v-if="nomesDosEstudios(v.dublador).length" class="estudio">{{ nomesDosEstudios(v.dublador).join(' · ') }}</span>
      </button>
    </TrilhoComSetas>
  </section>
</template>

<style scoped>
.destaque { margin-bottom: 28px; }
.cabecalho { display: flex; align-items: end; justify-content: space-between; gap: 12px; margin-bottom: 14px; }
.titulo { margin: 0; font-family: var(--display); font-size: 18px; font-weight: 700; }
.resumo { color: var(--muted); font-family: var(--ui); font-size: 12px; }
.voz {
  display: grid; justify-items: center; align-content: start; gap: 3px; padding: 0; border: 0; background: none;
  color: inherit; text-align: center; cursor: pointer; font-family: var(--ui);
}
.foto {
  display: grid; place-items: center; width: 96px; height: 96px; margin-bottom: 6px; overflow: hidden;
  border-radius: 50%; background: var(--ink-2); border: 2px solid rgba(244, 237, 224, 0.08); transition: border-color 0.2s;
}
.foto img { width: 100%; height: 100%; object-fit: cover; }
.foto svg { width: 40px; height: 40px; fill: none; stroke: var(--muted); stroke-width: 1.6; }
.voz:hover .foto, .voz:focus-visible .foto { border-color: var(--gold); }
.voz:focus-visible { outline: none; }
.nome { font-size: 13px; line-height: 1.25; }
.papel { color: var(--muted); font-size: 11.5px; line-height: 1.3; }
.estudio { color: var(--gold); font-size: 10.5px; font-weight: 700; }
@media (max-width: 560px) {
  .foto { width: 80px; height: 80px; }
}
</style>
