<script setup>
/*
 * Importação de dublagens em lote (admin).
 * Percorre uma categoria da Dublagem Wiki, página por página, e importa o que
 * for seguro. O progresso fica salvo neste navegador: dá para pausar, fechar a aba
 * e continuar depois de onde parou.
 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useLocalStorage } from '@vueuse/core'
import { useDublagensStore } from '@/stores/dublagens'
import { useEstudiosStore } from '@/stores/estudios'
import { listarPaginasDaCategoria, urlDaPagina } from '@/services/dublagemWiki'
import { carregarProgressoLoteFirebase, listarProblemasDublagemFirebase, paginasJaImportadasFirebase, salvarProgressoLoteFirebase } from '@/services/firebase'
import { importarPaginaDaWiki } from '@/services/importacaoEmLote'
import { useUiStore } from '@/stores/ui'
import { idAuditoriaPagina, registrarProblemaDublagem, resolverProblemaDublagem } from '@/services/auditoriaDublagens'

const ui = useUiStore()

const dublagens = useDublagensStore()
const estudios = useEstudiosStore()

const CATEGORIAS = [
  { nome: 'Filmes', tipo: 'filme' },
  { nome: 'Séries', tipo: 'serie' },
  { nome: 'Séries de anime', tipo: 'serie' },
  { nome: 'Filmes de anime', tipo: 'filme' },
  { nome: 'Séries animadas', tipo: 'serie' },
  { nome: 'Filmes de animação', tipo: 'filme' },
]
const PAUSA_ENTRE_PAGINAS = 1200 // ms — não sobrecarrega a wiki nem o TMDB

const estadoInicial = () => ({
  categoria: 'Filmes',
  continuar: null,    // cursor da wiki para o próximo bloco de 50
  aPartirDe: '',      // sem cursor: começa neste título (ordem alfabética)
  ultima: '',         // última página processada (para saber onde parou)
  fila: [],           // páginas do bloco atual que faltam processar
  terminou: false,
  totais: { processadas: 0, importadas: 0, atores: 0, jaTinham: 0, semCorrespondencia: 0, erros: 0, puladas: 0 },
})
const estado = useLocalStorage('mustwatch:importacao-lote', estadoInicial(), { mergeDefaults: true })

/*
 * Páginas já vistas neste navegador: título da página -> { status, em }.
 * Só as últimas LIMITE_VISTAS (o localStorage tem ~5 MB e milhares de páginas o
 * estouravam). O que já está no banco continua sendo pulado pela consulta ao Firestore,
 * e a posição na categoria fica salva no cursor (aqui e no Firestore).
 */
const LIMITE_VISTAS = 1500
const vistas = useLocalStorage('mustwatch:importacao-lote-paginas', {}, { onError: () => { vistas.value = {} } })
function lembrarVistas(novas) {
  const todas = Object.entries({ ...vistas.value, ...novas })
  vistas.value = Object.fromEntries(todas.length > LIMITE_VISTAS
    ? todas.sort((a, b) => (b[1].em || 0) - (a[1].em || 0)).slice(0, LIMITE_VISTAS)
    : todas)
}
const DIA = 24 * 60 * 60 * 1000
function podePular(pagina) {
  const v = vistas.value[pagina]
  if (!v?.status) return false
  // resultados definitivos: não adianta tentar de novo
  if (['importado', 'ja-tem', 'nada-novo', 'sem-tabela'].includes(v.status)) return true
  // "não achei no TMDB" pode mudar (TMDB ou wiki corrigidos): tenta de novo depois de 30 dias
  if (v.status === 'sem-correspondencia') return Date.now() - Number(v.em || 0) < 30 * DIA
  return false // erro: sempre tenta de novo
}

// Tira do bloco o que já foi feito: pelo registro local e pelo Firestore
// (número fixo da página na wiki; link da fonte para importações antigas)
async function filtrarJaFeitas(titulos, pageids = {}) {
  const pendentes = titulos.filter((t) => !podePular(t))
  if (!pendentes.length) return { restantes: [], puladas: titulos.length }
  // links atuais e os antigos (com "/pt-br", de antes da correção do endereço da wiki)
  const links = new Map()
  for (const t of pendentes) {
    const url = urlDaPagina(t)
    links.set(url, t)
    links.set(url.replace('dublagem.fandom.com/', 'dublagem.fandom.com/pt-br/'), t)
  }
  let noBanco = { pageids: new Set(), urls: new Set() }
  try {
    noBanco = await paginasJaImportadasFirebase({
      pageids: pendentes.map((t) => pageids[t]).filter(Boolean),
      urls: [...links.keys()],
    })
  } catch (erro) {
    console.warn('[Must Watch] Não foi possível conferir as páginas já importadas:', erro)
  }
  const feitas = new Set([
    ...pendentes.filter((t) => pageids[t] && noBanco.pageids.has(pageids[t])),
    ...[...noBanco.urls].map((url) => links.get(url)).filter(Boolean),
  ])
  if (feitas.size) lembrarVistas(Object.fromEntries([...feitas].map((t) => [t, { status: 'ja-tem', em: Date.now() }])))
  const restantes = pendentes.filter((t) => !feitas.has(t))
  return { restantes, puladas: titulos.length - restantes.length }
}

const rodando = ref(false)
const atual = ref('')
// últimas páginas processadas — guardadas no navegador para aparecerem ao voltar
const registro = useLocalStorage('mustwatch:importacao-lote-registro', [], { onError: () => { registro.value = registro.value.slice(0, 10) } })
let parar = false

const categoriaAtual = computed(() => CATEGORIAS.find((c) => c.nome === estado.value.categoria) || CATEGORIAS[0])
const jaComecou = computed(() => estado.value.totais.processadas > 0 || estado.value.fila.length > 0)

const ROTULOS = {
  importado: 'importado',
  'ja-tem': 'já tinha dublagem',
  'nada-novo': 'nada novo',
  'sem-correspondencia': 'não achei no TMDB com segurança',
  'sem-tabela': 'página sem tabela de elenco',
  erro: 'erro',
}

const dormir = (ms) => new Promise((r) => setTimeout(r, ms))

// motivo da auditoria para cada resultado da importação (os demais não são problema)
const MOTIVO_AUDITORIA = { erro: 'erro', 'sem-tabela': 'sem-tabela', 'sem-correspondencia': 'sem-correspondencia' }

function anotar(pagina, resultado) {
  // auditoria: guarda o problema (todas as páginas, em qualquer navegador) ou limpa se deu certo
  const motivo = MOTIVO_AUDITORIA[resultado.status]
  if (motivo) {
    registrarProblemaDublagem({
      id: idAuditoriaPagina(pagina),
      motivo,
      origem: 'lote',
      titulo: resultado.titulo || null,
      chave: resultado.chave || null,
      pagina,
      url: urlDaPagina(pagina),
      mensagem: resultado.mensagem || null,
    })
  } else {
    resolverProblemaDublagem({ chave: resultado.chave, pagina })
  }

  // registro enxuto: só o que a lista mostra
  const { status, titulo, chave, tipo, id, atores, mensagem } = resultado
  registro.value = [{ pagina, status, titulo, chave, tipo, id, atores, mensagem: mensagem ? String(mensagem).slice(0, 160) : undefined, em: Date.now() }, ...registro.value].slice(0, 50)
  lembrarVistas({ [pagina]: { status: resultado.status, em: Date.now() } })
  estado.value.ultima = pagina
  const t = estado.value.totais
  t.processadas++
  if (resultado.status === 'importado') { t.importadas++; t.atores += resultado.atores || 0 }
  else if (resultado.status === 'ja-tem' || resultado.status === 'nada-novo') t.jaTinham++
  else if (resultado.status === 'erro') t.erros++
  else t.semCorrespondencia++
}

async function iniciar() {
  if (rodando.value) return
  rodando.value = true
  parar = false
  let errosSeguidos = 0
  try {
    while (!parar) {
      // pega o próximo bloco de páginas da categoria
      if (!estado.value.fila.length) {
        if (estado.value.terminou) break
        atual.value = 'Buscando mais páginas na wiki…'
        const bloco = await listarPaginasDaCategoria(estado.value.categoria, estado.value.continuar, { aPartirDe: estado.value.aPartirDe })
        estado.value.continuar = bloco.continuar
        estado.value.aPartirDe = ''
        salvarProgresso()
        if (!bloco.continuar) estado.value.terminou = true
        if (!bloco.titulos.length) break
        // pula o que já foi feito, sem abrir cada página
        atual.value = 'Conferindo o que já foi importado…'
        const { restantes, puladas } = await filtrarJaFeitas(bloco.titulos, bloco.pageids)
        estado.value.totais.puladas = (estado.value.totais.puladas || 0) + puladas
        estado.value.fila = restantes
        if (!restantes.length) continue
      }

      const pagina = estado.value.fila[0]
      atual.value = pagina
      try {
        const resultado = await importarPaginaDaWiki(pagina, categoriaAtual.value.tipo, { dublagens, estudios })
        anotar(pagina, resultado)
        errosSeguidos = 0
      } catch (erro) {
        anotar(pagina, { status: 'erro', mensagem: erro?.message || String(erro) })
        errosSeguidos++
        // muitos erros seguidos: provavelmente a wiki ou a conexão caiu
        if (errosSeguidos >= 5) {
          atual.value = 'Pausado: 5 erros seguidos. Confira a conexão e continue.'
          break
        }
      }
      estado.value.fila = estado.value.fila.slice(1)
      if (estado.value.totais.processadas % 10 === 0) salvarProgresso()
      await dormir(PAUSA_ENTRE_PAGINAS)
    }
  } catch (erro) {
    atual.value = `Pausado: não foi possível listar as páginas (${erro?.message || erro}).`
  } finally {
    rodando.value = false
    salvarProgresso()
    if (estado.value.terminou && !estado.value.fila.length) atual.value = 'Categoria concluída ✓'
    else if (parar) atual.value = 'Pausado.'
  }
}

function pausar() {
  parar = true
  atual.value = 'Pausando depois desta página…'
}

function trocarCategoria(nome) {
  if (rodando.value) return
  estado.value = { ...estadoInicial(), categoria: nome }
  registro.value = []
  atual.value = ''
  retomadoDoBanco.value = false
  retomarDoBanco()
}

async function recomecar() {
  if (rodando.value) return
  if (!(await ui.confirmar({ grupo: 'Importar dublagens', titulo: 'Recomeçar a categoria?', mensagem: 'Os totais serão zerados. As páginas já feitas são puladas rapidamente.', confirmar: 'Recomeçar' }))) return
  estado.value = { ...estadoInicial(), categoria: estado.value.categoria }
  registro.value = []
  atual.value = ''
  salvarProgresso() // zera também no banco
}

// Esquece as páginas vistas neste navegador (as que estão no banco continuam sendo puladas)
async function esquecerVistas() {
  if (rodando.value) return
  if (!(await ui.confirmar({ grupo: 'Importar dublagens', titulo: 'Esquecer as páginas vistas?', mensagem: 'As que não tiveram correspondência serão tentadas de novo.', confirmar: 'Esquecer' }))) return
  vistas.value = {}
}

/*
 * Progresso no Firestore: salvo a cada bloco, a cada 10 páginas e ao pausar.
 * Se o navegador perdeu o estado (localStorage apagado), retoma de lá ao abrir.
 * O cursor salvo aponta para o próximo bloco; as páginas do bloco em andamento
 * são refeitas (as já importadas são puladas pela consulta ao banco).
 */
function salvarProgresso() {
  salvarProgressoLoteFirebase(estado.value.categoria, {
    continuar: estado.value.continuar, ultima: estado.value.ultima,
    terminou: estado.value.terminou, totais: estado.value.totais,
  }).catch(() => {})
}
const retomadoDoBanco = ref(false)
async function retomarDoBanco() {
  if (jaComecou.value || estado.value.continuar) return
  const salvo = await carregarProgressoLoteFirebase(estado.value.categoria).catch(() => null)
  if (!salvo || (!salvo.continuar && !salvo.ultima)) return
  estado.value = {
    ...estado.value,
    continuar: salvo.continuar || null,
    // sem cursor (bloco final ou antigo): recomeça pelo título onde parou
    aPartirDe: salvo.continuar ? '' : salvo.ultima || '',
    ultima: salvo.ultima || '',
    terminou: Boolean(salvo.terminou),
    totais: { ...estadoInicial().totais, ...(salvo.totais || {}) },
  }
  retomadoDoBanco.value = true
}
onMounted(retomarDoBanco)

/*
 * Refazer os erros: as páginas com erro ficam na Auditoria (todas, em qualquer
 * navegador). Entram no começo da fila e a importação segue normalmente depois.
 */
const buscandoErros = ref(false)
async function refazerErros() {
  if (rodando.value || buscandoErros.value) return
  buscandoErros.value = true
  try {
    const paginas = []
    let depoisDe = null
    for (let i = 0; i < 5; i++) { // até 500 erros por vez
      const { itens, fim } = await listarProblemasDublagemFirebase('erro', { depoisDe, limite: 100 })
      paginas.push(...itens.filter((p) => p.motivo === 'erro' && p.pagina).map((p) => p.pagina))
      if (fim || !itens.length) break
      depoisDe = itens[itens.length - 1].ultimaEm
    }
    const novas = [...new Set(paginas)].filter((p) => !estado.value.fila.includes(p))
    if (!novas.length) {
      atual.value = 'Nenhuma página com erro para refazer ✓'
      return
    }
    // tira da memória local para não serem puladas
    const memoria = { ...vistas.value }
    for (const p of novas) delete memoria[p]
    vistas.value = memoria
    estado.value = { ...estado.value, fila: [...novas, ...estado.value.fila] }
    atual.value = `${novas.length} ${novas.length === 1 ? 'página com erro voltou' : 'páginas com erro voltaram'} para a fila.`
    iniciar()
  } catch (e) {
    atual.value = `Não foi possível buscar os erros (${e?.message || e}).`
  } finally {
    buscandoErros.value = false
  }
}

/* começar a partir de um título (ex.: depois de limpar tudo, retomar de onde parou) */
const tituloInicio = ref('')
function comecarAPartirDe() {
  const titulo = tituloInicio.value.trim()
  if (!titulo || rodando.value) return
  estado.value = { ...estado.value, continuar: null, aPartirDe: titulo, fila: [], terminou: false }
  tituloInicio.value = ''
  atual.value = `Vai começar em “${titulo}”. Toque em Continuar.`
}

onBeforeUnmount(() => { parar = true })
</script>

<template>
  <div class="lote">
    <section class="cartao">
      <h2>Categoria da wiki</h2>
      <p class="texto">
        O app percorre as páginas da categoria, encontra cada título no TMDB e importa só o que for seguro:
        atores do elenco que ainda não têm dublador. Títulos que já têm dublagem não são tocados.
        O progresso fica salvo: dá para pausar, fechar a aba e continuar depois.
      </p>
      <div class="categorias">
        <button
          v-for="c in CATEGORIAS"
          :key="c.nome"
          class="chip"
          :class="{ ativa: estado.categoria === c.nome }"
          type="button"
          :disabled="rodando"
          @click="trocarCategoria(c.nome)"
        >{{ c.nome }}</button>
      </div>

      <div class="acoes">
        <button v-if="!rodando" class="btn-principal" type="button" @click="iniciar">
          {{ jaComecou ? 'Continuar' : 'Iniciar' }}
        </button>
        <button v-else class="btn-principal" type="button" @click="pausar">Pausar</button>
        <button class="btn-secundario" type="button" :disabled="rodando || !jaComecou" @click="recomecar">Recomeçar</button>
        <button class="btn-secundario" type="button" :disabled="rodando || buscandoErros" title="Tenta de novo as páginas que deram erro (lista da Auditoria)" @click="refazerErros">
          {{ buscandoErros ? 'Buscando…' : 'Refazer os erros' }}
        </button>
      </div>
      <p class="memoria">
        {{ Object.keys(vistas).length }} páginas recentes lembradas neste navegador (até {{ LIMITE_VISTAS }}); as já importadas são puladas pelo banco.
        <button v-if="Object.keys(vistas).length" class="link" type="button" :disabled="rodando" @click="esquecerVistas">Esquecer</button>
      </p>
      <p v-if="estado.ultima || estado.aPartirDe" class="memoria">
        <template v-if="estado.aPartirDe">Vai começar em <b>{{ estado.aPartirDe }}</b>.</template>
        <template v-else>Parou em <b>{{ estado.ultima }}</b>.</template>
        <template v-if="retomadoDoBanco"> (progresso recuperado do banco)</template>
      </p>
      <div class="inicio">
        <input
          v-model="tituloInicio"
          class="campo"
          type="text"
          :disabled="rodando"
          placeholder="Começar a partir do título (ex.: Jurassic Park)"
          @keydown.enter.prevent="comecarAPartirDe"
        />
        <button class="btn-secundario" type="button" :disabled="rodando || !tituloInicio.trim()" @click="comecarAPartirDe">Usar</button>
      </div>
      <p v-if="atual" class="atual">
        <span v-if="rodando" class="giro" aria-hidden="true"></span>
        {{ rodando ? `Processando: ${atual}` : atual }}
      </p>
      <p v-if="rodando" class="dica">Deixe esta aba aberta. Dá para usar outras abas enquanto isso.</p>
    </section>

    <section class="numeros">
      <div><strong>{{ estado.totais.processadas }}</strong><span>páginas</span></div>
      <div class="ok"><strong>{{ estado.totais.importadas }}</strong><span>títulos importados</span></div>
      <div class="ok"><strong>{{ estado.totais.atores }}</strong><span>atores com dublador</span></div>
      <div><strong>{{ estado.totais.puladas || 0 }}</strong><span>puladas (já feitas)</span></div>
      <div><strong>{{ estado.totais.jaTinham }}</strong><span>já tinham</span></div>
      <div><strong>{{ estado.totais.semCorrespondencia }}</strong><span>sem correspondência</span></div>
      <div :class="{ erro: estado.totais.erros }"><strong>{{ estado.totais.erros }}</strong><span>erros</span></div>
    </section>

    <section v-if="registro.length" class="cartao">
      <h2>Últimas páginas</h2>
      <ul class="registro">
        <li v-for="r in registro" :key="r.pagina + r.em" :class="r.status">
          <span class="selo">{{ ROTULOS[r.status] || r.status }}</span>
          <span class="pagina">
            <RouterLink v-if="r.chave" :to="{ name: 'detalhes', params: { tipo: r.tipo, id: r.id } }">{{ r.titulo || r.pagina }}</RouterLink>
            <template v-else>{{ r.pagina }}</template>
            <small v-if="r.status === 'importado'"> · {{ r.atores }} {{ r.atores === 1 ? 'ator' : 'atores' }}</small>
            <small v-if="r.mensagem"> · {{ r.mensagem }}</small>
          </span>
          <a class="wiki" :href="urlDaPagina(r.pagina)" target="_blank" rel="noopener" title="Abrir na wiki">wiki</a>
        </li>
      </ul>
    </section>
  </div>
</template>

<style scoped>
.categorias { display: flex; flex-wrap: wrap; gap: 8px; }
.chip {
  padding: 8px 16px; border-radius: 999px; border: 1px solid rgba(244, 237, 224, 0.12);
  background: rgba(244, 237, 224, 0.03); color: var(--muted); font-family: var(--ui); font-size: 12px; font-weight: 700; cursor: pointer;
}
.chip.ativa { color: var(--cream); border-color: rgba(var(--gold-rgb), 0.5); background: rgba(var(--gold-rgb), 0.1); }
.chip:disabled { cursor: default; }
.inicio { display: flex; gap: 8px; margin-top: 8px; }
.inicio .campo { flex: 1; min-width: 0; }
.importado .selo { border-color: rgba(111, 168, 160, 0.5); color: var(--teal); }
</style>
