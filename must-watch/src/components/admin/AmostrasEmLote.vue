<script setup>
/*
 * Admin → Completar dubladores → "Vozes da Dublagem Wiki": puxa as amostras de voz da wiki de
 * dublador em dublador (o mesmo "Puxar da Dublagem Wiki" do modal: services/amostrasDaWiki.js).
 * Até 2 por dublador, 20 s cada (utils/amostrasVoz.js → MAX_DA_WIKI, MAX_DURACAO_WIKI).
 *
 * O que custa, por dublador: 1 leitura do cadastro (pessoas/{id}, lida em lotes de 30 e guardada no
 * aparelho o dia), e só para quem a wiki tem amostra: 1 a 2 envios ao Storage (~120 KB cada) e 1
 * chamada que grava a lista. A fila sai do índice dos dubladores (1 leitura por dia, já no aparelho);
 * quem já tem áudio é pulado sem ir à wiki. A fila e o progresso ficam salvos neste navegador.
 */
import { computed, onBeforeUnmount, ref } from 'vue'
import { useLocalStorage } from '@vueuse/core'
import { usePessoasStore } from '@/stores/pessoas'
import { useDubladoresStore } from '@/stores/dubladores'
import { useUiStore } from '@/stores/ui'
import { useFranquiaDoDia } from '@/composables/useFranquiaDoDia'
import { puxarAmostrasDaWiki } from '@/services/amostrasDaWiki'
import { ehAudio, MAX_DA_WIKI, MAX_DURACAO_WIKI } from '@/utils/amostrasVoz'
import { tituloDaPaginaWiki } from '@/utils/fontes'
import { dataHora } from '@/utils/datas'

const pessoas = usePessoasStore()
const dubladores = useDubladoresStore()
const ui = useUiStore()
const { esperarFranquia } = useFranquiaDoDia()

const PAUSA = 1500 // ms entre dubladores: não sobrecarrega a wiki
const LOTE_LEITURA = 30 // cadastros lidos de uma vez (1 consulta)
const DIA = 24 * 60 * 60 * 1000
const ROTULOS = { puxado: 'puxado', 'ja-tem': 'já tem', 'sem-pagina': 'sem página', 'sem-amostra': 'sem amostra na wiki', erro: 'erro' }

const estadoInicial = () => ({
  fila: [], // [{ id, nome }] ainda por processar, os de mais títulos primeiro
  listadoEm: 0,
  totais: { processados: 0, puxados: 0, audios: 0, jaTem: 0, semAmostra: 0, erros: 0 },
})
const estado = useLocalStorage('mustwatch:amostras-wiki', estadoInicial(), { mergeDefaults: true })
const vistos = useLocalStorage('mustwatch:amostras-wiki-vistos', {}) // id → { status, em }
const registro = useLocalStorage('mustwatch:amostras-wiki-registro', [])

// a versão do leitor das páginas (services/dublagemWiki/perfis.js → amostrasDaPaginaWiki): ao
// melhorar a leitura, quem ficou "sem amostra" com a versão anterior volta para a fila
// 2: o campo "demo", vários campos na mesma linha e a tabela "Amostras de Dublagem"
const LEITOR_WIKI = 2

// sem página ou sem amostra: a wiki pode ganhar depois — tenta de novo em 60 dias
function podePular(id) {
  const v = vistos.value[id]
  if (!v?.status || v.status === 'erro') return false
  if (v.status === 'sem-amostra' && v.leitor !== LEITOR_WIKI) return false
  if (v.status === 'sem-pagina' || v.status === 'sem-amostra') return Date.now() - Number(v.em || 0) < 60 * DIA
  return true
}

const rodando = ref(false)
const listando = ref(false)
const atual = ref('')
let parar = false
const dormir = (ms) => new Promise((r) => setTimeout(r, ms))
const pendentes = computed(() => estado.value.fila.length)
const listadoHa = computed(() => dataHora(estado.value.listadoEm))

async function listar() {
  if (rodando.value || listando.value) return
  listando.value = true
  atual.value = 'Montando a fila…'
  try {
    const todos = await dubladores.carregar()
    const fila = [...todos]
      .filter((d) => d?.id && d.nome && !podePular(String(d.id)))
      .sort((a, b) => (Number(b.obras) || 0) - (Number(a.obras) || 0))
      .map((d) => ({ id: String(d.id), nome: d.nome }))
    estado.value = { ...estado.value, fila, listadoEm: Date.now() }
    atual.value = `${fila.length} na fila (${todos.length - fila.length} já vistos)`
  } catch (erro) {
    atual.value = `Não foi possível montar a fila (${erro?.message || erro}).`
  } finally {
    listando.value = false
  }
}

// soma (sinal 1) ou desfaz (sinal -1) um resultado nos totais
function contar({ status, n = 0 }, sinal = 1) {
  const t = estado.value.totais
  if (status === 'puxado') { t.puxados += sinal; t.audios += sinal * n }
  else if (status === 'ja-tem') t.jaTem += sinal
  else if (status === 'sem-pagina' || status === 'sem-amostra') t.semAmostra += sinal
  else t.erros += sinal
}

const linhaDe = (d, r) => ({ id: d.id, nome: d.nome, status: r.status, n: r.novas?.length || 0, url: r.url || null, mensagem: r.mensagem || '', em: Date.now() })

function anotar(d, r) {
  registro.value = [linhaDe(d, r), ...registro.value].slice(0, 100)
  if (r.status !== 'erro') vistos.value = { ...vistos.value, [d.id]: { status: r.status, em: Date.now(), leitor: LEITOR_WIKI } }
  estado.value.totais.processados++
  contar(linhaDe(d, r))
}

/*
 * "Tentar de novo" numa linha do registro (sem amostra, sem página ou erro): processa só esse
 * dublador agora, troca a linha pelo resultado novo e acerta os totais (sem contar 2 vezes).
 */
const tentandoDeNovo = ref('')
const podeTentarDeNovo = (linha) => ['sem-amostra', 'sem-pagina', 'erro'].includes(linha.status)
async function tentarDeNovo(linha) {
  if (rodando.value || tentandoDeNovo.value) return
  tentandoDeNovo.value = linha.id
  const d = { id: linha.id, nome: linha.nome }
  let r
  try {
    r = await processar(d, [d.id])
  } catch (erro) {
    r = { status: 'erro', novas: [], mensagem: erro?.message || String(erro) }
  } finally {
    tentandoDeNovo.value = ''
  }
  const nova = linhaDe(d, r)
  contar(linha, -1)
  contar(nova)
  registro.value = registro.value.map((x) => (x === linha || (x.id === linha.id && x.em === linha.em) ? nova : x))
  if (r.status !== 'erro') vistos.value = { ...vistos.value, [d.id]: { status: r.status, em: Date.now(), leitor: LEITOR_WIKI } }
  if (r.status === 'puxado') ui.avisar(`${d.nome}: ${nova.n === 1 ? '1 áudio' : `${nova.n} áudios`} ✓`)
}

// um dublador: quem já tem áudio é pulado sem ir à wiki (o cadastro já vem no lote de leitura)
async function processar(d, ids = estado.value.fila.slice(0, LOTE_LEITURA).map((x) => x.id)) {
  await pessoas.carregarVarios(ids)
  const complemento = pessoas.complementoDe(d.id)
  const amostras = complemento?.amostras || []
  if (amostras.some(ehAudio)) return { status: 'ja-tem', novas: [] }
  const r = await puxarAmostrasDaWiki({
    pessoaId: d.id, nome: d.nome, amostras,
    pagina: tituloDaPaginaWiki(complemento?.perfilDublagem?.fonte),
    aoAndar: (texto) => { atual.value = `${d.nome} · ${texto}` },
  })
  if (r.novas.length) await pessoas.salvarAmostras(d.id, [...amostras, ...r.novas])
  return r
}

async function iniciar() {
  if (rodando.value) return
  if (!estado.value.fila.length) await listar()
  if (!estado.value.fila.length) return
  rodando.value = true
  parar = false
  let errosSeguidos = 0
  try {
    while (!parar && estado.value.fila.length) {
      // perto do limite grátis do dia: espera renovar e continua (composables/useFranquiaDoDia.js)
      if (!(await esperarFranquia(() => parar, (t) => { atual.value = t }))) break
      const d = estado.value.fila[0]
      atual.value = d.nome
      let r
      try {
        r = await processar(d)
        errosSeguidos = r.status === 'erro' ? errosSeguidos + 1 : 0
      } catch (erro) {
        r = { status: 'erro', novas: [], mensagem: erro?.message || String(erro) }
        errosSeguidos++
      }
      anotar(d, r)
      estado.value.fila = estado.value.fila.slice(1)
      if (errosSeguidos >= 5) {
        atual.value = 'Pausado: 5 erros seguidos. Confira a conexão e continue.'
        break
      }
      // quem já tinha áudio nem foi à wiki: segue sem esperar
      if (r.status !== 'ja-tem') await dormir(PAUSA)
    }
  } finally {
    rodando.value = false
    if (!estado.value.fila.length) atual.value = 'Fila concluída ✓'
    else if (parar) atual.value = 'Pausado.'
  }
}

function pausar() {
  parar = true
  atual.value = 'Pausando depois deste dublador…'
}

async function zerarTotais() {
  if (rodando.value) return
  if (!(await ui.confirmar({ grupo: 'Vozes da wiki', titulo: 'Zerar os totais?', mensagem: 'A fila e os dubladores já vistos continuam.', confirmar: 'Zerar' }))) return
  estado.value = { ...estado.value, totais: estadoInicial().totais }
  registro.value = []
}

// espaço aproximado do que este lote já enviou (48 kbps ≈ 6 KB/s, até MAX_DURACAO_WIKI s)
const espacoAproximado = computed(() => {
  const mb = (estado.value.totais.audios * MAX_DURACAO_WIKI * 6) / 1024
  return mb >= 1024 ? `${(mb / 1024).toFixed(1)} GB` : `${Math.round(mb)} MB`
})

onBeforeUnmount(() => { parar = true })
</script>

<template>
  <section class="cartao">
    <h2>Vozes da Dublagem Wiki</h2>
    <p class="texto">
      Puxa as amostras de voz da página de cada dublador na wiki: até {{ MAX_DA_WIKI }} por pessoa, cortadas em {{ MAX_DURACAO_WIKI }} s.
      Quem já tem áudio é pulado sem ir à wiki. Os de mais títulos vêm primeiro; o progresso fica salvo: dá para pausar e continuar depois.
    </p>

    <div class="acoes">
      <button v-if="!rodando" class="btn-principal" type="button" :disabled="listando" @click="iniciar">
        {{ pendentes ? 'Continuar' : 'Iniciar' }}
      </button>
      <button v-else class="btn-principal" type="button" @click="pausar">Pausar</button>
      <button class="btn-secundario" type="button" :disabled="rodando || listando" @click="listar">
        {{ listando ? 'Listando…' : 'Recarregar fila' }}
      </button>
    </div>
    <p class="memoria">
      {{ pendentes }} na fila<template v-if="listadoHa"> · fila de {{ listadoHa }}</template>
      · {{ Object.keys(vistos).length }} já vistos · ~{{ espacoAproximado }} enviados por aqui
    </p>
    <p v-if="atual" class="atual">
      <span v-if="rodando || listando" class="giro" aria-hidden="true"></span>
      {{ rodando ? `Processando: ${atual}` : atual }}
    </p>

    <div class="numeros m-t-default">
      <div><strong>{{ estado.totais.processados }}</strong><span>processados</span></div>
      <div class="ok"><strong>{{ estado.totais.puxados }}</strong><span>com voz nova</span></div>
      <div class="ok"><strong>{{ estado.totais.audios }}</strong><span>áudios</span></div>
      <div><strong>{{ estado.totais.jaTem }}</strong><span>já tinham</span></div>
      <div><strong>{{ estado.totais.semAmostra }}</strong><span>sem amostra</span></div>
      <div :class="{ erro: estado.totais.erros }"><strong>{{ estado.totais.erros }}</strong><span>erros</span></div>
    </div>
    <p class="memoria centro">
      <button class="link" type="button" :disabled="rodando" @click="zerarTotais">Zerar totais</button>
    </p>

    <ul v-if="registro.length" class="registro">
      <li v-for="r in registro" :key="r.id + r.em" :class="r.status === 'puxado' ? 'completado' : r.status">
        <span class="selo">{{ ROTULOS[r.status] || r.status }}</span>
        <span class="pagina">
          <RouterLink :to="{ name: 'ator', params: { id: r.id } }">{{ r.nome }}</RouterLink>
          <small v-if="r.n"> · {{ r.n === 1 ? '1 áudio' : `${r.n} áudios` }}</small>
          <small v-if="r.mensagem"> · {{ r.mensagem }}</small>
        </span>
        <!-- a 3ª coluna da linha (admin.css → .registro li): o tentar de novo ao lado do link da wiki -->
        <span class="d-flex align-center gap-default">
          <button
            v-if="podeTentarDeNovo(r)"
            class="tentar"
            type="button"
            :disabled="rodando || Boolean(tentandoDeNovo)"
            :title="`Puxar as vozes de ${r.nome} de novo`"
            @click="tentarDeNovo(r)"
          >
            {{ tentandoDeNovo === r.id ? 'Tentando…' : 'Tentar de novo' }}
          </button>
          <a v-if="r.url" class="wiki" :href="r.url" target="_blank" rel="noopener" title="Abrir na wiki">wiki</a>
        </span>
      </li>
    </ul>
  </section>
</template>

<style scoped>
/* o mesmo tom do link "wiki" da linha (admin.css → .wiki) */
.tentar {
  padding: 0; border: 0; background: none; cursor: pointer;
  color: var(--gold); font: inherit; font-size: 0.6875rem; font-weight: 600; text-decoration: underline;
}
.tentar:hover:not(:disabled), .tentar:focus-visible { color: var(--cream); outline: none; }
.tentar:disabled { color: var(--muted); cursor: default; text-decoration: none; }
.completado .selo { border-color: rgba(var(--teal-rgb), 0.5); color: var(--teal); }
.memoria.centro { margin: 0; text-align: center; }
</style>
