<script setup>
/*
 * Completar dubladores (admin).
 * Lista os dubladores com dados faltando (foto, biografia, nascimento, local, situação)
 * e preenche pela Dublagem Wiki. Só preenche campos VAZIOS: nada que já foi salvo é trocado.
 * Só aceita a página da wiki cujo título bate com o nome, para não misturar pessoas.
 * A fila e o progresso ficam salvos neste navegador: dá para pausar e continuar depois.
 */
import { computed, onBeforeUnmount, ref } from 'vue'
import { useLocalStorage } from '@vueuse/core'
import CabecalhoTela from '@/components/CabecalhoTela.vue'
import { useContaStore } from '@/stores/conta'
import { usePessoasStore } from '@/stores/pessoas'
import { listarDubladoresIncompletosFirebase } from '@/services/firebase'

const conta = useContaStore()
const pessoas = usePessoasStore()
const ehAdmin = computed(() => Boolean(conta.usuario?.admin))

const PAUSA = 1200 // ms entre dubladores — não sobrecarrega a wiki
const DIA = 24 * 60 * 60 * 1000
const ROTULOS_CAMPOS = {
  foto: 'foto', biografia: 'biografia', nascimento: 'nascimento',
  localNascimento: 'local', situacao: 'situação', falecimento: 'falecimento',
}
const ROTULOS = { completado: 'completado', 'nada-novo': 'nada novo', 'sem-pagina': 'sem página na wiki', erro: 'erro' }

const estadoInicial = () => ({
  fila: [],            // [{ id, nome, obras }] ainda por processar
  listadoEm: 0,
  totais: { processados: 0, completados: 0, campos: 0, nadaNovo: 0, semPagina: 0, erros: 0 },
})
const estado = useLocalStorage('mustwatch:completar-dubladores', estadoInicial(), { mergeDefaults: true })
// id -> { status, em }: não é zerado ao recarregar a lista
const vistos = useLocalStorage('mustwatch:completar-dubladores-vistos', {})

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
const registro = ref([])
let parar = false

const dormir = (ms) => new Promise((r) => setTimeout(r, ms))
const pendentes = computed(() => estado.value.fila.length)

// Lê o banco uma vez e monta a fila (só quem falta e não foi visto)
async function listar() {
  if (rodando.value || listando.value) return
  listando.value = true
  atual.value = 'Procurando dubladores com dados faltando…'
  try {
    const lista = await listarDubladoresIncompletosFirebase()
    const fila = lista.filter((d) => !podePular(d.id)).map(({ id, nome, obras }) => ({ id, nome, obras }))
    estado.value = { ...estado.value, fila, listadoEm: Date.now() }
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
  registro.value = [{ ...dublador, ...resultado, em: Date.now() }, ...registro.value].slice(0, 150)
  if (resultado.status !== 'erro') vistos.value = { ...vistos.value, [dublador.id]: { status: resultado.status, em: Date.now() } }
  const t = estado.value.totais
  t.processados++
  if (resultado.status === 'completado') { t.completados++; t.campos += resultado.campos.length }
  else if (resultado.status === 'nada-novo') t.nadaNovo++
  else if (resultado.status === 'sem-pagina') t.semPagina++
  else t.erros++
}

async function iniciar() {
  if (rodando.value || !ehAdmin.value) return
  if (!estado.value.fila.length) await listar()
  if (!estado.value.fila.length) return
  rodando.value = true
  parar = false
  let errosSeguidos = 0
  try {
    while (!parar && estado.value.fila.length) {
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

function zerarTotais() {
  if (rodando.value) return
  if (!window.confirm('Zerar os totais? A fila e os dubladores já vistos continuam.')) return
  estado.value = { ...estado.value, totais: estadoInicial().totais }
  registro.value = []
}

function esquecerVistos() {
  if (rodando.value) return
  if (!window.confirm('Esquecer os dubladores já vistos neste navegador? Na próxima lista, todos com dados faltando entram de novo.')) return
  vistos.value = {}
}

const listadoHa = computed(() => {
  if (!estado.value.listadoEm) return ''
  return new Date(estado.value.listadoEm).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
})

onBeforeUnmount(() => { parar = true })
</script>

<template>
  <CabecalhoTela titulo="Completar dubladores" subtitulo="dados pela Dublagem Wiki" />

  <div class="lote">
    <p v-if="!ehAdmin" class="aviso-admin">Esta ferramenta é só para administradores.</p>

    <template v-else>
      <section class="cartao">
        <h2>Dubladores com dados faltando</h2>
        <p class="texto">
          Procura quem está sem foto, biografia, nascimento, local ou situação e busca a página da pessoa na wiki.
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

      <section v-if="registro.length" class="cartao">
        <h2>Últimos dubladores</h2>
        <ul class="registro">
          <li v-for="r in registro" :key="r.id + r.em" :class="r.status">
            <span class="selo">{{ ROTULOS[r.status] || r.status }}</span>
            <span class="pagina">
              <RouterLink :to="{ name: 'ator', params: { id: r.id } }">{{ r.nome }}</RouterLink>
              <small v-if="r.campos"> · {{ r.campos.map((c) => ROTULOS_CAMPOS[c] || c).join(', ') }}</small>
              <small v-if="r.mensagem"> · {{ r.mensagem }}</small>
            </span>
            <a v-if="r.url" class="wiki" :href="r.url" target="_blank" rel="noopener" title="Abrir na wiki">wiki</a>
            <span v-else></span>
          </li>
        </ul>
      </section>
    </template>
  </div>
</template>

<style scoped>
.lote { width: min(900px, calc(100% - 32px)); margin: 0 auto 40px; display: grid; gap: 16px; }
.aviso-admin { color: var(--muted); text-align: center; margin-top: 40px; }
.cartao { padding: 18px; border-radius: 18px; background: rgba(244, 237, 224, 0.035); border: 1px solid rgba(244, 237, 224, 0.08); }
.cartao h2 { margin: 0 0 8px; font-family: var(--display); font-size: 1.3rem; }
.texto { margin: 0 0 14px; color: var(--muted); font-size: 12.5px; line-height: 1.6; }
.acoes { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 16px; }
.btn-principal, .btn-secundario {
  min-height: 42px; padding: 0 20px; border-radius: 999px; cursor: pointer;
  font-family: var(--ui); font-weight: 700; font-size: 12px; letter-spacing: 0.08em; text-transform: uppercase;
}
.btn-principal { border: 0; background: linear-gradient(180deg, var(--gold), #d9a63a); color: #231803; }
.btn-secundario { border: 1px solid rgba(244, 237, 224, 0.2); background: none; color: var(--cream); }
button:disabled { opacity: 0.5; }
.atual { display: flex; align-items: center; gap: 8px; margin: 14px 0 0; color: var(--gold); font-size: 12.5px; overflow-wrap: anywhere; }
.dica { margin: 6px 0 0; color: var(--muted); font-size: 11.5px; }
.giro {
  width: 12px; height: 12px; flex: 0 0 auto; border-radius: 50%;
  border: 2px solid rgba(232, 184, 75, 0.3); border-top-color: var(--gold); animation: girar 0.8s linear infinite;
}
@keyframes girar { to { transform: rotate(360deg); } }
.numeros { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 10px; }
.numeros div { padding: 14px; border-radius: 14px; background: rgba(244, 237, 224, 0.035); border: 1px solid rgba(244, 237, 224, 0.08); }
.numeros strong { display: block; font-family: var(--display); font-size: 1.6rem; }
.numeros span { color: var(--muted); font-size: 11px; }
.numeros .ok strong { color: var(--teal); }
.numeros .erro strong { color: #d98a78; }
.registro { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; max-height: 420px; overflow-y: auto; }
.registro li {
  display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 10px;
  padding: 8px 10px; border-radius: 10px; background: rgba(244, 237, 224, 0.03); font-size: 12.5px;
}
.selo {
  padding: 3px 8px; border-radius: 999px; border: 1px solid rgba(244, 237, 224, 0.14);
  color: var(--muted); font-size: 10px; font-weight: 700; white-space: nowrap;
}
.completado .selo { border-color: rgba(111, 168, 160, 0.5); color: var(--teal); }
.erro .selo { border-color: rgba(217, 138, 120, 0.5); color: #d98a78; }
.pagina { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pagina a { color: var(--cream); }
.pagina small { color: var(--muted); }
.wiki { color: var(--muted); font-size: 11px; }
.wiki:hover { color: var(--gold); }
.memoria { margin: 12px 0 0; color: var(--muted); font-size: 11.5px; }
.memoria.centro { margin: -6px 0 0; text-align: center; }
.memoria .link {
  margin-left: 6px; padding: 0; border: 0; background: none; color: var(--gold);
  font: inherit; text-decoration: underline; cursor: pointer;
}
</style>
