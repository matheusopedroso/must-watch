<script setup>
import { ref, computed, onMounted, onActivated } from 'vue'
import { useDebounceFn } from '@vueuse/core'
import CabecalhoTela from '@/components/CabecalhoTela.vue'
import GradeMidias from '@/components/GradeMidias.vue'
import {
  buscar,
  emAlta,
  buscarDiretores,
  obrasDoDiretor,
  buscarAtores,
  obrasDoAtor,
  buscarPalavrasChave,
  obrasDaPalavraChave,
  imagem,
} from '@/services/tmdb'
import { plural } from '@/utils/midia'

const FILTROS = [
  { id: 'todos', rotulo: 'Tudo' },
  { id: 'filme', rotulo: 'Filmes' },
  { id: 'serie', rotulo: 'Séries' },
]

const texto = ref('')
const campo = ref(null)
const filtro = ref('todos')

/* estado: 'inicio' (campo vazio) | 'buscando' | 'pronto' | 'erro' */
const estado = ref('inicio')
const consulta = ref('') // texto da última busca feita
const resultados = ref([])
const pagina = ref(1)
const totalPaginas = ref(1)
const total = ref(0)
const carregandoMais = ref(false)

const diretores = ref([])
const diretorAtual = ref(null)
const obras = ref([])
const trocandoDiretor = ref(false)

const atores = ref([])
const atorAtual = ref(null)
const obrasAtor = ref([])
const trocandoAtor = ref(false)

const palavrasChave = ref([])
const palavraChaveAtual = ref(null)
const obrasPalavraChave = ref([])
const trocandoPalavraChave = ref(false)

const emAltaLista = ref([])
const carregandoEmAlta = ref(false)

let token = 0 // descarta respostas de buscas antigas (o usuário digitou outra coisa)

const filtrar = (lista) =>
  filtro.value === 'todos' ? lista : lista.filter((m) => m.tipo === filtro.value)
const resultadosVisiveis = computed(() => filtrar(resultados.value))
const obrasVisiveis = computed(() => filtrar(obras.value))
const obrasAtorVisiveis = computed(() => filtrar(obrasAtor.value))
const obrasPalavraChaveVisiveis = computed(() => filtrar(obrasPalavraChave.value))
const emAltaVisiveis = computed(() => filtrar(emAltaLista.value).slice(0, 12))
const outrosDiretores = computed(() =>
  diretores.value.filter((d) => d.id !== diretorAtual.value?.id),
)
const outrosAtores = computed(() =>
  atores.value.filter((a) => a.id !== atorAtual.value?.id),
)
const outrasPalavrasChave = computed(() =>
  palavrasChave.value.filter((k) => k.id !== palavraChaveAtual.value?.id),
)

const subtitulo = computed(() => {
  if (estado.value === 'buscando') return 'buscando…'
  if (estado.value !== 'pronto') return 'filmes, séries, atores, diretores ou palavras-chave'
  const partes = []
  if (diretorAtual.value) partes.push(`diretor: ${diretorAtual.value.nome}`)
  if (atorAtual.value) partes.push(`ator: ${atorAtual.value.nome}`)
  if (palavraChaveAtual.value) partes.push(`palavra-chave: ${palavraChaveAtual.value.nome}`)
  if (total.value) partes.push(plural(total.value, 'resultado', 'resultados'))
  return partes.join(' · ') || 'nenhum resultado'
})
const nadaEncontrado = computed(
  () =>
    estado.value === 'pronto' &&
    !resultados.value.length &&
    !diretorAtual.value &&
    !atorAtual.value &&
    !palavraChaveAtual.value,
)

async function carregarEmAlta() {
  if (emAltaLista.value.length || carregandoEmAlta.value) return
  carregandoEmAlta.value = true
  try {
    emAltaLista.value = await emAlta('todos')
  } catch {
    /* sem "em alta": a tela mostra só o campo */
  } finally {
    carregandoEmAlta.value = false
  }
}

async function executar(q) {
  const meu = ++token
  estado.value = 'buscando'
  try {
    const [res, dirs, atoresEncontrados, keywordsEncontradas] = await Promise.all([
      buscar(q, 1),
      buscarDiretores(q),
      buscarAtores(q),
      buscarPalavrasChave(q),
    ])

    if (meu !== token) return

    const [obrasDir, obrasAtorEncontradas, obrasKeywordEncontradas] = await Promise.all([
      dirs[0] ? obrasDoDiretor(dirs[0].id).catch(() => []) : Promise.resolve([]),
      atoresEncontrados[0] ? obrasDoAtor(atoresEncontrados[0].id).catch(() => []) : Promise.resolve([]),
      keywordsEncontradas[0]
        ? obrasDaPalavraChave(keywordsEncontradas[0].id).catch(() => [])
        : Promise.resolve([]),
    ])

    if (meu !== token) return
    consulta.value = q
    resultados.value = res.midias
    pagina.value = 1
    totalPaginas.value = res.totalPaginas
    total.value = res.total

    diretores.value = dirs
    diretorAtual.value = dirs[0] ?? null
    obras.value = obrasDir

    atores.value = atoresEncontrados
    atorAtual.value = atoresEncontrados[0] ?? null
    obrasAtor.value = obrasAtorEncontradas

    palavrasChave.value = keywordsEncontradas
    palavraChaveAtual.value = keywordsEncontradas[0] ?? null
    obrasPalavraChave.value = obrasKeywordEncontradas

    estado.value = 'pronto'
  } catch {
    if (meu === token) estado.value = 'erro'
  }
}
const executarComAtraso = useDebounceFn(executar, 380) // espera parar de digitar

function aoDigitar() {
  const q = texto.value.trim()
  if (!q) {
    token++
    estado.value = 'inicio'
    return
  }
  if (q.length >= 2) executarComAtraso(q)
}
function buscarAgora() {
  const q = texto.value.trim()
  if (q) executar(q)
  campo.value?.blur() // no celular, esconde o teclado para mostrar os resultados
}
function limpar() {
  texto.value = ''
  token++
  estado.value = 'inicio'
  campo.value?.focus()
}

async function carregarMais() {
  carregandoMais.value = true
  const meu = token
  try {
    const res = await buscar(consulta.value, pagina.value + 1)
    if (meu !== token) return
    const jaTem = new Set(resultados.value.map((m) => m.chave)) // o TMDB às vezes repete itens entre páginas
    resultados.value = [...resultados.value, ...res.midias.filter((m) => !jaTem.has(m.chave))]
    pagina.value++
  } catch {
    /* o botão continua lá para tentar de novo */
  } finally {
    carregandoMais.value = false
  }
}

async function trocarDiretor(d) {
  trocandoDiretor.value = true
  try {
    obras.value = await obrasDoDiretor(d.id)
    diretorAtual.value = d
  } catch {
    /* mantém o diretor anterior */
  } finally {
    trocandoDiretor.value = false
  }
}

async function trocarAtor(ator) {
  trocandoAtor.value = true
  try {
    obrasAtor.value = await obrasDoAtor(ator.id)
    atorAtual.value = ator
  } catch {
    /* mantém o ator anterior */
  } finally {
    trocandoAtor.value = false
  }
}

async function trocarPalavraChave(keyword) {
  trocandoPalavraChave.value = true
  try {
    obrasPalavraChave.value = await obrasDaPalavraChave(keyword.id)
    palavraChaveAtual.value = keyword
  } catch {
    /* mantém a palavra-chave anterior */
  } finally {
    trocandoPalavraChave.value = false
  }
}

function focarSeVazio() {
  if (!texto.value) setTimeout(() => campo.value?.focus(), 150)
}
onMounted(() => {
  carregarEmAlta()
  focarSeVazio()
})
onActivated(focarSeVazio) // ao voltar para a aba (KeepAlive)
</script>

<template>
  <CabecalhoTela titulo="Buscar" :subtitulo="subtitulo" />

  <div class="barra">
    <form class="campo-wrap" role="search" @submit.prevent="buscarAgora">
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="11" cy="11" r="7" />
        <path d="m20 20-3.5-3.5" />
      </svg>
      <input
        ref="campo"
        v-model="texto"
        class="campo"
        type="search"
        placeholder="Filme, série, ator, diretor ou palavra-chave…"
        autocomplete="off"
        autocorrect="off"
        spellcheck="false"
        enterkeyhint="search"
        aria-label="Buscar filme, série, ator, diretor ou palavra-chave"
        @input="aoDigitar"
      />
      <button v-if="texto" type="button" class="limpar" aria-label="Limpar busca" @click="limpar">
        ×
      </button>
    </form>
    <div class="filtros">
      <button
        v-for="f in FILTROS"
        :key="f.id"
        class="chip"
        :class="{ ativo: filtro === f.id }"
        @click="filtro = f.id"
      >
        {{ f.rotulo }}
      </button>
    </div>
  </div>

  <!-- CAMPO VAZIO: em alta -->
  <template v-if="estado === 'inicio'">
    <p class="secao">Em alta esta semana</p>
    <GradeMidias :midias="emAltaVisiveis" :esqueletos="carregandoEmAlta ? 4 : 0" />
  </template>

  <GradeMidias v-else-if="estado === 'buscando'" :esqueletos="4" />

  <div v-else-if="estado === 'erro'" class="estado">
    <h2>Não deu para buscar</h2>
    <p>Verifique sua conexão e tente de novo.</p>
  </div>

  <div v-else-if="nadaEncontrado" class="estado">
    <h2>Nada encontrado</h2>
    <p>Confira a grafia ou tente pelo título original, nome de ator/diretor ou uma palavra-chave.</p>
  </div>

  <!-- RESULTADOS -->
  <template v-else>
    <section v-if="atorAtual" class="diretor entidade-ator" :class="{ trocando: trocandoAtor }">
      <div class="dir-cabecalho">
        <span class="dir-foto">
          <img v-if="atorAtual.foto" :src="imagem(atorAtual.foto, 'p')" alt="" />
          <template v-else>🎭</template>
        </span>
        <div>
          <span class="dir-rotulo">Atuação de</span>
          <h2 class="dir-nome">{{ atorAtual.nome }}</h2>
          <span class="dir-qtd">{{ plural(obrasAtorVisiveis.length, 'título', 'títulos') }}</span>
        </div>
      </div>
      <div v-if="outrosAtores.length" class="dir-outros">
        <span>Outros atores:</span>
        <button v-for="a in outrosAtores" :key="a.id" class="chip" @click="trocarAtor(a)">
          {{ a.nome }}
        </button>
      </div>
      <GradeMidias v-if="obrasAtorVisiveis.length" :midias="obrasAtorVisiveis" />
      <p v-else class="aviso-filtro">Nenhum título desse tipo para este ator.</p>
    </section>

    <section v-if="palavraChaveAtual" class="palavras" :class="{ trocando: trocandoPalavraChave }">
      <p class="secao palavra-titulo">Palavra-chave: {{ palavraChaveAtual.nome }}</p>
      <div v-if="outrasPalavrasChave.length" class="dir-outros palavras-outras">
        <span>Outras palavras-chave:</span>
        <button
          v-for="k in outrasPalavrasChave"
          :key="k.id"
          class="chip"
          @click="trocarPalavraChave(k)"
        >
          {{ k.nome }}
        </button>
      </div>
      <GradeMidias
        v-if="obrasPalavraChaveVisiveis.length"
        :midias="obrasPalavraChaveVisiveis"
      />
      <p v-else class="aviso-filtro">Nenhum título desse tipo para esta palavra-chave.</p>
    </section>

    <section v-if="diretorAtual" class="diretor" :class="{ trocando: trocandoDiretor }">
      <div class="dir-cabecalho">
        <span class="dir-foto">
          <img v-if="diretorAtual.foto" :src="imagem(diretorAtual.foto, 'p')" alt="" />
          <template v-else>🎬</template>
        </span>
        <div>
          <span class="dir-rotulo">Dirigidos por</span>
          <h2 class="dir-nome">{{ diretorAtual.nome }}</h2>
          <span class="dir-qtd">{{ plural(obrasVisiveis.length, 'título', 'títulos') }}</span>
        </div>
      </div>
      <div v-if="outrosDiretores.length" class="dir-outros">
        <span>Outros diretores:</span>
        <button v-for="d in outrosDiretores" :key="d.id" class="chip" @click="trocarDiretor(d)">
          {{ d.nome }}
        </button>
      </div>
      <GradeMidias v-if="obrasVisiveis.length" :midias="obrasVisiveis" />
      <p v-else class="aviso-filtro">Nenhum título desse tipo para este diretor.</p>
    </section>

    <section v-if="resultados.length">
      <p v-if="diretorAtual" class="secao">Títulos com “{{ consulta }}”</p>
      <GradeMidias v-if="resultadosVisiveis.length" :midias="resultadosVisiveis" />
      <p v-else class="aviso-filtro">Nenhum título desse tipo nesta página de resultados.</p>
      <div v-if="pagina < totalPaginas" class="mais">
        <button class="btn btn-contorno-claro" :disabled="carregandoMais" @click="carregarMais">
          {{ carregandoMais ? 'Carregando…' : 'Carregar mais' }}
        </button>
      </div>
    </section>
  </template>
</template>

<style scoped>
.barra {
  position: sticky;
  top: 0;
  z-index: 40;
  padding: 6px 16px 14px;
  background: linear-gradient(to bottom, var(--ink) 75%, rgba(20, 16, 10, 0));
}
.campo-wrap {
  position: relative;
  max-width: 620px;
  margin: 0 auto;
}
.campo-wrap svg {
  position: absolute;
  left: 17px;
  top: 50%;
  transform: translateY(-50%);
  width: 18px;
  height: 18px;
  stroke: var(--muted);
  fill: none;
  stroke-width: 2;
  stroke-linecap: round;
  pointer-events: none;
}
.campo {
  width: 100%;
  background: rgba(244, 237, 224, 0.06);
  border: 1px solid rgba(244, 237, 224, 0.16);
  border-radius: 999px;
  padding: 14px 46px;
  color: var(--cream);
  font-family: var(--ui);
  outline: none;
  -webkit-appearance: none;
  appearance: none;
}
.campo::placeholder {
  color: rgba(167, 154, 131, 0.65);
}
.campo::-webkit-search-cancel-button {
  display: none;
}
.campo:focus {
  border-color: var(--gold);
}
.limpar {
  position: absolute;
  right: 8px;
  top: 50%;
  transform: translateY(-50%);
  width: 32px;
  height: 32px;
  border-radius: 50%;
  border: 0;
  background: rgba(244, 237, 224, 0.1);
  color: var(--cream);
  font-size: 18px;
  line-height: 1;
  cursor: pointer;
}
.filtros {
  display: flex;
  justify-content: center;
  gap: 8px;
  margin-top: 12px;
}
.secao {
  font-size: 10.5px;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: var(--muted);
  text-align: center;
  margin: 6px 0 16px;
}
.diretor {
  margin-bottom: 32px;
  transition: opacity 0.2s;
}
.diretor.trocando,
.palavras.trocando {
  opacity: 0.5;
}
.palavras {
  margin-bottom: 32px;
  transition: opacity 0.2s;
}
.palavra-titulo {
  margin-bottom: 14px;
}
.palavras-outras {
  margin-bottom: 18px;
}
.dir-cabecalho {
  display: flex;
  align-items: center;
  gap: 14px;
  max-width: 620px;
  margin: 0 auto 14px;
  padding: 0 18px;
}
.dir-foto {
  width: 58px;
  height: 58px;
  border-radius: 50%;
  overflow: hidden;
  flex: 0 0 auto;
  background: var(--ink-2);
  display: grid;
  place-items: center;
  font-size: 22px;
  box-shadow: 0 0 0 2px rgba(232, 184, 75, 0.35);
}
.dir-foto img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.dir-rotulo {
  font-size: 10px;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: var(--gold);
}
.dir-nome {
  font-family: var(--display);
  font-size: 1.45rem;
  line-height: 1.15;
  margin: 2px 0;
}
.dir-qtd {
  font-size: 11px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--muted);
}
.dir-outros {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  max-width: 620px;
  margin: 0 auto 18px;
  padding: 0 18px;
  font-size: 11px;
  color: var(--muted);
}
.dir-outros .chip {
  padding: 6px 12px;
  font-size: 11px;
}
.aviso-filtro {
  text-align: center;
  font-size: 12px;
  color: var(--muted);
  margin: 0 20px;
}
.mais {
  text-align: center;
  margin-top: 28px;
}
.mais .btn:disabled {
  opacity: 0.55;
  pointer-events: none;
}
</style>
