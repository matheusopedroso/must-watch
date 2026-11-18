<script setup>
import CaixaAviso from '@/components/CaixaAviso.vue'
import { idDaPessoa } from '@/utils/pessoaLocal'
/*
 * Transfere dublagens de uma pessoa (a da página) para outra, em lote — e as obras em que ela fez
 * vozes adicionais (utils/vozesAdicionais.js), que vão junto na mesma lista.
 * Uso típico: a importação ligou um homônimo errado em várias obras.
 */
import { computed, ref, watch } from 'vue'
import FotoPessoa from '@/components/FotoPessoa.vue'
import ModalBase from '@/components/ModalBase.vue'
import { useBuscaDePessoa } from '@/composables/useBuscaDePessoa'
import { imagem } from '@/services/tmdb/imagens'
import { idLocalDe } from '@/utils/pessoaLocal'

const props = defineProps({
  aberto: { type: Boolean, default: false },
  origem: { type: Object, default: null },   // { id, nome, foto }
  obras: { type: Array, default: () => [] }, // entradas do índice do dublador
  vozes: { type: Array, default: () => [] }, // obras de vozes adicionais (dubladores/{id}.vozesAdicionais)
})
const emit = defineEmits(['confirmar', 'fechar'])

const texto = ref('')
const destino = ref(null)
const erro = ref('')
const salvando = ref(false)
const modoLocal = ref(false)
// a mesma busca de "trocar dublador": dubladores do app (inclusive sem TMDB), pessoas sem TMDB
// e TMDB, com a foto do cadastro; "#123" busca o id do TMDB (composables/useBuscaDePessoa.js).
// No modo "cadastrar sem TMDB" o campo é só o nome: não busca.
const { resultados, buscando, erro: erroBusca, limpar: limparBusca } = useBuscaDePessoa(computed(() => (modoLocal.value ? '' : texto.value)))
const marcadas = ref(new Set())

const chaveDe = (o) => `${o.chave}|${o.atorId}`
const chaveDaVoz = (v) => `voz|${v.chave}`
// as dublagens (ator × obra) e, no fim, as obras de vozes adicionais: marcadas pela mesma chave
const itens = computed(() => [
  ...props.obras.map((o) => ({ k: chaveDe(o), titulo: o.titulo, poster: o.poster, obra: o })),
  ...props.vozes.map((v) => ({ k: chaveDaVoz(v), titulo: v.titulo, poster: v.poster, voz: v })),
])
const selecionadas = computed(() => itens.value.filter((i) => marcadas.value.has(i.k)))

watch(() => props.aberto, (v) => {
  if (!v) return
  texto.value = ''
  limparBusca()
  destino.value = null
  erro.value = ''
  salvando.value = false
  modoLocal.value = false
  marcadas.value = new Set(itens.value.map((i) => i.k))
})



function identidadePessoa(p) {
  if (!p) return null
  if (p.local) return String(p.local)
  if (p.id !== null && p.id !== undefined && p.id !== '') return `tmdb:${Number(p.id)}`
  return null
}

function identidadeOrigem() {
  if (props.origem?.local) return String(props.origem.local)
  if (props.origem?.id !== null && props.origem?.id !== undefined && props.origem?.id !== '') {
    return `tmdb:${Number(props.origem.id)}`
  }
  return null
}

function escolher(p) {
  if (identidadePessoa(p) && identidadePessoa(p) === identidadeOrigem()) {
    erro.value = 'Escolha uma pessoa diferente desta página.'
    return
  }
  destino.value = p
  limparBusca()
  texto.value = ''
  erro.value = ''
}

function escolherLocal() {
  const nome = texto.value.trim().replace(/\s+/g, ' ')
  if (nome.length < 3) {
    erro.value = 'Informe pelo menos 3 caracteres para cadastrar a pessoa.'
    return
  }

  const local = idLocalDe(nome)
  const origemLocal = props.origem?.local || (props.origem?.nome ? idLocalDe(props.origem.nome) : null)
  if (local && local === origemLocal) {
    erro.value = 'Escolha uma pessoa diferente desta página.'
    return
  }

  destino.value = { id: null, local, nome, foto: null }
  limparBusca()
  texto.value = ''
  modoLocal.value = false
  erro.value = ''
}

function trocarModoLocal() {
  limparBusca()
  erro.value = ''
  texto.value = ''
  modoLocal.value = true
}

function alternar(k) {
  const novas = new Set(marcadas.value)
  if (novas.has(k)) novas.delete(k)
  else novas.add(k)
  marcadas.value = novas
}

function todas(marcar) {
  marcadas.value = marcar ? new Set(itens.value.map((i) => i.k)) : new Set()
}

function confirmar() {
  if (!destino.value || !selecionadas.value.length || salvando.value) return
  salvando.value = true
  emit('confirmar', {
    destino: destino.value,
    chaves: selecionadas.value.filter((i) => i.obra).map((i) => i.k),
    vozes: selecionadas.value.filter((i) => i.voz).map((i) => i.voz.chave),
  })
}
</script>

<template>
  <ModalBase :aberto="aberto" :camada="260" rotulo="Transferir dublagens" @fechar="emit('fechar')">
    <h2 class="titulo-modal">Transferir dublagens</h2>
    <p class="descricao-modal">
      Passa as dublagens de <b>{{ origem?.nome }}</b>
      <small v-if="origem?.id">#{{ origem.id }}</small>
      <small v-else>pessoa do app</small>
      para outra pessoa.
      Estúdio e temporadas são mantidos.
    </p>

    <!-- 1. Pessoa certa -->
    <label class="rotulo">Transferir para</label>
    <div v-if="destino" class="pessoa escolhida">
      <FotoPessoa :foto="destino.fotoExibir || destino.foto" :pessoa-id="idDaPessoa(destino)" :alt="destino.nome" :tamanho="40" />
      <span class="nome">
        {{ destino.nome }}
        <small>{{ destino.id ? `TMDB #${destino.id}` : 'sem TMDB · pessoa do app' }}</small>
      </span>
      <button class="link" type="button" @click="destino = null">Trocar</button>
    </div>
    <template v-else>
      <input
        v-model="texto"
        class="campo"
        type="search"
        :placeholder="modoLocal ? 'Nome da pessoa sem TMDB' : 'Nome ou id do TMDB da pessoa certa'"
        autocomplete="off"
      />
      <p v-if="buscando" class="aviso">Buscando…</p>
      <CaixaAviso v-if="erro || erroBusca" class="m-t-default" tipo="erro">{{ erro || erroBusca }}</CaixaAviso>
      <div v-if="!modoLocal && resultados.length" class="lista-pessoas">
        <button v-for="p in resultados" :key="p.local || `tmdb-${p.id}`" class="pessoa" type="button" @click="escolher(p)">
          <FotoPessoa :foto="p.fotoExibir" :pessoa-id="idDaPessoa(p)" :alt="p.nome" :tamanho="40" />
          <span class="nome">{{ p.nome }} <small>{{ p.local ? 'pessoa do app · sem TMDB' : `TMDB #${p.id}` }}{{ p.obras ? ` · ${p.obras} ${p.obras === 1 ? 'título' : 'títulos'}` : '' }}</small></span>
        </button>
      </div>
      <button v-if="!modoLocal" class="usar-local" type="button" @click="trocarModoLocal">
        Não está no TMDB? <strong>Cadastrar pessoa sem TMDB</strong>
      </button>
      <button v-else class="usar-local voltar-tmdb" type="button" @click="modoLocal = false; texto = ''; erro = ''">
        ← Buscar novamente no TMDB
      </button>
      <button v-if="modoLocal && texto.trim().length >= 3" class="pessoa pessoa-local" type="button" @click="escolherLocal">
        <FotoPessoa sem-cadastro :tamanho="40" />
        <span class="nome">Usar “{{ texto.trim() }}” <small>pessoa do app · sem TMDB</small></span>
      </button>
    </template>

    <!-- 2. O que transferir -->
    <div class="obras-topo d-flex align-center justify-between m-t-default">
      <span class="rotulo">Dublagens ({{ selecionadas.length }} de {{ itens.length }})</span>
      <span class="d-flex gap-default">
        <button class="link" type="button" @click="todas(true)">Todas</button>
        <button class="link" type="button" @click="todas(false)">Nenhuma</button>
      </span>
    </div>
    <div class="obras">
      <label v-for="i in itens" :key="i.k" class="obra" :class="{ marcada: marcadas.has(i.k) }">
        <input type="checkbox" :checked="marcadas.has(i.k)" @change="alternar(i.k)" />
        <img v-if="i.poster" :src="imagem(i.poster, 'm')" alt="" loading="lazy" />
        <div v-else class="sem-poster" aria-hidden="true"></div>
        <span class="obra-info">
          <strong>{{ i.titulo }}</strong>
          <span v-if="i.obra">Voz de {{ i.obra.atorNome }}<template v-if="i.obra.personagem"> como {{ i.obra.personagem }}</template></span>
          <span v-else>Vozes adicionais</span>
        </span>
      </label>
    </div>

    <button
      class="btn-principal w-full m-t-default"
      type="button"
      :disabled="!destino || !selecionadas.length || salvando"
      @click="confirmar"
    >
      {{ salvando ? 'Transferindo…' : destino ? `Transferir ${selecionadas.length} para ${destino.nome}` : 'Escolha a pessoa certa' }}
    </button>
  </ModalBase>
</template>

<style scoped>
small { color: var(--muted); font-weight: 400; font-size: var(--texto-min); }
.rotulo { display: block; margin: 0 4px 8px; color: var(--muted); font-size: var(--texto-min); letter-spacing: 0.1em; text-transform: uppercase; }
.aviso { font-size: 0.75rem; color: var(--muted); margin: 8px 4px 0; }
.lista-pessoas { display: grid; gap: 8px; margin-top: 8px; }
.usar-local { display: block; width: 100%; margin: 8px 0 0; padding: 8px 4px; border: 0; background: transparent; color: var(--muted); font: inherit; font-size: var(--texto-min); cursor: pointer; text-align: center; }
.usar-local strong { color: var(--gold); font-weight: 600; }
.usar-local:hover { color: var(--cream); }
.pessoa-local { margin-top: 8px; text-align: left; }
.voltar-tmdb { margin-top: 8px; }
.pessoa {
  display: flex; align-items: center; gap: 16px; width: 100%; padding: 8px 8px; border-radius: var(--raio-sx);
  font: inherit; color: inherit; text-align: left; cursor: pointer;
  background: rgba(var(--cream-rgb), 0.03); border: 1px solid rgba(var(--cream-rgb), 0.08);
}
.pessoa:hover { border-color: rgba(var(--gold-rgb), 0.46); }
.pessoa.escolhida { cursor: default; border-color: rgba(var(--selecao-rgb), 0.5); background: rgba(var(--selecao-rgb), 0.07); }
svg { width: 18px; height: 18px; stroke: var(--muted); stroke-width: 1.8; }
.nome { flex: 1; min-width: 0; font-family: var(--ui); font-size: 0.8125rem; font-weight: 700; }
.link { border: 0; background: none; padding: 0; color: var(--gold); font: inherit; font-size: 0.75rem; cursor: pointer; text-decoration: underline; }
.obras-topo .rotulo { margin-bottom: 0; }
.obras { display: grid; gap: 8px; margin-top: 8px; max-height: min(38vh, 360px); overflow-y: auto; overscroll-behavior: contain; }
.obra {
  display: grid; grid-template-columns: auto 34px minmax(0, 1fr); align-items: center; gap: 8px;
  padding: 8px 8px; border-radius: var(--raio-sx); cursor: pointer;
  background: rgba(var(--cream-rgb), 0.03); border: 1px solid rgba(var(--cream-rgb), 0.08);
}
.obra.marcada { border-color: rgba(var(--selecao-rgb), 0.4); background: rgba(var(--selecao-rgb), 0.05); }
.obra img, .sem-poster { width: 34px; aspect-ratio: 2 / 3; border-radius: var(--raio-sx); object-fit: cover; background: var(--ink-2); }
.obra-info { min-width: 0; display: grid; gap: 4px; }
.obra-info strong { font-size: 0.7812rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.obra-info span { color: var(--muted); font-size: var(--texto-min); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
</style>
