<script setup>
/*
 * Admin → Dublagens: "Completar versões pela wiki".
 * Obras com 2+ dublagens na ficha cujas vozes foram cadastradas antes de existir a versão por
 * dublador: relê a página da wiki de cada uma e marca em qual dublagem cada voz está (e o
 * estúdio, se estiver vazio). Ninguém entra nem sai; o que foi marcado à mão fica.
 * Com a versão marcada, o dublador passa a aparecer na página de cada estúdio em que dublou.
 * A fila vem de indices/versoesPendentes (rotina de domingo / reconstruir-estudios.js): 1 leitura.
 * Fila, vistos e totais ficam neste navegador: dá para pausar e continuar depois.
 */
import NomeDaObra from '@/components/admin/NomeDaObra.vue'
import { computed, onBeforeUnmount, ref } from 'vue'
import { useLocalStorage } from '@vueuse/core'
import { useDublagensStore } from '@/stores/dublagens'
import { useUiStore } from '@/stores/ui'
import { carregarVersoesPendentes } from '@/repositorios/indices'
import { urlDaPagina } from '@/services/dublagemWiki/api'
import { dataHora, dataNumerica } from '@/utils/datas'
import { useFranquiaDoDia } from '@/composables/useFranquiaDoDia'

const dublagens = useDublagensStore()
const ui = useUiStore()

const PAUSA = 1500 // ms entre obras: não sobrecarrega a wiki
const ROTULOS = { completado: 'completado', 'nada-novo': 'nada novo', 'sem-pagina': 'sem página', 'sem-ficha': 'sem ficha', erro: 'erro' }
const totaisIniciais = () => ({ processadas: 0, completadas: 0, vozes: 0, nadaNovo: 0, erros: 0 })

const estado = useLocalStorage('mustwatch:completar-versoes', { fila: [], listadoEm: 0, totalNaFila: 0, totais: totaisIniciais() }, { mergeDefaults: true })
const vistos = useLocalStorage('mustwatch:completar-versoes-vistos', {}) // chave -> status (não volta para a fila)
const registro = useLocalStorage('mustwatch:completar-versoes-registro', [])

const rodando = ref(false)
const listando = ref(false)
const atual = ref('')
const { esperarFranquia } = useFranquiaDoDia()
let parar = false
const dormir = (ms) => new Promise((r) => setTimeout(r, ms))

const listadoEm = computed(() => dataHora(estado.value.listadoEm))

async function listar() {
  if (rodando.value || listando.value) return
  listando.value = true
  try {
    const doc = await carregarVersoesPendentes()
    if (!doc) {
      atual.value = 'A fila ainda não foi gerada: rode o reconstruir-estudios.js com --gravar (ou espere a rotina de domingo).'
      return
    }
    const fila = (doc.obras || []).filter((o) => !vistos.value[o.c])
    estado.value = { ...estado.value, fila, listadoEm: Date.now(), totalNaFila: doc.obras?.length || 0 }
    const geradaEm = dataNumerica(doc.atualizadoEm) || '?'
    atual.value = `${fila.length} obras na fila (${(doc.obras?.length || 0) - fila.length} já vistas; lista de ${geradaEm})`
  } catch (erro) {
    atual.value = `Não foi possível ler a fila (${erro?.message || erro}).`
  } finally {
    listando.value = false
  }
}

function anotar(item, r) {
  // pagina: a ligada, ou a achada pelo título (r.pagina, conferida pelas dublagens)
  registro.value = [{ chave: item.c, titulo: r.titulo || item.t, ...r, pagina: r.pagina || item.p, em: Date.now() }, ...registro.value].slice(0, 100)
  if (r.status !== 'erro') vistos.value = { ...vistos.value, [item.c]: r.status }
  const t = estado.value.totais
  t.processadas++
  if (r.status === 'completado') { t.completadas++; t.vozes += r.marcadas || 0 } else if (r.status === 'erro') t.erros++
  else t.nadaNovo++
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
      const item = estado.value.fila[0]
      atual.value = item.t
      try {
        // carregado aqui: só o admin que usa a ferramenta baixa a wiki e o parser
        const { completarVersoesDaObra } = await import('@/services/completarVersoes')
        anotar(item, await completarVersoesDaObra(item, { dublagens }))
        errosSeguidos = 0
      } catch (erro) {
        anotar(item, { status: 'erro', mensagem: erro?.message || String(erro) })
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
    if (!estado.value.fila.length) atual.value = 'Fila concluída ✓ A página de cada estúdio já mostra as obras novas.'
    else if (parar) atual.value = 'Pausado.'
  }
}

function pausar() {
  parar = true
  atual.value = 'Pausando depois desta obra…'
}

async function esquecerVistos() {
  if (rodando.value) return
  if (!(await ui.confirmar({ grupo: 'Completar versões', titulo: 'Esquecer as já vistas?', mensagem: 'Na próxima lista, todas as obras pendentes entram de novo na fila.', confirmar: 'Esquecer' }))) return
  vistos.value = {}
  estado.value = { ...estado.value, totais: totaisIniciais() }
  registro.value = []
}

onBeforeUnmount(() => { parar = true })
</script>

<template>
  <section class="cartao">
    <h2>Completar versões pela wiki</h2>
    <p class="texto">
      Obras com mais de uma dublagem cujas vozes foram cadastradas sem dizer de qual dublagem são. O app relê a
      página da wiki de cada uma e marca a versão de cada voz já cadastrada (e o estúdio, se estiver vazio).
      Ninguém entra nem sai, e o que foi marcado à mão fica. Com isso, quem dublou em duas dublagens aparece na
      página dos dois estúdios.
    </p>
    <div class="acoes">
      <button v-if="!rodando" class="btn-principal" type="button" :disabled="listando" @click="iniciar">
        {{ estado.fila.length ? 'Continuar' : 'Iniciar' }}
      </button>
      <button v-else class="btn-principal" type="button" @click="pausar">Pausar</button>
      <button class="btn-secundario" type="button" :disabled="rodando || listando" @click="listar">
        {{ listando ? 'Lendo…' : 'Atualizar a fila' }}
      </button>
    </div>
    <p class="memoria">
      {{ estado.fila.length }} na fila<template v-if="listadoEm"> · lida em {{ listadoEm }}</template>
      · {{ Object.keys(vistos).length }} já vistas neste navegador
      <button v-if="Object.keys(vistos).length" class="link" type="button" :disabled="rodando" @click="esquecerVistos">Esquecer</button>
    </p>
    <p v-if="atual" class="atual">
      <span v-if="rodando" class="giro" aria-hidden="true"></span>
      {{ rodando ? `Processando: ${atual}` : atual }}
    </p>
    <p v-if="rodando" class="dica">Deixe esta aba aberta. Dá para usar outras abas enquanto isso.</p>
  </section>

  <section v-if="estado.totais.processadas" class="numeros">
    <div><strong>{{ estado.totais.processadas }}</strong><span>obras</span></div>
    <div class="ok"><strong>{{ estado.totais.completadas }}</strong><span>completadas</span></div>
    <div class="ok"><strong>{{ estado.totais.vozes }}</strong><span>vozes com versão</span></div>
    <div><strong>{{ estado.totais.nadaNovo }}</strong><span>sem o que marcar</span></div>
    <div :class="{ erro: estado.totais.erros }"><strong>{{ estado.totais.erros }}</strong><span>erros</span></div>
  </section>

  <section v-if="registro.length" class="cartao">
    <h2>Últimas obras</h2>
    <ul class="registro">
      <li v-for="r in registro" :key="r.chave + r.em" :class="r.status">
        <span class="selo">{{ ROTULOS[r.status] || r.status }}</span>
        <span class="pagina">
          <RouterLink :to="{ name: 'detalhes', params: { tipo: r.chave.split(':')[0], id: r.chave.split(':')[1] } }"><NomeDaObra :chave="r.chave" :titulo="r.titulo" /></RouterLink>
          <small v-if="r.status === 'completado'"> · {{ r.marcadas }} {{ r.marcadas === 1 ? 'voz' : 'vozes' }}</small>
          <small v-if="r.semPar"> · {{ r.semPar }} sem par na wiki</small>
          <small v-if="r.achada"> · página achada pelo título (as dublagens conferem)</small>
          <small v-if="r.mensagem"> · {{ r.mensagem }}</small>
        </span>
        <a v-if="r.pagina" class="wiki" :href="urlDaPagina(r.pagina)" target="_blank" rel="noopener" title="Abrir na wiki">wiki</a>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.completado .selo { border-color: rgba(var(--teal-rgb), 0.5); color: var(--teal); }
</style>
