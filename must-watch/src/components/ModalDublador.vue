<script setup>
import IconeApp from '@/components/IconeApp.vue'
import { ROTULO_ORIGEM } from '@/utils/origemDublagem'
import { computed, nextTick, ref, watch } from 'vue'
import FotoPessoa from '@/components/FotoPessoa.vue'
import { watchDebounced } from '@vueuse/core'
import ModalBase from '@/components/ModalBase.vue'
import SeletorEstudio from '@/components/SeletorEstudio.vue'
import { buscarAtores } from '@/services/tmdb/busca'
import { buscarPessoasLocaisFirebase } from '@/services/firebase/pessoas'
import { limparTemporadas } from '@/utils/temporadas'
import { idDaPessoa } from '@/utils/pessoaLocal'
import { limparVersoesDoDublador, versoesDoDublador } from '@/utils/versoesDublagem'
import { usePessoasStore } from '@/stores/pessoas'
import { useUiStore } from '@/stores/ui'

const props = defineProps({
  aberto: { type: Boolean, default: false },
  ator: { type: Object, default: null },     // { id, nome, personagem, foto }
  titulo: { type: String, default: '' },     // nome da obra
  atuais: { type: Array, default: () => [] }, // dubladores já salvos
  temporadas: { type: Array, default: () => [] }, // números das temporadas (só séries)
  // versões da ficha ([{ id, rotulo, estudio }]); com mais de uma, cada dublador marca as dele
  versoes: { type: Array, default: () => [] },
})
const emit = defineEmits(['salvar', 'fechar'])

const lista = ref([])
const texto = ref('')
const resultados = ref([])
const buscando = ref(false)
const salvando = ref(false)
const trocando = ref(null)   // índice do dublador que está sendo substituído
const campoBusca = ref(null)

// foto do complemento local (ex.: puxada da wiki) para quem não tem foto no TMDB — só exibição
const pessoas = usePessoasStore()
const ui = useUiStore()
const fotoDe = (d) => pessoas.fotoFinal(idDaPessoa(d), d.foto)
watch(() => lista.value.map(idDaPessoa).filter(Boolean).join(','), (ids) => {
  if (ids) pessoas.carregarVarios(ids.split(','))
})

const varios = computed(() => lista.value.length > 1)
const mostrarTemporadas = computed(() => varios.value && props.temporadas.length > 1)
const mostrarVersoes = computed(() => props.versoes.length > 1)

// immediate: o modal baixa no primeiro uso e já monta aberto (sem isso, a 1ª abertura vinha sem preparar)
watch(() => props.aberto, (v) => {
  if (!v) return
  // versões: as marcadas; sem nenhuma, já vem sugerida pelo estúdio (salvar grava a sugestão)
  lista.value = props.atuais.map((d) => ({
    ...d, estudio: d.estudio || '', observacao: d.observacao || '', temporadas: limparTemporadas(d.temporadas),
    versoes: versoesDoDublador(d, props.versoes),
  }))
  texto.value = ''
  resultados.value = []
  salvando.value = false
  trocando.value = null
  pessoas.carregarDesativadas() // 1 leitura, com cache: esconde desativados da busca
}, { immediate: true })

watchDebounced(texto, async (valor) => {
  const busca = valor.trim()
  if (busca.length < 3) { resultados.value = []; return }
  buscando.value = true
  const [achadosTmdb, achadosLocais] = await Promise.all([
    buscarAtores(busca),
    buscarPessoasLocaisFirebase(busca, 8),
  ])
  if (texto.value.trim() === busca) {
    // desativados (homônimos, duplicados) não aparecem; os locais já vêm filtrados
    resultados.value = [...achadosTmdb, ...achadosLocais].filter((p) => !pessoas.estaDesativada(idDaPessoa(p)))
    // sem foto no TMDB/índice: procura no complemento local (ex.: foto puxada da wiki).
    // Só dos que vieram sem foto — o cache da store evita consultar de novo.
    const semFoto = resultados.value.filter((p) => !p.foto).map(idDaPessoa).filter(Boolean)
    if (semFoto.length) pessoas.carregarVarios(semFoto)
  }
  buscando.value = false
}, { debounce: 350 })

// Desativar direto da busca: some desta e das próximas buscas (reativa na página da pessoa)
async function desativar(p) {
  if (!(await ui.confirmar({
    grupo: p.local ? 'Dublador · sem TMDB' : `Dublador · TMDB #${p.id}`,
    titulo: `Desativar ${p.nome}?`,
    mensagem: 'A pessoa deixa de aparecer nas buscas de dublador e as importações não ligam mais dublagens a ela. As dublagens já salvas não mudam; dá para reativar na página da pessoa.',
    confirmar: 'Desativar',
    perigo: true,
  }))) return
  if (await pessoas.definirDesativada(idDaPessoa(p), p.nome, true)) {
    resultados.value = resultados.value.filter((r) => idDaPessoa(r) !== idDaPessoa(p))
  }
}

// ao trocar, a própria pessoa que está sendo substituída não conta como "na lista"
const jaNaLista = (p) => lista.value.some((d, i) => i !== trocando.value && (
  (p.local && d.local === p.local) ||
  (!p.local && p.id && d.id === p.id) ||
  (!p.local && !p.id && d.nome.toLowerCase() === p.nome.toLowerCase())))

function adicionar(pessoa) {
  if (!pessoa?.nome || jaNaLista(pessoa)) return
  if (trocando.value !== null) {
    // troca a pessoa, mantendo estúdio e temporadas já preenchidos
    const atual = lista.value[trocando.value]
    lista.value[trocando.value] = { ...atual, id: pessoa.id || null, local: pessoa.local || null, nome: pessoa.nome, foto: pessoa.foto || null, origem: 'manual' }
    // aprende: o nome antigo (como veio da wiki) passa a apontar para esta pessoa nas próximas importações
    if (atual?.nome) {
      Promise.all([import('@/services/firebase/pessoas.js'), import('@/services/dublagemWiki/marcacao')])
        .then(([{ salvarApelidoDublagemFirebase }, { normalizarNome }]) => salvarApelidoDublagemFirebase(normalizarNome(atual.nome), pessoa))
        .catch(() => {})
    }
    trocando.value = null
  } else {
    if (lista.value.length >= 10) return
    lista.value.push({ id: pessoa.id || null, local: pessoa.local || null, nome: pessoa.nome, foto: pessoa.foto || null, estudio: '', observacao: '', temporadas: [], versoes: [], origem: 'manual' })
  }
  texto.value = ''
  resultados.value = []
}

// Troca a pessoa de um dublador já cadastrado (ex.: a importação pegou o homônimo errado)
async function iniciarTroca(i) {
  trocando.value = i
  texto.value = lista.value[i]?.nome || ''
  await nextTick()
  campoBusca.value?.focus()
  campoBusca.value?.select()
}

function cancelarTroca() {
  trocando.value = null
  texto.value = ''
  resultados.value = []
}

function adicionarManual() {
  const nome = texto.value.trim()
  if (nome.length >= 2) adicionar({ id: null, nome, foto: null })
}

function alternarTemporada(d, numero) {
  d.temporadas = d.temporadas.includes(numero)
    ? d.temporadas.filter((n) => n !== numero)
    : limparTemporadas([...d.temporadas, numero])
}

function alternarVersao(d, id) {
  d.versoes = d.versoes.includes(id) ? d.versoes.filter((x) => x !== id) : [...d.versoes, id].sort()
}

function remover(i) {
  if (trocando.value === i) cancelarTroca()
  else if (trocando.value !== null && trocando.value > i) trocando.value--
  lista.value.splice(i, 1)
}

function salvar() {
  if (salvando.value) return
  salvando.value = true
  emit('salvar', lista.value.map((d) => ({
    id: d.id || null,
    local: d.id ? null : d.local || null,
    nome: d.nome,
    foto: d.foto || null,
    origem: d.origem || null,
    estudio: (d.estudio || '').trim() || null,
    // vários estúdios (por temporada) seguem só se o principal não foi trocado à mão
    estudios: d.estudios?.length && (d.estudio || '').trim() === d.estudios[0].nome ? d.estudios : null,
    observacao: (d.observacao || '').trim() || null,
    temporadas: mostrarTemporadas.value ? limparTemporadas(d.temporadas) : [],
    versoes: mostrarVersoes.value ? limparVersoesDoDublador(d.versoes) : [],
  })))
}
</script>

<template>
  <ModalBase :aberto="aberto" :camada="260" rotulo="Dubladores" @fechar="emit('fechar')">
    <h2 class="titulo-modal">Dubladores</h2>
    <p class="descricao-modal">
      Vozes brasileiras de <b>{{ ator?.nome }}</b>
      <template v-if="ator?.personagem"> como {{ ator.personagem }}</template>
      <template v-if="titulo"> em <i>{{ titulo }}</i></template>
    </p>

    <div v-if="lista.length" class="lista">
      <div v-for="(d, i) in lista" :key="i" class="item" :class="{ trocando: trocando === i }">
        <div class="item-linha">
          <FotoPessoa :foto="fotoDe(d)" :tamanho="40" />
          <span class="nome">
            {{ d.nome }}
            <small class="origem">
              {{ d.id ? `TMDB #${d.id}` : 'sem TMDB (página no app)' }}
              <template v-if="d.origem"> · origem: {{ ROTULO_ORIGEM[d.origem] }}</template>
            </small>
          </span>
          <button
            class="remover trocar"
            type="button"
            aria-label="Trocar pessoa"
            title="Trocar pessoa (mantém estúdio e temporadas)"
            @click="trocando === i ? cancelarTroca() : iniciarTroca(i)"
          >
            <IconeApp nome="trocar" />
          </button>
          <button class="remover" type="button" aria-label="Remover" title="Remover" @click="remover(i)">
            <IconeApp nome="fechar" />
          </button>
        </div>
        <SeletorEstudio v-model="d.estudio" />
        <p v-if="d.estudios?.length && d.estudio === d.estudios[0].nome" class="estudios-temporada">
          Por temporada: {{ d.estudios.map((e) => e.temporadas?.length ? `${e.nome} (T${e.temporadas.join(', ')})` : e.nome).join(' · ') }}.
          Trocar o estúdio acima substitui essa divisão.
        </p>
        <input
          v-model="d.observacao"
          class="campo-observacao"
          type="text"
          maxlength="80"
          placeholder="Observação (opcional) — ex.: versão estendida, canções"
          aria-label="Observação sobre este dublador"
        />
        <!-- em qual dublagem (versão da ficha) esta voz está -->
        <div v-if="mostrarVersoes" class="temporadas">
          <span class="temporadas-rotulo">Dublagens</span>
          <button
            v-for="v in versoes"
            :key="v.id"
            class="chip-temporada"
            :class="{ ativa: d.versoes.includes(v.id) }"
            type="button"
            :aria-pressed="d.versoes.includes(v.id)"
            @click="alternarVersao(d, v.id)"
          >{{ v.rotulo }}</button>
        </div>
        <div v-if="mostrarTemporadas" class="temporadas">
          <span class="temporadas-rotulo">Temporadas</span>
          <button
            v-for="n in temporadas"
            :key="n"
            class="chip-temporada"
            :class="{ ativa: d.temporadas.includes(n) }"
            type="button"
            :aria-pressed="d.temporadas.includes(n)"
            @click="alternarTemporada(d, n)"
          >T{{ n }}</button>
        </div>
      </div>
    </div>
    <p v-else class="aviso">Nenhum dublador cadastrado.</p>

    <div v-if="trocando !== null" class="aviso-troca">
      <span>Trocando <b>{{ lista[trocando]?.nome }}</b>: escolha a pessoa certa abaixo.</span>
      <button type="button" @click="cancelarTroca">Cancelar</button>
    </div>

    <input
      ref="campoBusca"
      v-model="texto"
      class="campo"
      type="search"
      :placeholder="trocando !== null ? 'Buscar a pessoa certa…' : lista.length ? 'Adicionar outro dublador…' : 'Buscar dublador…'"
      maxlength="120"
      @keydown.enter.prevent="adicionarManual"
    />

    <p v-if="buscando" class="aviso">Buscando…</p>

    <div v-if="resultados.length" class="resultados">
      <button
        v-for="p in resultados"
        :key="p.local || `tmdb-${p.id}`"
        class="resultado"
        type="button"
        :disabled="jaNaLista(p)"
        @click="adicionar(p)"
      >
        <FotoPessoa :foto="fotoDe(p)" :tamanho="40" />
        <span class="nome">
          {{ p.nome }}
          <small class="origem">{{ p.local ? 'pessoa do app · sem TMDB' : `TMDB #${p.id}` }}</small>
        </span>
        <small v-if="jaNaLista(p)">na lista</small>
        <span
          v-else
          class="desativar"
          role="button"
          tabindex="0"
          title="Desativar: some das buscas de dublador (homônimo, duplicado)"
          :aria-label="`Desativar ${p.nome}`"
          @click.stop="desativar(p)"
          @keydown.enter.stop.prevent="desativar(p)"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="m5.6 5.6 12.8 12.8" /></svg>
        </span>
      </button>
    </div>

    <button v-if="texto.trim().length >= 2" class="manual" type="button" @click="adicionarManual">
      Não está no TMDB? {{ trocando !== null ? 'Usar' : 'Adicionar' }} “{{ texto.trim() }}”
    </button>

    <button class="salvar" type="button" :aria-busy="salvando" :disabled="salvando" @click="salvar">
      {{ salvando ? 'Salvando…' : 'Salvar' }}
    </button>
  </ModalBase>
</template>

<style scoped>
.lista, .resultados { display: grid; gap: 8px; margin-bottom: 16px; }
.resultados { margin-top: 16px; }
.item, .resultado {
  padding: 8px; border-radius: 14px; font: inherit; color: inherit; text-align: left;
  background: rgba(244, 237, 224, 0.03); border: 1px solid rgba(244, 237, 224, 0.08);
}
.item { border-color: rgba(var(--gold-rgb), 0.36); }
.item-linha, .resultado { display: flex; align-items: center; gap: 16px; width: 100%; }
.resultado { cursor: pointer; }
.resultado:hover:not(:disabled) { border-color: rgba(var(--gold-rgb), 0.46); background: rgba(var(--gold-rgb), 0.07); }
.resultado:disabled { opacity: 0.5; cursor: default; }
.resultado small { color: var(--muted); font-size: 11px; }
.desativar {
  display: grid; place-items: center; width: 28px; height: 28px; flex: 0 0 auto; margin-left: auto;
  border-radius: 50%; opacity: 0.45; cursor: pointer;
}
.desativar svg { width: 15px; height: 15px; fill: none; stroke: var(--muted); stroke-width: 1.8; stroke-linecap: round; }
.resultado:hover .desativar { opacity: 1; }
.desativar:hover svg, .desativar:focus-visible svg { stroke: #d98a78; }
.nome { flex: 1; min-width: 0; font-family: var(--ui); font-size: 13px; font-weight: 700; }
svg { width: 18px; height: 18px; fill: none; stroke: var(--muted); stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
.remover {
  display: grid; place-items: center; width: 30px; height: 30px; flex: 0 0 auto;
  border-radius: 50%; border: 1px solid rgba(244, 237, 224, 0.12); background: none; cursor: pointer;
}
.remover svg { width: 14px; height: 14px; }
.remover:hover { border-color: #d98a78; }
.remover:hover svg { stroke: #d98a78; }
.temporadas { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-top: 8px; }
.temporadas-rotulo { color: var(--muted); font-family: var(--ui); font-size: 11px; margin-right: 4px; }
.chip-temporada {
  padding: 4px 8px; border-radius: 999px; border: 1px solid rgba(244, 237, 224, 0.14);
  background: none; color: var(--muted); font-family: var(--ui); font-size: 11px; font-weight: 700; cursor: pointer;
}
.chip-temporada.ativa { border-color: var(--gold); background: rgba(var(--gold-rgb), 0.14); color: var(--gold); }
.estudios-temporada { margin: 8px 4px 0; color: var(--muted); font-size: 11px; line-height: 1.5; }
.campo-estudio { margin-top: 8px; padding: 8px 16px; font-size: 12px; }
.campo-observacao {
  width: 100%; box-sizing: border-box; margin-top: 8px; padding: 8px 16px; border-radius: 999px;
  background: rgba(244, 237, 224, 0.05); border: 1px solid rgba(244, 237, 224, 0.14);
  color: var(--cream); font-family: var(--ui); font-size: 12px; outline: none;
}
.campo-observacao:focus { border-color: var(--gold); }
.campo-observacao::placeholder { color: var(--muted); }
.aviso { font-size: 12px; color: var(--muted); margin: 0 8px 16px; }
.manual {
  display: block; width: 100%; margin-top: 16px; padding: 16px; border-radius: 999px;
  border: 1px dashed rgba(var(--gold-rgb), 0.5); background: none; color: var(--gold);
  font-family: var(--ui); font-size: 12px; cursor: pointer;
}
.salvar {
  display: block; width: 100%; margin-top: 16px; padding: 16px; border: 0; border-radius: 999px;
  background: linear-gradient(180deg, var(--gold), #d9a63a); color: var(--sobre-destaque);
  font-family: var(--ui); font-weight: 700; font-size: 12px; letter-spacing: 0.1em; text-transform: uppercase; cursor: pointer;
}
.salvar:disabled { opacity: 0.6; cursor: default; }
.item.trocando { border-color: var(--gold); background: rgba(var(--gold-rgb), 0.08); }
.origem { display: block; margin-top: 4px; color: var(--muted); font-size: 10.5px; font-weight: 400; }
.trocar { margin-right: 8px; }
.trocar:hover { border-color: var(--gold); }
.trocar:hover svg { stroke: var(--gold); }
.item.trocando .trocar { border-color: var(--gold); }
.item.trocando .trocar svg { stroke: var(--gold); }
.aviso-troca {
  display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 8px;
  padding: 8px 16px; border-radius: 12px; border: 1px solid rgba(var(--gold-rgb), 0.4);
  background: rgba(var(--gold-rgb), 0.06); color: var(--gold); font-size: 12px;
}
.aviso-troca b { color: var(--cream); }
.aviso-troca button {
  flex: 0 0 auto; border: 0; background: none; color: var(--muted); font: inherit; font-size: 11.5px;
  text-decoration: underline; cursor: pointer;
}
</style>
