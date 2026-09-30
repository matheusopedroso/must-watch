<script setup>
/*
 * Transfere dublagens de uma pessoa (a da página) para outra, em lote.
 * Uso típico: a importação ligou um homônimo errado em várias obras.
 */
import { computed, ref, watch } from 'vue'
import { watchDebounced } from '@vueuse/core'
import ModalBase from '@/components/ModalBase.vue'
import { buscarAtores, detalhesAtor, imagem } from '@/services/tmdb'
import { buscarPessoasLocaisFirebase, carregarPessoasDesativadasFirebase } from '@/services/firebase'
import { idLocalDe } from '@/utils/pessoaLocal'

const props = defineProps({
  aberto: { type: Boolean, default: false },
  origem: { type: Object, default: null },   // { id, nome, foto }
  obras: { type: Array, default: () => [] }, // entradas do índice do dublador
})
const emit = defineEmits(['confirmar', 'fechar'])

const texto = ref('')
const resultados = ref([])
const buscaToken = ref(0)
const buscando = ref(false)
const destino = ref(null)
const erro = ref('')
const salvando = ref(false)
const modoLocal = ref(false)
const marcadas = ref(new Set())

const chaveDe = (o) => `${o.chave}|${o.atorId}`
const selecionadas = computed(() => props.obras.filter((o) => marcadas.value.has(chaveDe(o))))

watch(() => props.aberto, (v) => {
  if (!v) return
  texto.value = ''
  resultados.value = []
  destino.value = null
  erro.value = ''
  salvando.value = false
  modoLocal.value = false
  marcadas.value = new Set(props.obras.map(chaveDe))
})

// Aceita nome (busca no TMDB) ou o id numérico da pessoa certa
watchDebounced(texto, async (valor) => {
  if (modoLocal.value) return
  const busca = valor.trim().replace(/^#/, '')
  erro.value = ''
  const meuToken = ++buscaToken.value
  if (/^\d+$/.test(busca)) {
    buscando.value = true
    try {
      const p = await detalhesAtor(Number(busca))
      if (meuToken !== buscaToken.value) return
      if (texto.value.trim().replace(/^#/, '') === busca) resultados.value = [{ id: p.id, nome: p.nome, foto: p.foto }]
    } catch {
      if (meuToken === buscaToken.value) {
        resultados.value = []
        erro.value = 'Nenhuma pessoa com esse id no TMDB.'
      }
    } finally {
      if (meuToken === buscaToken.value) buscando.value = false
    }
    return
  }
  if (busca.length < 2) { resultados.value = []; return }

  buscando.value = true
  try {
    const [tmdb, locais, desativadas] = await Promise.all([
      busca.length >= 3 ? buscarAtores(busca) : Promise.resolve([]),
      buscarPessoasLocaisFirebase(busca, 8),
      carregarPessoasDesativadasFirebase().catch(() => ({})), // com cache: homônimos desativados não aparecem
    ])
    if (meuToken !== buscaToken.value || texto.value.trim() !== valor.trim()) return

    const idsTmdb = new Set(tmdb.map((p) => String(p.id)))
    const locaisSemDuplicata = locais.filter((p) => !idsTmdb.has(String(p.local)))
    resultados.value = [...tmdb.filter((p) => !desativadas[String(p.id)]), ...locaisSemDuplicata]
  } catch {
    if (meuToken === buscaToken.value) resultados.value = []
  } finally {
    if (meuToken === buscaToken.value) buscando.value = false
  }
}, { debounce: 400 })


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
  resultados.value = []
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
  resultados.value = []
  texto.value = ''
  modoLocal.value = false
  erro.value = ''
}

function trocarModoLocal() {
  resultados.value = []
  erro.value = ''
  texto.value = ''
  modoLocal.value = true
}

function alternar(o) {
  const novas = new Set(marcadas.value)
  const k = chaveDe(o)
  if (novas.has(k)) novas.delete(k)
  else novas.add(k)
  marcadas.value = novas
}

function todas(marcar) {
  marcadas.value = marcar ? new Set(props.obras.map(chaveDe)) : new Set()
}

function confirmar() {
  if (!destino.value || !selecionadas.value.length || salvando.value) return
  salvando.value = true
  emit('confirmar', { destino: destino.value, chaves: selecionadas.value.map(chaveDe) })
}
</script>

<template>
  <ModalBase :aberto="aberto" :camada="260" rotulo="Transferir dublagens" @fechar="emit('fechar')">
    <h2 class="titulo-modal">Transferir dublagens</h2>
    <p class="descricao">
      Passa as dublagens de <b>{{ origem?.nome }}</b>
      <small v-if="origem?.id">#{{ origem.id }}</small>
      <small v-else>pessoa do app</small>
      para outra pessoa.
      Estúdio e temporadas são mantidos.
    </p>

    <!-- 1. Pessoa certa -->
    <label class="rotulo">Transferir para</label>
    <div v-if="destino" class="pessoa escolhida">
      <img v-if="destino.foto" :src="imagem(destino.foto, 'm')" alt="" />
      <div v-else class="sem-foto" aria-hidden="true">
        <svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg>
      </div>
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
      <p v-if="erro" class="erro">{{ erro }}</p>
      <div v-if="resultados.length" class="lista-pessoas">
        <button v-for="p in resultados" :key="p.local || `tmdb-${p.id}`" class="pessoa" type="button" @click="escolher(p)">
          <img v-if="p.foto" :src="imagem(p.foto, 'm')" alt="" loading="lazy" />
          <div v-else class="sem-foto" aria-hidden="true">
            <svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg>
          </div>
          <span class="nome">{{ p.nome }} <small>{{ p.local ? 'pessoa do app · sem TMDB' : `TMDB #${p.id}` }}</small></span>
        </button>
      </div>
      <button v-if="!modoLocal" class="usar-local" type="button" @click="trocarModoLocal">
        Não está no TMDB? <strong>Cadastrar pessoa sem TMDB</strong>
      </button>
      <button v-else class="usar-local voltar-tmdb" type="button" @click="modoLocal = false; texto = ''; erro = ''">
        ← Buscar novamente no TMDB
      </button>
      <button v-if="modoLocal && texto.trim().length >= 3" class="pessoa pessoa-local" type="button" @click="escolherLocal">
        <div class="sem-foto" aria-hidden="true">
          <svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg>
        </div>
        <span class="nome">Usar “{{ texto.trim() }}” <small>pessoa do app · sem TMDB</small></span>
      </button>
    </template>

    <!-- 2. O que transferir -->
    <div class="obras-topo">
      <span class="rotulo">Dublagens ({{ selecionadas.length }} de {{ obras.length }})</span>
      <span class="acoes-todas">
        <button class="link" type="button" @click="todas(true)">Todas</button>
        <button class="link" type="button" @click="todas(false)">Nenhuma</button>
      </span>
    </div>
    <div class="obras">
      <label v-for="o in obras" :key="chaveDe(o)" class="obra" :class="{ marcada: marcadas.has(chaveDe(o)) }">
        <input type="checkbox" :checked="marcadas.has(chaveDe(o))" @change="alternar(o)" />
        <img v-if="o.poster" :src="imagem(o.poster, 'm')" alt="" loading="lazy" />
        <div v-else class="sem-poster" aria-hidden="true"></div>
        <span class="obra-info">
          <strong>{{ o.titulo }}</strong>
          <span>Voz de {{ o.atorNome }}<template v-if="o.personagem"> como {{ o.personagem }}</template></span>
        </span>
      </label>
    </div>

    <button
      class="confirmar"
      type="button"
      :disabled="!destino || !selecionadas.length || salvando"
      @click="confirmar"
    >
      {{ salvando ? 'Transferindo…' : destino ? `Transferir ${selecionadas.length} para ${destino.nome}` : 'Escolha a pessoa certa' }}
    </button>
  </ModalBase>
</template>

<style scoped>
.titulo-modal { font-family: var(--display); font-weight: 700; font-size: 24px; margin: 8px 0; text-align: center; }
.descricao { font-size: 12px; color: var(--muted); text-align: center; line-height: 1.6; margin: 0 0 18px; }
.descricao b { color: var(--cream); }
small { color: var(--muted); font-weight: 400; font-size: 10.5px; }
.rotulo { display: block; margin: 0 2px 8px; color: var(--muted); font-size: 11px; letter-spacing: 0.1em; text-transform: uppercase; }
.campo {
  width: 100%; box-sizing: border-box; background: rgba(244, 237, 224, 0.05);
  border: 1px solid rgba(244, 237, 224, 0.14); border-radius: 999px;
  padding: 12px 16px; color: var(--cream); font-family: var(--ui); font-size: 13px; outline: none;
}
.campo:focus { border-color: var(--gold); }
.aviso { font-size: 12px; color: var(--muted); margin: 10px 4px 0; }
.erro { font-size: 12px; color: #d98a78; margin: 10px 4px 0; }
.lista-pessoas { display: grid; gap: 6px; margin-top: 10px; }
.usar-local { display: block; width: 100%; margin: 10px 0 0; padding: 8px 4px; border: 0; background: transparent; color: var(--muted); font: inherit; font-size: 11px; cursor: pointer; text-align: center; }
.usar-local strong { color: var(--gold); font-weight: 600; }
.usar-local:hover { color: var(--cream); }
.pessoa-local { margin-top: 10px; text-align: left; }
.voltar-tmdb { margin-top: 6px; }
.pessoa {
  display: flex; align-items: center; gap: 12px; width: 100%; padding: 8px 10px; border-radius: 12px;
  font: inherit; color: inherit; text-align: left; cursor: pointer;
  background: rgba(244, 237, 224, 0.03); border: 1px solid rgba(244, 237, 224, 0.08);
}
.pessoa:hover { border-color: rgba(232, 184, 75, 0.46); }
.pessoa.escolhida { cursor: default; border-color: rgba(232, 184, 75, 0.5); background: rgba(232, 184, 75, 0.07); }
.pessoa img, .sem-foto { width: 40px; height: 40px; flex: 0 0 auto; border-radius: 50%; object-fit: cover; background: var(--ink-2); display: grid; place-items: center; }
svg { width: 18px; height: 18px; fill: none; stroke: var(--muted); stroke-width: 1.8; stroke-linecap: round; }
.nome { flex: 1; min-width: 0; font-family: var(--ui); font-size: 13px; font-weight: 700; }
.link { border: 0; background: none; padding: 0; color: var(--gold); font: inherit; font-size: 12px; cursor: pointer; text-decoration: underline; }
.obras-topo { display: flex; align-items: center; justify-content: space-between; margin-top: 18px; }
.obras-topo .rotulo { margin-bottom: 0; }
.acoes-todas { display: flex; gap: 12px; }
.obras { display: grid; gap: 6px; margin-top: 8px; max-height: min(38vh, 360px); overflow-y: auto; overscroll-behavior: contain; }
.obra {
  display: grid; grid-template-columns: auto 34px minmax(0, 1fr); align-items: center; gap: 10px;
  padding: 7px 10px; border-radius: 12px; cursor: pointer;
  background: rgba(244, 237, 224, 0.03); border: 1px solid rgba(244, 237, 224, 0.08);
}
.obra.marcada { border-color: rgba(232, 184, 75, 0.4); background: rgba(232, 184, 75, 0.05); }
.obra input { accent-color: var(--gold); width: 16px; height: 16px; }
.obra img, .sem-poster { width: 34px; aspect-ratio: 2 / 3; border-radius: 5px; object-fit: cover; background: var(--ink-2); }
.obra-info { min-width: 0; display: grid; gap: 2px; }
.obra-info strong { font-size: 12.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.obra-info span { color: var(--muted); font-size: 11px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.confirmar {
  display: block; width: 100%; margin-top: 16px; padding: 14px; border: 0; border-radius: 999px;
  background: linear-gradient(180deg, var(--gold), #d9a63a); color: #231803;
  font-family: var(--ui); font-weight: 700; font-size: 12px; letter-spacing: 0.06em; cursor: pointer;
}
.confirmar:disabled { opacity: 0.5; cursor: default; }
</style>
