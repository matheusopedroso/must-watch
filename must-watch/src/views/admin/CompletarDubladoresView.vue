<script setup>
/*
 * Completar dubladores (admin).
 * Lista os dubladores com dados faltando (foto, biografia, nascimento, local, situação, perfil profissional)
 * e preenche pela Dublagem Wiki e, no que continuar vazio, pela Wikipédia/Wikidata (foto livre do
 * Commons com o crédito, biografia, datas, local). Só preenche campos VAZIOS: nada salvo é trocado.
 * Só aceita a página da wiki cujo título bate com o nome, e no Wikidata a pessoa com o mesmo código
 * do TMDB ou, sem ele, com o mesmo nome marcada como dubladora — para não misturar pessoas.
 * Guarda também o código do Wikidata (links da página, aviso de falecimento) e de onde veio cada dado.
 * A fila e o progresso ficam salvos neste navegador: dá para pausar e continuar depois.
 * "Sem foto: à mão": quem a busca já tentou e continua sem foto, mais títulos primeiro (utils/listasAdminDubladores.js),
 * montada na hora de listar (sem leitura a mais).
 * No computador (tela larga), o resumo de tudo na coluna ao lado (components/admin/ResumoDosDubladores.vue).
 */
import { computed, onBeforeUnmount, ref } from 'vue'
import { useLocalStorage } from '@vueuse/core'
import { usePessoasStore } from '@/stores/pessoas'
import { useDubladoresStore } from '@/stores/dubladores'
import { listarDubladoresIncompletos } from '@/repositorios/pessoas'
import { candidatosSemFoto, semFotoParaMao } from '@/utils/listasAdminDubladores'
import { plural } from '@/utils/numeros'
import { useUiStore } from '@/stores/ui'
import DescricoesEmLote from '@/components/DescricoesEmLote.vue'
import AmostrasEmLote from '@/components/admin/AmostrasEmLote.vue'
import ResumoDosDubladores from '@/components/admin/ResumoDosDubladores.vue'
import { dataHora } from '@/utils/datas'
import { useFranquiaDoDia } from '@/composables/useFranquiaDoDia'

const ui = useUiStore()

const pessoas = usePessoasStore()
const dubladores = useDubladoresStore()

const PAUSA = 1200 // ms entre dubladores — não sobrecarrega a wiki
const DIA = 24 * 60 * 60 * 1000
const ROTULOS_CAMPOS = {
  foto: 'foto', biografia: 'biografia', nascimento: 'nascimento',
  localNascimento: 'local', situacao: 'situação', falecimento: 'falecimento', wikidata: 'Wikidata',
  perfilDublagem: 'perfil profissional',
}
const ROTULOS = { completado: 'completado', 'nada-novo': 'nada novo', 'sem-pagina': 'sem página (wiki nem Wikipédia)', erro: 'erro' }

const estadoInicial = () => ({
  fila: [],            // [{ id, nome, obras }] ainda por processar
  listadoEm: 0,
  semFoto: [],         // [{ id, nome, obras }] sem foto no cadastro nem no TMDB (para a lista "à mão")
  totais: { processados: 0, completados: 0, campos: 0, nadaNovo: 0, semPagina: 0, erros: 0 },
})
const estado = useLocalStorage('mustwatch:completar-dubladores', estadoInicial(), { mergeDefaults: true })
// id -> { status, em }: não é zerado ao recarregar a lista
// v2: com o Wikidata, quem já tinha sido visto passa de novo uma vez (para guardar o código e os links)
// v3: com o perfil profissional (início, primeiro trabalho, onde dubla…), todos passam de novo uma vez
const vistos = useLocalStorage('mustwatch:completar-dubladores-vistos-v3', {})

function podePular(id) {
  const v = vistos.value[id]
  if (!v?.status) return false
  if (v.status === 'completado' || v.status === 'nada-novo') return true
  // página pode ser criada na wiki depois: tenta de novo em 30 dias
  if (v.status === 'sem-pagina') return Date.now() - Number(v.em || 0) < 30 * DIA
  return false
}

const rodando = ref(false)
const listando = ref(false)
const atual = ref('')
// últimos dubladores processados — guardados no navegador para aparecerem ao voltar
const registro = useLocalStorage('mustwatch:completar-dubladores-registro', [])
const { esperarFranquia } = useFranquiaDoDia()
let parar = false

const dormir = (ms) => new Promise((r) => setTimeout(r, ms))
const pendentes = computed(() => estado.value.fila.length)

// Lê o banco uma vez e monta a fila (só quem falta e não foi visto)
async function listar() {
  if (rodando.value || listando.value) return
  listando.value = true
  atual.value = 'Procurando dubladores com dados faltando…'
  try {
    // o índice da Busca (já no aparelho) diz quem é dublador; só pessoas/ é lida (services/firebase/pessoas.js)
    const indice = await dubladores.carregar()
    const lista = await listarDubladoresIncompletos(indice)
    const fila = lista.filter((d) => !podePular(d.id)).map(({ id, nome, obras }) => ({ id, nome, obras }))
    estado.value = { ...estado.value, fila, semFoto: candidatosSemFoto(lista, indice), listadoEm: Date.now() }
    atual.value = `${lista.length} com dados faltando · ${fila.length} na fila (${lista.length - fila.length} já vistos)`
  } catch (erro) {
    atual.value = `Não foi possível listar os dubladores (${erro?.message || erro}).`
  } finally {
    listando.value = false
  }
}

// Preenche só os campos vazios com o que veio da wiki (mesma função do botão no modal)
const completar = (dublador) => pessoas.completarPelaWiki(dublador.id, dublador.nome)

function anotar(dublador, resultado) {
  registro.value = [{ ...dublador, ...resultado, em: Date.now() }, ...registro.value].slice(0, 100)
  if (resultado.status !== 'erro') vistos.value = { ...vistos.value, [dublador.id]: { status: resultado.status, em: Date.now() } }
  const t = estado.value.totais
  t.processados++
  if (resultado.status === 'completado') { t.completados++; t.campos += resultado.campos.length }
  else if (resultado.status === 'nada-novo') t.nadaNovo++
  else if (resultado.status === 'sem-pagina') t.semPagina++
  else t.erros++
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
      const dublador = estado.value.fila[0]
      atual.value = dublador.nome
      try {
        anotar(dublador, await completar(dublador))
        errosSeguidos = 0
      } catch (erro) {
        anotar(dublador, { status: 'erro', mensagem: erro?.message || String(erro) })
        if (++errosSeguidos >= 5) {
          atual.value = 'Pausado: 5 erros seguidos. Confira a conexão e continue.'
          estado.value.fila = estado.value.fila.slice(1)
          break
        }
      }
      estado.value.fila = estado.value.fila.slice(1)
      await dormir(PAUSA)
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
  if (!(await ui.confirmar({ grupo: 'Completar dubladores', titulo: 'Zerar os totais?', mensagem: 'A fila e os dubladores já vistos continuam.', confirmar: 'Zerar' }))) return
  estado.value = { ...estado.value, totais: estadoInicial().totais }
  registro.value = []
}

async function esquecerVistos() {
  if (rodando.value) return
  if (!(await ui.confirmar({ grupo: 'Completar dubladores', titulo: 'Esquecer os já vistos?', mensagem: 'Na próxima lista, todos os dubladores com dados faltando entram de novo na fila.', confirmar: 'Esquecer' }))) return
  vistos.value = {}
}

// quem a busca automática já tentou e continua sem foto: o admin envia pela página da pessoa
const paraMao = computed(() => semFotoParaMao(estado.value.semFoto, vistos.value))

const listadoHa = computed(() => dataHora(estado.value.listadoEm))

onBeforeUnmount(() => { parar = true })
</script>

<template>
  <div class="com-resumo">
    <div class="lote">
    <section class="cartao">
      <h2>Dubladores com dados faltando</h2>
      <p class="texto">
        Procura quem está sem foto, biografia, nascimento, local, situação ou perfil profissional e busca a página da pessoa na Dublagem Wiki;
        o que continuar faltando vem da Wikipédia e do Wikidata (a foto, só com licença livre e com o crédito).
        Só aceita a página cujo título é exatamente o nome do dublador, e só preenche campos vazios:
        nada que você já salvou é trocado. O progresso fica salvo: dá para pausar, fechar a aba e continuar depois.
      </p>

      <div class="acoes">
        <button v-if="!rodando" class="btn-principal" type="button" :disabled="listando" @click="iniciar">
          {{ pendentes ? 'Continuar' : 'Iniciar' }}
        </button>
        <button v-else class="btn-principal" type="button" @click="pausar">Pausar</button>
        <button class="btn-secundario" type="button" :disabled="rodando || listando" @click="listar">
          {{ listando ? 'Listando…' : 'Recarregar lista' }}
        </button>
      </div>
      <p class="memoria">
        {{ pendentes }} na fila<template v-if="listadoHa"> · lista de {{ listadoHa }}</template>
        · {{ Object.keys(vistos).length }} já vistos são pulados.
        <button v-if="Object.keys(vistos).length" class="link" type="button" :disabled="rodando" @click="esquecerVistos">Esquecer</button>
      </p>
      <p v-if="atual" class="atual">
        <span v-if="rodando || listando" class="giro" aria-hidden="true"></span>
        {{ rodando ? `Processando: ${atual}` : atual }}
      </p>
      <p v-if="rodando" class="dica">Deixe esta aba aberta. Dá para usar outras abas enquanto isso.</p>
    </section>

    <section class="numeros">
      <div><strong>{{ estado.totais.processados }}</strong><span>processados</span></div>
      <div class="ok"><strong>{{ estado.totais.completados }}</strong><span>completados</span></div>
      <div class="ok"><strong>{{ estado.totais.campos }}</strong><span>campos preenchidos</span></div>
      <div><strong>{{ estado.totais.nadaNovo }}</strong><span>nada novo</span></div>
      <div><strong>{{ estado.totais.semPagina }}</strong><span>sem página</span></div>
      <div :class="{ erro: estado.totais.erros }"><strong>{{ estado.totais.erros }}</strong><span>erros</span></div>
    </section>
    <p class="memoria centro">
      <button class="link" type="button" :disabled="rodando" @click="zerarTotais">Zerar totais</button>
    </p>

    <section v-if="paraMao.length" class="cartao">
      <h2>Sem foto: para completar à mão</h2>
      <p class="texto">
        A busca automática já passou por estes dubladores e não achou foto (nem na wiki, nem na Wikipédia, nem no TMDB).
        Quem tem mais títulos vem primeiro. Abra a página da pessoa e use o "Editar" para enviar a foto, de uma fonte com permissão de uso.
        Quem ganhou foto sai da lista no próximo "Recarregar lista".
      </p>
      <ul class="registro">
        <li v-for="d in paraMao" :key="d.id">
          <span class="selo">{{ plural(d.obras, 'título', 'títulos') }}</span>
          <span class="pagina"><RouterLink :to="{ name: 'ator', params: { id: d.id } }">{{ d.nome }}</RouterLink></span>
          <span></span>
        </li>
      </ul>
    </section>

    <DescricoesEmLote />

    <AmostrasEmLote />

    <section v-if="registro.length" class="cartao">
      <h2>Últimos dubladores</h2>
      <ul class="registro">
        <li v-for="r in registro" :key="r.id + r.em" :class="r.status">
          <span class="selo">{{ ROTULOS[r.status] || r.status }}</span>
          <span class="pagina">
            <RouterLink :to="{ name: 'ator', params: { id: r.id } }">{{ r.nome }}</RouterLink>
            <small v-if="r.campos"> · {{ r.campos.map((c) => ROTULOS_CAMPOS[c] || c).join(', ') }}</small>
            <small v-if="r.fontes?.length"> · de {{ r.fontes.join(' e ') }}</small>
            <small v-if="r.mensagem"> · {{ r.mensagem }}</small>
          </span>
          <a v-if="r.url" class="wiki" :href="r.url" target="_blank" rel="noopener" title="Abrir na wiki">wiki</a>
          <span v-else></span>
        </li>
      </ul>
    </section>
    </div>
    <!-- só no computador: o resumo da página, seguindo a rolagem -->
    <ResumoDosDubladores :estado="estado" :vistos="Object.keys(vistos).length" :rodando="rodando" :listando="listando" />
  </div>
</template>

<style scoped>
.completado .selo { border-color: rgba(var(--teal-rgb), 0.5); color: var(--teal); }
.memoria.centro { margin: -8px 0 0; text-align: center; }
</style>
