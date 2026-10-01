<script setup>
/*
 * Estúdio em lote: define o estúdio de vários dubladores de uma obra de uma vez
 * (ex.: a importação separou os dubladores, mas a página não informava o estúdio).
 * Grava tudo num lote só (dublagens/{obra} + índices), mexendo apenas no campo estudio.
 */
import { computed, ref, watch } from 'vue'
import ModalBase from '@/components/ModalBase.vue'
import SeletorEstudio from '@/components/SeletorEstudio.vue'
import { imagem } from '@/services/tmdb'
import { limparNomeEstudio } from '@/services/firebase'
import { useDublagensStore } from '@/stores/dublagens'
import { useEstudiosStore } from '@/stores/estudios'
import { usePessoasStore } from '@/stores/pessoas'
import { idDaPessoa } from '@/utils/pessoaLocal'

const props = defineProps({
  aberto: { type: Boolean, default: false },
  midia: { type: Object, default: null },
  elenco: { type: Array, default: () => [] }, // principais + demais (para nome/foto/personagem do ator)
})
const emit = defineEmits(['concluido', 'fechar'])

const dublagens = useDublagensStore()
const estudios = useEstudiosStore()
const pessoas = usePessoasStore()

const estudio = ref('')
const marcados = ref(new Set())
const salvando = ref(false)
const erro = ref('')

// uma linha por dublador de cada ator: { chave, atorId, indice, ator, dublador }
const linhas = computed(() => {
  const chaveObra = props.midia?.chave
  if (!chaveObra) return []
  const porId = new Map(props.elenco.filter((p) => p?.id).map((p) => [String(p.id), p]))
  const saida = []
  for (const atorId of Object.keys(dublagens.dados?.[chaveObra] || {})) {
    const ator = porId.get(atorId)
    if (!ator) continue // sem o ator no elenco não dá para regravar o índice com nome/personagem
    dublagens.dubladoresDe(chaveObra, atorId).forEach((d, indice) => {
      saida.push({ chave: `${atorId}|${indice}`, atorId, indice, ator, dublador: d })
    })
  }
  return saida.sort((a, b) => Number(Boolean(a.dublador.estudio)) - Number(Boolean(b.dublador.estudio))
    || a.dublador.nome.localeCompare(b.dublador.nome, 'pt-BR'))
})
const semEstudio = computed(() => linhas.value.filter((l) => !l.dublador.estudio))
const fotoDe = (d) => pessoas.fotoFinal(idDaPessoa(d), d.foto)

watch(() => props.aberto, (aberto) => {
  if (!aberto) return
  erro.value = ''
  // começa com os que estão sem estúdio; sugere o estúdio que já aparece na obra, se houver um só
  marcados.value = new Set(semEstudio.value.map((l) => l.chave))
  const usados = [...new Set(linhas.value.map((l) => limparNomeEstudio(l.dublador.estudio)).filter(Boolean))]
  estudio.value = usados.length === 1 ? usados[0] : ''
  const ids = linhas.value.map((l) => idDaPessoa(l.dublador)).filter(Boolean)
  if (ids.length) pessoas.carregarVarios(ids)
})

function alternar(chave) {
  const novo = new Set(marcados.value)
  if (novo.has(chave)) novo.delete(chave)
  else novo.add(chave)
  marcados.value = novo
}
const marcar = (lista) => { marcados.value = new Set(lista.map((l) => l.chave)) }

const nomeEstudio = computed(() => limparNomeEstudio(estudio.value))
const mudancas = computed(() => linhas.value.filter((l) =>
  marcados.value.has(l.chave) && limparNomeEstudio(l.dublador.estudio) !== nomeEstudio.value))

async function aplicar() {
  if (!nomeEstudio.value || !mudancas.value.length || salvando.value) return
  salvando.value = true
  erro.value = ''
  try {
    await estudios.adicionar(nomeEstudio.value) // garante o estúdio na lista do seletor
    // agrupa por ator: cada ator regrava a própria lista inteira, só com o estúdio trocado
    const porAtor = new Map()
    for (const l of mudancas.value) {
      if (!porAtor.has(l.atorId)) porAtor.set(l.atorId, { ator: l.ator, indices: new Set() })
      porAtor.get(l.atorId).indices.add(l.indice)
    }
    const entradas = [...porAtor.entries()].map(([atorId, { ator, indices }]) => ({
      ator: { id: ator.id, nome: ator.nome, foto: ator.foto || null, personagem: ator.personagem || null },
      lista: dublagens.dubladoresDe(props.midia.chave, atorId)
        .map((d, i) => (indices.has(i) ? { ...d, estudio: nomeEstudio.value } : d)),
    }))
    const ok = await dublagens.definirLote(props.midia.chave, entradas, props.midia)
    if (!ok) {
      erro.value = 'Não foi possível salvar agora. Tente de novo.'
      return
    }
    emit('concluido', { total: mudancas.value.length, estudio: nomeEstudio.value })
  } finally {
    salvando.value = false
  }
}
</script>

<template>
  <ModalBase :aberto="aberto" :camada="260" rotulo="Estúdio em lote" @fechar="emit('fechar')">
    <h2 class="titulo-modal">Estúdio em lote</h2>
    <p class="descricao">
      Escolha o estúdio e marque os dubladores de <i>{{ midia?.titulo }}</i> que receberão esse estúdio.
    </p>

    <label class="rotulo">Estúdio</label>
    <SeletorEstudio v-model="estudio" />

    <template v-if="linhas.length">
      <div class="previa-topo">
        <span>{{ marcados.size }} de {{ linhas.length }} selecionados</span>
        <div class="atalhos">
          <button v-if="semEstudio.length && semEstudio.length !== linhas.length" type="button" @click="marcar(semEstudio)">Sem estúdio ({{ semEstudio.length }})</button>
          <button type="button" @click="marcar(linhas)">Todos</button>
          <button type="button" @click="marcar([])">Nenhum</button>
        </div>
      </div>

      <div class="previa">
        <label
          v-for="l in linhas"
          :key="l.chave"
          class="previa-item"
          :class="{ marcada: marcados.has(l.chave) }"
        >
          <input type="checkbox" :checked="marcados.has(l.chave)" @change="alternar(l.chave)" />
          <img v-if="fotoDe(l.dublador)" :src="imagem(fotoDe(l.dublador), 'm')" alt="" />
          <div v-else class="sem-foto">
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg>
          </div>
          <div class="previa-info">
            <strong>{{ l.dublador.nome }}</strong>
            <span>{{ [l.ator.personagem, l.ator.nome].filter(Boolean).join(' · ') }}</span>
            <span class="previa-estudio" :class="{ vazio: !l.dublador.estudio }">
              {{ l.dublador.estudio || 'Sem estúdio' }}
              <template v-if="marcados.has(l.chave) && nomeEstudio && limparNomeEstudio(l.dublador.estudio) !== nomeEstudio">
                → <b>{{ nomeEstudio }}</b>
              </template>
            </span>
          </div>
        </label>
      </div>
    </template>
    <p v-else class="aviso">Esta obra ainda não tem dubladores cadastrados.</p>

    <p v-if="erro" class="erro">{{ erro }}</p>

    <div class="acoes">
      <button class="btn gray small" type="button" :disabled="salvando" @click="emit('fechar')">Cancelar</button>
      <button class="btn primary small" type="button" :disabled="salvando || !nomeEstudio || !mudancas.length" @click="aplicar">
        {{ salvando ? 'Salvando…' : mudancas.length ? `Aplicar em ${mudancas.length}` : 'Aplicar' }}
      </button>
    </div>
  </ModalBase>
</template>

<style scoped>
.titulo-modal { font-family: var(--display); font-weight: 700; font-size: 24px; margin: 8px 0; text-align: center; }
.descricao { font-size: 12px; color: var(--muted); text-align: center; line-height: 1.6; margin: 0 0 16px; }
.rotulo { display: block; margin-bottom: 6px; color: var(--muted); font-size: 11px; letter-spacing: 0.1em; text-transform: uppercase; }
.previa-topo { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; margin: 16px 2px 8px; color: var(--muted); font-size: 12px; }
.atalhos { display: flex; flex-wrap: wrap; gap: 6px; }
.atalhos button {
  padding: 4px 10px; border-radius: 999px; border: 1px solid rgba(244, 237, 224, 0.14); background: none;
  color: var(--muted); font-family: var(--ui); font-size: 11px; font-weight: 700; cursor: pointer;
}
.atalhos button:hover { color: var(--gold); border-color: rgba(232, 184, 75, 0.5); }
.previa { display: grid; gap: 6px; max-height: min(46vh, 460px); overflow-y: auto; overscroll-behavior: contain; }
.previa-item {
  display: grid; grid-template-columns: auto 40px minmax(0, 1fr); align-items: center; gap: 10px;
  padding: 8px 10px; border-radius: 12px; cursor: pointer;
  background: rgba(244, 237, 224, 0.03); border: 1px solid rgba(244, 237, 224, 0.08);
}
.previa-item.marcada { border-color: rgba(232, 184, 75, 0.46); background: rgba(232, 184, 75, 0.06); }
.previa-item input { accent-color: var(--gold); width: 16px; height: 16px; }
.previa-item img, .sem-foto { width: 40px; height: 40px; border-radius: 50%; object-fit: cover; background: var(--ink-2); display: grid; place-items: center; }
.sem-foto svg { width: 18px; height: 18px; fill: none; stroke: var(--muted); stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
.previa-info { min-width: 0; display: grid; gap: 1px; }
.previa-info strong { font-size: 13px; }
.previa-info span { color: var(--muted); font-size: 11.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.previa-estudio { color: var(--teal) !important; }
.previa-estudio.vazio { color: #d98a78 !important; }
.previa-estudio b { color: var(--gold); }
.aviso { font-size: 12px; color: var(--muted); margin: 16px 4px 0; text-align: center; }
.erro { font-size: 12px; color: #d98a78; margin: 12px 4px 0; }
.acoes { display: flex; justify-content: flex-end; gap: 8px; margin-top: 16px; }
</style>
