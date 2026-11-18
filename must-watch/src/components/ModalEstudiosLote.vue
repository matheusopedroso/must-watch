<script setup>
/*
 * Estúdio em lote: define o estúdio de vários dubladores de uma obra de uma vez
 * (ex.: a importação separou os dubladores, mas a página não informava o estúdio).
 * Grava tudo num lote só (dublagens/{obra} + índices), mexendo apenas no campo estudio.
 */
import EstadoVazio from '@/components/EstadoVazio.vue'
import CaixaAviso from '@/components/CaixaAviso.vue'
import { computed, ref, watch } from 'vue'
import FotoPessoa from '@/components/FotoPessoa.vue'
import ModalBase from '@/components/ModalBase.vue'
import SeletorEstudio from '@/components/SeletorEstudio.vue'
import { limparNomeEstudio } from '@/utils/nomeEstudio'
import { useDublagensStore } from '@/stores/dublagens'
import { useEstudiosStore } from '@/stores/estudios'
import { usePessoasStore } from '@/stores/pessoas'
import { idDaPessoa } from '@/utils/pessoaLocal'
import { nomeParaExibir } from '@/services/nomesLatinos'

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

// immediate: o modal baixa no primeiro uso e já monta aberto (sem isso, a 1ª abertura vinha sem preparar)
watch(() => props.aberto, (aberto) => {
  if (!aberto) return
  erro.value = ''
  // começa com os que estão sem estúdio; sugere o estúdio que já aparece na obra, se houver um só
  marcados.value = new Set(semEstudio.value.map((l) => l.chave))
  const usados = [...new Set(linhas.value.map((l) => limparNomeEstudio(l.dublador.estudio)).filter(Boolean))]
  estudio.value = usados.length === 1 ? usados[0] : ''
  const ids = linhas.value.map((l) => idDaPessoa(l.dublador)).filter(Boolean)
  if (ids.length) pessoas.carregarVarios(ids)
}, { immediate: true })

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
        .map((d, i) => (indices.has(i) ? { ...d, estudio: nomeEstudio.value, estudios: null } : d)),
    }))
    const r = await dublagens.definirLote(props.midia.chave, entradas, props.midia)
    if (!(r === true || r?.ok)) {
      erro.value = r?.aviso || 'Não foi possível salvar agora. Tente de novo.'
      return
    }
    emit('concluido', { total: mudancas.value.length, estudio: nomeEstudio.value, aviso: r?.aviso || null })
  } finally {
    salvando.value = false
  }
}
</script>

<template>
  <ModalBase :aberto="aberto" :camada="260" rotulo="Estúdio em lote" @fechar="emit('fechar')">
    <h2 class="titulo-modal">Estúdio em lote</h2>
    <p class="descricao-modal">
      Escolha o estúdio e marque os dubladores de <i>{{ midia?.titulo }}</i> que receberão esse estúdio.
    </p>

    <label class="rotulo">Estúdio</label>
    <SeletorEstudio v-model="estudio" />

    <template v-if="linhas.length">
      <div class="previa-topo">
        <span>{{ marcados.size }} de {{ linhas.length }} selecionados</span>
        <div class="atalhos">
          <button class="pilula" v-if="semEstudio.length && semEstudio.length !== linhas.length" type="button" @click="marcar(semEstudio)">Sem estúdio ({{ semEstudio.length }})</button>
          <button class="pilula" type="button" @click="marcar(linhas)">Todos</button>
          <button class="pilula" type="button" @click="marcar([])">Nenhum</button>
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
          <FotoPessoa :foto="fotoDe(l.dublador)" :pessoa-id="idDaPessoa(l.dublador)" :alt="l.dublador?.nome" :tamanho="40" />
          <div class="previa-info">
            <strong>{{ l.dublador.nome }}</strong>
            <span>{{ [l.ator.personagem, nomeParaExibir(l.ator)].filter(Boolean).join(' · ') }}</span>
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
    <EstadoVazio v-else compacto texto="Esta obra ainda não tem dubladores cadastrados." />

    <CaixaAviso v-if="erro" class="m-t-default" tipo="erro">{{ erro }}</CaixaAviso>

    <div class="acoes">
      <button class="btn-secundario medio" type="button" :disabled="salvando" @click="emit('fechar')">Cancelar</button>
      <button class="btn-principal medio" type="button" :aria-busy="salvando" :disabled="salvando || !nomeEstudio || !mudancas.length" @click="aplicar">
        {{ salvando ? 'Salvando…' : mudancas.length ? `Aplicar em ${mudancas.length}` : 'Aplicar' }}
      </button>
    </div>
  </ModalBase>
</template>

<style scoped>
.rotulo { display: block; margin-bottom: 8px; color: var(--muted); font-size: 0.6875rem; letter-spacing: 0.1em; text-transform: uppercase; }
.atalhos { display: flex; flex-wrap: wrap; gap: 8px; }
.previa-estudio { color: var(--teal) !important; }
.previa-estudio.vazio { color: var(--erro) !important; }
.previa-estudio b { color: var(--gold); }
.aviso { font-size: 0.75rem; color: var(--muted); margin: 16px 4px 0; text-align: center; }
.acoes { display: flex; justify-content: flex-end; gap: 8px; margin-top: 16px; }
</style>
