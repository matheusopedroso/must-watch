<script setup>
/*
 * Admin → Auditoria: "Completar com o DubLanet".
 * Até 27/11/2026 o lote importava a wiki e, se o DubLanet estivesse fora do ar, seguia em frente: a obra
 * ficava só com a wiki e, já cadastrada, não voltava a ser completada. Esta ferramenta passa pelas
 * importadas sozinhas e ainda não conferidas ("Para conferir"), de 25 em 25: a que tem alguém do elenco
 * principal sem voz consulta o DubLanet e grava o que for seguro (as mesmas regras do lote).
 * Custo: 1 leitura por obra da lista (o documento lido é usado direto) e 1 gravação por obra que ganhar voz.
 * O DubLanet fora do ar pausa (a obra fica para o próximo "Continuar"). Cursor e totais neste navegador.
 */
import { computed, onBeforeUnmount, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { useLocalStorage } from '@vueuse/core'
import { useDublagensStore } from '@/stores/dublagens'
import { useEstudiosStore } from '@/stores/estudios'
import { useUiStore } from '@/stores/ui'
import { useFranquiaDoDia } from '@/composables/useFranquiaDoDia'

const dublagens = useDublagensStore()
const estudios = useEstudiosStore()
const ui = useUiStore()

const PAUSA = 1500 // ms entre obras: não sobrecarrega o DubLanet
const ROTULOS = { completado: 'completado', completa: 'completa', 'ja-conferida': 'já conferida', 'sem-dublanet': 'nada no DubLanet', erro: 'erro' }
const totaisIniciais = () => ({ lidas: 0, completadas: 0, vozes: 0, completas: 0, semDublanet: 0, erros: 0 })

// cursor: o id da última obra vista; fila: as do bloco lido que faltam processar (com o documento)
const estado = useLocalStorage('mustwatch:completar-dublanet', { cursor: '', fim: false, totais: totaisIniciais() }, { mergeDefaults: true })
const registro = useLocalStorage('mustwatch:completar-dublanet-registro', [])
const fila = ref([])

const rodando = ref(false)
const atual = ref('')
const { esperarFranquia } = useFranquiaDoDia()
let parar = false
const dormir = (ms) => new Promise((r) => setTimeout(r, ms))
const comecou = computed(() => estado.value.totais.lidas > 0 || Boolean(estado.value.cursor))

function anotar(item, r) {
  registro.value = [{ chave: item.chave, titulo: r.titulo || item.chave, ...r, em: Date.now() }, ...registro.value].slice(0, 60)
  const t = estado.value.totais
  t.lidas++
  if (r.status === 'completado') { t.completadas++; t.vozes += r.vozes || 0 }
  else if (r.status === 'erro') t.erros++
  else if (r.status === 'sem-dublanet') t.semDublanet++
  else t.completas++
}

async function proximoBloco() {
  const { listarParaCompletar } = await import('@/repositorios/dublagens/obra')
  const r = await listarParaCompletar(estado.value.cursor)
  fila.value = r.itens
  if (r.fim) estado.value.fim = true
  return r.itens.length > 0
}

async function iniciar() {
  if (rodando.value) return
  rodando.value = true
  parar = false
  let errosSeguidos = 0
  try {
    const { completarObraPeloDublanet } = await import('@/services/importacaoEmLote')
    while (!parar) {
      // perto do limite grátis do dia: espera renovar e continua (composables/useFranquiaDoDia.js)
      if (!(await esperarFranquia(() => parar, (t) => { atual.value = t }))) break
      if (!fila.value.length) {
        if (estado.value.fim && estado.value.cursor) break
        atual.value = 'Lendo as próximas 25…'
        if (!(await proximoBloco())) break
      }
      const item = fila.value[0]
      atual.value = item.chave
      try {
        anotar(item, await completarObraPeloDublanet(item, { dublagens, estudios }))
        errosSeguidos = 0
      } catch (erro) {
        // o DubLanet fora do ar: para nesta obra (ela fica na fila para o "Continuar")
        if (erro?.code === 'dublanet-fora') {
          atual.value = `Pausado: ${erro.message}. Continue quando o site voltar.`
          parar = true
          break
        }
        anotar(item, { status: 'erro', mensagem: erro?.message || String(erro) })
        if (++errosSeguidos >= 5) {
          atual.value = 'Pausado: 5 erros seguidos. Confira a conexão e continue.'
          fila.value = fila.value.slice(1)
          estado.value.cursor = item.chave
          break
        }
      }
      fila.value = fila.value.slice(1)
      estado.value.cursor = item.chave
      await dormir(PAUSA)
    }
  } catch (erro) {
    atual.value = `Pausado: não deu para ler a lista (${erro?.message || erro}).`
  } finally {
    rodando.value = false
    if (estado.value.fim && !fila.value.length) atual.value = 'Lista concluída ✓'
    else if (parar && !atual.value.startsWith('Pausado')) atual.value = 'Pausado.'
  }
}

function pausar() {
  parar = true
  atual.value = 'Pausando depois desta obra…'
}

async function recomecar() {
  if (rodando.value) return
  if (!(await ui.confirmar({ grupo: 'Completar com o DubLanet', titulo: 'Recomeçar do início?', mensagem: 'Passa de novo por todas as importadas sozinhas e ainda não conferidas (1 leitura por obra).', confirmar: 'Recomeçar' }))) return
  estado.value = { cursor: '', fim: false, totais: totaisIniciais() }
  fila.value = []
  registro.value = []
  atual.value = ''
}

onBeforeUnmount(() => { parar = true })
</script>

<template>
  <section class="cartao">
    <h2>Completar com o DubLanet</h2>
    <p class="texto">
      Até 27/11 o lote seguia em frente quando o DubLanet estava fora do ar, e a obra ficava só com a wiki. Esta
      ferramenta passa pelas importadas sozinhas e ainda não conferidas: quem tem alguém do elenco principal sem voz
      consulta o DubLanet e ganha o que for seguro. Custa 1 leitura por obra da lista e 1 gravação por obra que ganhar voz.
    </p>
    <div class="acoes">
      <button v-if="!rodando" class="btn-principal" type="button" :disabled="estado.fim && !fila.length && comecou" @click="iniciar">
        {{ comecou ? 'Continuar' : 'Iniciar' }}
      </button>
      <button v-else class="btn-principal" type="button" @click="pausar">Pausar</button>
      <button v-if="comecou" class="btn-secundario" type="button" :disabled="rodando" @click="recomecar">Recomeçar</button>
    </div>
    <p v-if="atual" class="atual">
      <span v-if="rodando" class="giro" aria-hidden="true"></span>
      {{ rodando ? `Processando: ${atual}` : atual }}
    </p>
    <p v-if="rodando" class="dica">Deixe esta aba aberta. Dá para usar outras abas enquanto isso.</p>
  </section>

  <section v-if="estado.totais.lidas" class="numeros">
    <div><strong>{{ estado.totais.lidas }}</strong><span>obras lidas</span></div>
    <div class="ok"><strong>{{ estado.totais.completadas }}</strong><span>completadas</span></div>
    <div class="ok"><strong>{{ estado.totais.vozes }}</strong><span>linhas do DubLanet</span></div>
    <div><strong>{{ estado.totais.completas }}</strong><span>já completas</span></div>
    <div><strong>{{ estado.totais.semDublanet }}</strong><span>nada no DubLanet</span></div>
    <div :class="{ erro: estado.totais.erros }"><strong>{{ estado.totais.erros }}</strong><span>erros</span></div>
  </section>

  <section v-if="registro.length" class="cartao">
    <h2>Últimas obras</h2>
    <ul class="registro">
      <li v-for="r in registro" :key="r.chave + r.em" :class="r.status">
        <span class="selo">{{ ROTULOS[r.status] || r.status }}</span>
        <span class="pagina">
          <RouterLink :to="{ name: 'detalhes', params: { tipo: r.chave.split(':')[0], id: r.chave.split(':')[1] } }">{{ r.titulo }}</RouterLink>
          <small v-if="r.status === 'completado'"> · {{ r.vozes }} {{ r.vozes === 1 ? 'linha' : 'linhas' }}</small>
          <small v-if="r.divergencias"> · {{ r.divergencias }} {{ r.divergencias === 1 ? 'diferença' : 'diferenças' }} com a wiki</small>
          <small v-if="r.mensagem"> · {{ r.mensagem }}</small>
        </span>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.completado .selo { border-color: rgba(var(--teal-rgb), 0.5); color: var(--teal); }
</style>
