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

// um cartão por ator/personagem (ordem do elenco); quem teve mais de uma voz
// mostra os rostos encavalados
const grupos = computed(() => props.elenco
  .map((ator) => ({ ator, dubladores: dublagens.dubladoresDe(props.chave, ator?.id) }))
  .filter((g) => g.dubladores.length))
const vozes = computed(() => {
  const vistos = new Set()
  return grupos.value.flatMap((g) => g.dubladores).filter((d) => {
    const id = idDaPessoa(d) || d.nome
    if (vistos.has(id)) return false
    vistos.add(id)
    return true
  })
})
const estudios = computed(() => [...new Set(vozes.value.flatMap(nomesDosEstudios))])
const resumo = computed(() => {
  const partes = []
  if (estudios.value.length === 1) partes.push(estudios.value[0])
  else if (estudios.value.length > 1) partes.push(`${estudios.value.length} estúdios`)
  partes.push(`${vozes.value.length} ${vozes.value.length === 1 ? 'voz' : 'vozes'}`)
  return partes.join(' · ')
})
const visiveis = computed(() => grupos.value.slice(0, MAX))

const fotoDe = (d) => pessoas.fotoFinal(idDaPessoa(d), d.foto)
const estudiosDoGrupo = (g) => [...new Set(g.dubladores.flatMap(nomesDosEstudios))]
const nomesDoGrupo = (g) => g.dubladores.map((d) => d.nome).join(' · ')
watch(visiveis, (lista) => {
  const ids = lista.flatMap((g) => g.dubladores.map(idDaPessoa)).filter(Boolean)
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

    <TrilhoComSetas largura="140px" largura-movel="112px" espaco="12px" espaco-movel="10px" rotulo="Dubladores desta obra">
      <div v-for="g in visiveis" :key="g.ator.id" class="voz">
        <!-- rostos: um por dublador, encavalados quando há mais de um; o nome aparece ao passar o mouse -->
        <div class="rostos" :class="{ varios: g.dubladores.length > 1 }">
          <button
            v-for="(d, i) in g.dubladores.slice(0, 2)"
            :key="idDaPessoa(d) || d.nome"
            class="foto"
            type="button"
            :style="{ zIndex: 3 - i }"
            :data-nome="d.nome"
            :aria-label="`${d.nome}, voz de ${g.ator.nome}`"
            @click="abrir(d)"
          >
            <span class="recorte">
              <img v-if="fotoDe(d)" :src="imagem(fotoDe(d), 'm')" alt="" loading="lazy" />
              <svg v-else viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg>
            </span>
          </button>
          <span v-if="g.dubladores.length > 2" class="mais" :title="nomesDoGrupo(g)">+{{ g.dubladores.length - 2 }}</span>
        </div>
        <strong class="nome" :title="nomesDoGrupo(g)">
          {{ g.dubladores.length === 1 ? g.dubladores[0].nome : `${g.dubladores.length} vozes` }}
        </strong>
        <span class="papel" :title="`voz de ${g.ator.personagem || g.ator.nome}`">voz de {{ g.ator.personagem || g.ator.nome }}</span>
        <span v-if="estudiosDoGrupo(g).length" class="estudio">{{ estudiosDoGrupo(g).join(' · ') }}</span>
      </div>
    </TrilhoComSetas>
  </section>
</template>

<style scoped>
.destaque { margin-bottom: 28px; }
.cabecalho { display: flex; align-items: end; justify-content: space-between; gap: 12px; margin-bottom: 14px; }
.titulo { margin: 0; font-family: var(--display); font-size: 18px; font-weight: 700; }
.resumo { color: var(--muted); font-family: var(--ui); font-size: 12px; }
/* cartão de tamanho fixo: rostos com altura fixa e cada texto numa linha só (com …) */
.voz { display: grid; grid-template-rows: 100px auto auto auto; justify-items: center; align-items: start; gap: 4px; text-align: center; font-family: var(--ui); }
.rostos { display: flex; align-items: center; justify-content: center; height: 100px; }
.foto {
  position: relative; flex: 0 0 auto; width: 92px; height: 92px; padding: 0; border-radius: 50%;
  border: 2px solid rgba(244, 237, 224, 0.08); background: var(--ink-2); cursor: pointer;
  transition: border-color 0.2s, transform 0.2s;
}
/* o recorte redondo fica num elemento interno, para a etiqueta do nome não ser cortada */
.recorte { display: grid; place-items: center; width: 100%; height: 100%; overflow: hidden; border-radius: 50%; }
.recorte img { display: block; width: 100%; height: 100%; object-fit: cover; }
.recorte svg { width: 40px; height: 40px; fill: none; stroke: var(--muted); stroke-width: 1.6; }
/* vários dubladores: rostos menores e encavalados; o que está sob o mouse sobe */
.rostos.varios .foto { width: 68px; height: 68px; border-color: var(--ink); }
.rostos.varios .foto + .foto { margin-left: -22px; }
.rostos.varios .foto:hover, .rostos.varios .foto:focus-visible { z-index: 5 !important; transform: translateY(-3px); }
.foto:hover, .foto:focus-visible { border-color: var(--gold) !important; outline: none; }
/* mais de 2 vozes: os 2 primeiros rostos + um selo "+N" (cabe no cartão) */
.mais {
  display: grid; place-items: center; width: 30px; height: 30px; margin-left: -12px; align-self: flex-end;
  border-radius: 50%; border: 2px solid var(--ink); background: var(--ink-2); color: var(--cream);
  font-size: 11px; font-weight: 800; position: relative; z-index: 4;
}
/* nome do dublador ao passar o mouse (ou focar pelo teclado), abaixo do rosto */
.foto::after {
  content: attr(data-nome); position: absolute; top: calc(100% + 4px); left: 50%; transform: translateX(-50%); z-index: 6;
  padding: 4px 8px; border-radius: 6px; background: rgba(10, 8, 5, 0.94); color: var(--cream);
  font-size: 11px; font-weight: 700; white-space: nowrap; pointer-events: none; opacity: 0; transition: opacity 0.15s;
}
.foto:hover::after, .foto:focus-visible::after { opacity: 1; }
.nome, .estudio { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.nome { font-size: 13px; line-height: 1.3; }
.papel { max-width: 100%; color: var(--muted); font-size: 11.5px; line-height: 1.35; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.estudio { color: var(--gold); font-size: 10.5px; font-weight: 700; line-height: 1.5; }
@media (max-width: 560px) {
  .voz { grid-template-rows: 84px auto auto auto; }
  .rostos { height: 84px; }
  .foto { width: 78px; height: 78px; }
  .rostos.varios .foto { width: 58px; height: 58px; }
  .rostos.varios .foto + .foto { margin-left: -18px; }
}
</style>
