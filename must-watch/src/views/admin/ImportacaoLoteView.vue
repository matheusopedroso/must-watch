<script setup>
/*
 * Importação de dublagens em lote (admin).
 * Percorre uma categoria da Dublagem Wiki, página por página, e importa o que
 * for seguro. O progresso fica salvo neste navegador: dá para pausar, fechar a aba
 * e continuar depois de onde parou.
 */
import { computed, onBeforeUnmount, ref } from 'vue'
import { useLocalStorage } from '@vueuse/core'
import { useDublagensStore } from '@/stores/dublagens'
import { useEstudiosStore } from '@/stores/estudios'
import { listarPaginasDaCategoria, urlDaPagina } from '@/services/dublagemWiki'
import { paginasJaImportadasFirebase } from '@/services/firebase'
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
  fila: [],           // páginas do bloco atual que faltam processar
  terminou: false,
  totais: { processadas: 0, importadas: 0, atores: 0, jaTinham: 0, semCorrespondencia: 0, erros: 0, puladas: 0 },
})
const estado = useLocalStorage('mustwatch:importacao-lote', estadoInicial(), { mergeDefaults: true })

/*
 * Páginas já vistas neste navegador: título da página -> { status, em }.
 * Não é zerado ao recomeçar, para pular o que já foi feito sem abrir de novo.
 */
const vistas = useLocalStorage('mustwatch:importacao-lote-paginas', {})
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
  if (feitas.size) {
    const novas = { ...vistas.value }
    for (const t of feitas) novas[t] = { status: 'ja-tem', em: Date.now() }
    vistas.value = novas
  }
  const restantes = pendentes.filter((t) => !feitas.has(t))
  return { restantes, puladas: titulos.length - restantes.length }
}

const rodando = ref(false)
const atual = ref('')
// últimas páginas processadas — guardadas no navegador para aparecerem ao voltar
const registro = useLocalStorage('mustwatch:importacao-lote-registro', [])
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

  registro.value = [{ pagina, ...resultado, em: Date.now() }, ...registro.value].slice(0, 100)
  vistas.value = { ...vistas.value, [pagina]: { status: resultado.status, em: Date.now() } }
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
        const bloco = await listarPaginasDaCategoria(estado.value.categoria, estado.value.continuar)
        estado.value.continuar = bloco.continuar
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
      await dormir(PAUSA_ENTRE_PAGINAS)
    }
  } catch (erro) {
    atual.value = `Pausado: não foi possível listar as páginas (${erro?.message || erro}).`
  } finally {
    rodando.value = false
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
}

async function recomecar() {
  if (rodando.value) return
  if (!(await ui.confirmar({ grupo: 'Importar dublagens', titulo: 'Recomeçar a categoria?', mensagem: 'Os totais serão zerados. As páginas já feitas são puladas rapidamente.', confirmar: 'Recomeçar' }))) return
  trocarCategoria(estado.value.categoria)
}

// Esquece as páginas vistas neste navegador (as que estão no banco continuam sendo puladas)
async function esquecerVistas() {
  if (rodando.value) return
  if (!(await ui.confirmar({ grupo: 'Importar dublagens', titulo: 'Esquecer as páginas vistas?', mensagem: 'As que não tiveram correspondência serão tentadas de novo.', confirmar: 'Esquecer' }))) return
  vistas.value = {}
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
      </div>
      <p class="memoria">
        {{ Object.keys(vistas).length }} páginas já vistas neste navegador são puladas automaticamente.
        <button v-if="Object.keys(vistas).length" class="link" type="button" :disabled="rodando" @click="esquecerVistas">Esquecer</button>
      </p>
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
  padding: 8px 14px; border-radius: 999px; border: 1px solid rgba(244, 237, 224, 0.12);
  background: rgba(244, 237, 224, 0.03); color: var(--muted); font-family: var(--ui); font-size: 12px; font-weight: 700; cursor: pointer;
}
.chip.ativa { color: var(--cream); border-color: rgba(232, 184, 75, 0.5); background: rgba(232, 184, 75, 0.1); }
.chip:disabled { cursor: default; }
.importado .selo { border-color: rgba(111, 168, 160, 0.5); color: var(--teal); }
</style>
