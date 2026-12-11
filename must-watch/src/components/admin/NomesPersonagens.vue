<script setup>
/*
 * Admin → Importar dublagens: "Nomes e fotos dos personagens".
 * As obras importadas antes de o app guardar o nome brasileiro do personagem (o TMDB traz o do
 * crédito original: "Satoshi" em vez de "Ash Ketchum"), a foto do personagem (a coluna "Imagens") ou
 * o papel de quem fez outro personagem do mesmo ator: relê a ficha da wiki de cada uma e grava só isso
 * (services/nomesPersonagens.js).
 * Ninguém entra nem sai, nenhum dublador muda.
 * Percorre as dublagens de 50 em 50 (50 leituras por página); onde parou, os totais e as últimas
 * obras ficam neste navegador: dá para pausar, fechar a aba e continuar depois.
 */
import NomeDaObra from '@/components/admin/NomeDaObra.vue'
import { computed, onBeforeUnmount, ref } from 'vue'
import { useLocalStorage } from '@vueuse/core'
import { useUiStore } from '@/stores/ui'
import { useDublagensStore } from '@/stores/dublagens'
import { urlDaPagina } from '@/services/dublagemWiki/api'
import { numero } from '@/utils/numeros'
import { useFranquiaDoDia } from '@/composables/useFranquiaDoDia'

const ui = useUiStore()
const dublagens = useDublagensStore()

const PAUSA = 1500 // ms entre obras: não sobrecarrega a wiki
const ROTULOS = { nomes: 'completada', 'nada-novo': 'nada novo', 'sem-pagina': 'sem página', erro: 'erro' }
const totaisIniciais = () => ({ lidas: 0, processadas: 0, comNomes: 0, nomes: 0, fotos: 0, papeis: 0, nadaNovo: 0, erros: 0 })

// depoisDe: o id da última dublagem lida; fila: as obras da página atual que ainda faltam
const estado = useLocalStorage('mustwatch:nomes-personagens', { depoisDe: '', acabou: false, fila: [], totais: totaisIniciais() }, { mergeDefaults: true })
const registro = useLocalStorage('mustwatch:nomes-personagens-registro', [])

const rodando = ref(false)
const atual = ref('')
const { esperarFranquia } = useFranquiaDoDia()
let parar = false
const dormir = (ms) => new Promise((r) => setTimeout(r, ms))
const comecou = computed(() => Boolean(estado.value.depoisDe || estado.value.totais.lidas))

function anotar(obra, r) {
  if (r.status === 'sem-ficha') return
  registro.value = [{ chave: obra.chave, titulo: r.titulo || '', ...r, em: Date.now() }, ...registro.value].slice(0, 100)
  const t = estado.value.totais
  t.processadas++
  if (r.status === 'nomes') { t.comNomes++; t.nomes += r.nomes || 0; t.fotos = (t.fotos || 0) + (r.fotos || 0); t.papeis = (t.papeis || 0) + (r.papeis || 0) } else if (r.status === 'erro') t.erros++
  else t.nadaNovo++
}

/* a próxima página de dublagens: só as obras com página da wiki ligada entram na fila */
async function lerPagina(paginaDaObra) {
  const { lerDublagensEmPaginas } = await import('@/repositorios/dublagens/obra')
  const { obras, ultimo } = await lerDublagensEmPaginas(estado.value.depoisDe)
  estado.value.totais.lidas += obras.length
  estado.value.fila = obras.filter((o) => paginaDaObra(o))
  if (ultimo) estado.value.depoisDe = ultimo
  else estado.value.acabou = true
}

async function iniciar() {
  if (rodando.value || estado.value.acabou) return
  rodando.value = true
  parar = false
  let errosSeguidos = 0
  try {
    // carregado aqui: só o admin que usa a ferramenta baixa a wiki e o parser
    const { nomesDaObra, paginaDaObra } = await import('@/services/nomesPersonagens')
    while (!parar) {
      // perto do limite grátis do dia: espera renovar e continua (composables/useFranquiaDoDia.js)
      if (!(await esperarFranquia(() => parar, (t) => { atual.value = t }))) break
      if (!estado.value.fila.length) {
        if (estado.value.acabou) break
        atual.value = 'Lendo as próximas obras…'
        await lerPagina(paginaDaObra)
        continue
      }
      const obra = estado.value.fila[0]
      atual.value = paginaDaObra(obra)
      try {
        const r = await nomesDaObra(obra)
        anotar(obra, r)
        // o aparelho do admin relê a obra na próxima abertura (o cache não tem os nomes)
        if (r.status === 'nomes') dublagens.esquecer([obra.chave])
        errosSeguidos = 0
      } catch (erro) {
        anotar(obra, { status: 'erro', titulo: paginaDaObra(obra), mensagem: erro?.message || String(erro) })
        if (++errosSeguidos >= 5) {
          atual.value = 'Pausado: 5 erros seguidos. Confira a conexão e continue.'
          estado.value.fila = estado.value.fila.slice(1)
          parar = true
          break
        }
      }
      estado.value.fila = estado.value.fila.slice(1)
      await dormir(PAUSA)
    }
  } catch (erro) {
    atual.value = `Não foi possível ler as obras (${erro?.message || erro}).`
  } finally {
    rodando.value = false
    if (estado.value.acabou && !estado.value.fila.length) atual.value = 'Concluído ✓ Os elencos já mostram os nomes e as fotos; a página dos dubladores e a busca, depois da rotina de domingo.'
    else if (parar && !atual.value.startsWith('Pausado')) atual.value = 'Pausado.'
  }
}

function pausar() {
  parar = true
  atual.value = 'Pausando depois desta obra…'
}

async function recomecar() {
  if (rodando.value) return
  if (!(await ui.confirmar({ grupo: 'Nomes dos personagens', titulo: 'Recomeçar do início?', mensagem: 'Percorre todas as obras de novo. As que já têm os nomes não são gravadas outra vez.', confirmar: 'Recomeçar' }))) return
  estado.value = { depoisDe: '', acabou: false, fila: [], totais: totaisIniciais() }
  registro.value = []
  atual.value = ''
}

onBeforeUnmount(() => { parar = true })
</script>

<template>
  <section class="cartao">
    <h2>Nomes e fotos dos personagens</h2>
    <p class="texto">
      O TMDB traz o personagem como no crédito original ("Satoshi", "Musashi"); a ficha da wiki traz o nome da
      dublagem brasileira ("Ash Ketchum", "Jessie") e, em muitas, a foto de cada personagem (coluna "Imagens"), que as
      importações antigas não guardavam — assim como o papel de quem fez outro personagem do mesmo ator (a Nojiko,
      da mesma seiyū da Nami criança). O app relê a ficha de cada obra já importada e grava só o nome, a foto e o
      papel que faltam, de quem já tem dublador. Ninguém entra nem sai. O elenco do título muda na hora; a página do dublador (os rostos
      no pôster) e a busca por personagem, na rotina de domingo.
    </p>
    <div class="acoes">
      <button v-if="!rodando" class="btn-principal" type="button" :disabled="estado.acabou && !estado.fila.length" @click="iniciar">
        {{ comecou ? 'Continuar' : 'Iniciar' }}
      </button>
      <button v-else class="btn-principal" type="button" @click="pausar">Pausar</button>
      <button v-if="comecou" class="btn-secundario" type="button" :disabled="rodando" @click="recomecar">Recomeçar</button>
    </div>
    <p class="memoria">
      {{ numero(estado.totais.lidas) }} obras lidas<template v-if="estado.fila.length"> · {{ estado.fila.length }} na fila desta página</template>
      <template v-if="estado.acabou"> · todas lidas</template>
    </p>
    <p v-if="atual" class="atual">
      <span v-if="rodando" class="giro" aria-hidden="true"></span>
      {{ rodando && !atual.endsWith('…') ? `Processando: ${atual}` : atual }}
    </p>
    <p v-if="rodando" class="dica">Deixe esta aba aberta. Dá para usar outras abas enquanto isso.</p>
  </section>

  <section v-if="estado.totais.processadas" class="numeros">
    <div><strong>{{ numero(estado.totais.processadas) }}</strong><span>obras com ficha</span></div>
    <div class="ok"><strong>{{ numero(estado.totais.comNomes) }}</strong><span>completadas</span></div>
    <div class="ok"><strong>{{ numero(estado.totais.nomes) }}</strong><span>nomes</span></div>
    <div class="ok"><strong>{{ numero(estado.totais.fotos || 0) }}</strong><span>fotos</span></div>
    <div class="ok"><strong>{{ numero(estado.totais.papeis || 0) }}</strong><span>papéis</span></div>
    <div><strong>{{ numero(estado.totais.nadaNovo) }}</strong><span>nada novo</span></div>
    <div :class="{ erro: estado.totais.erros }"><strong>{{ numero(estado.totais.erros) }}</strong><span>erros</span></div>
  </section>

  <section v-if="registro.length" class="cartao">
    <h2>Últimas obras</h2>
    <ul class="registro">
      <li v-for="r in registro" :key="r.chave + r.em" :class="r.status">
        <span class="selo">{{ ROTULOS[r.status] || r.status }}</span>
        <span class="pagina">
          <RouterLink :to="{ name: 'detalhes', params: { tipo: r.chave.split(':')[0], id: r.chave.split(':')[1] } }"><NomeDaObra :chave="r.chave" :titulo="r.titulo" /></RouterLink>
          <small v-if="r.status === 'nomes' && r.nomes"> · {{ r.nomes }} {{ r.nomes === 1 ? 'nome' : 'nomes' }}<template v-if="r.exemplo"> (ex.: {{ r.exemplo }})</template></small>
          <small v-if="r.status === 'nomes' && r.fotos"> · {{ r.fotos }} {{ r.fotos === 1 ? 'foto' : 'fotos' }}</small>
          <small v-if="r.status === 'nomes' && r.papeis"> · {{ r.papeis }} {{ r.papeis === 1 ? 'papel' : 'papéis' }}</small>
          <small v-if="r.mensagem"> · {{ r.mensagem }}</small>
        </span>
        <a v-if="r.pagina" class="wiki" :href="urlDaPagina(r.pagina)" target="_blank" rel="noopener" title="Abrir na wiki">wiki</a>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.nomes .selo { border-color: rgba(var(--teal-rgb), 0.5); color: var(--teal); }
</style>
