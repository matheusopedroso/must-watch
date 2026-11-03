<script setup>
/*
 * Admin → Divulgação → Contatos: quem abordar (dubladores, canais, podcasts) e em que pé está cada
 * conversa. O funil no topo conta e filtra por etapa; quem recebeu mensagem há 6 dias ou mais sobe
 * com "hora do follow-up". "Escrever mensagem" abre o gerador (GeradorMensagem.vue): modelo por
 * etapa, já com o nome, os personagens no app, o link da página aberta e o convite. Ligado a um
 * dublador do app, o contato também ganha o atalho para o cartão da voz; ligado a um estúdio do app
 * (tipo Estúdio), o atalho para o cartão do estúdio.
 * Cada mudança de etapa entra no histórico do contato, com a mensagem usada: o painel "Respostas"
 * mostra qual primeira mensagem responde mais. Ao abrir: quem usou o convite que recebeu vai sozinho
 * para "Entrou no app" (1 consulta aos convites), e dubladores com o mesmo nome de um do app podem
 * ser ligados de uma vez (a lista de dubladores que o app já guarda por 1 dia).
 * A busca também procura no app: um dublador que ainda não é contato aparece em "No app", e
 * "Adicionar e escrever" cria o contato (com a página ligada) e já abre a mensagem dele.
 * Vindo do "Abordar" da página do dublador (?voz=<id>): abre a mensagem dele, ou o acha em "No app".
 * Regras: utils/contatosDivulgacao.js. Gravação: services/firebase/contatosDivulgacao.js
 * (1 consulta ao abrir, 1 gravação por mudança). Lista vazia: "Importar sugestões" (src/dados/contatosIniciais.js).
 */
import { computed, nextTick, onMounted, ref } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { useUiStore } from '@/stores/ui'
import { useDubladoresStore } from '@/stores/dubladores'
import FormContato from '@/components/admin/divulgacao/FormContato.vue'
import GeradorMensagem from '@/components/admin/divulgacao/GeradorMensagem.vue'
import HojeContatos from '@/components/admin/divulgacao/HojeContatos.vue'
import SugestoesContatos from '@/components/admin/divulgacao/SugestoesContatos.vue'
import VozesDoApp from '@/components/admin/divulgacao/VozesDoApp.vue'
import * as repoContatosDivulgacao from '@/repositorios/contatosDivulgacao'
import {
  ETAPAS, TIPOS, alvoDaVoz, comEvento, contatoDaSugestao, contagemPorEtapa, contatosVisiveis, diasDesde, entraramPeloConvite, horaDoFollowup, linkDaPagina, linkDoEstudio,
  mudancaDeEtapa, paginasParaLigar, porcentagem, respostasPorModelo, rotuloDaPrioridade, rotuloDoTipo, textoDoEvento, vozesDaBusca,
} from '@/utils/contatosDivulgacao'
import { modeloPorId } from '@/utils/mensagensDivulgacao'
import { diaMesCurto as dataCurta } from '@/utils/datas'

const ui = useUiStore()
const dubladores = useDubladoresStore()
const contatos = ref([])
const carregando = ref(false)
const ocupado = ref(null) // id do contato sendo gravado ('novo' no formulário de criação)
const editando = ref(null) // id do contato aberto no formulário, ou 'novo'
const escrevendo = ref(null) // id do contato com o gerador de mensagem aberto
const etapa = ref('')
const tipo = ref('')
const busca = ref('')

async function carregar() {
  carregando.value = true
  try {
    contatos.value = await repoContatosDivulgacao.listarContatos()
  } catch (e) {
    ui.avisar(`Não foi possível carregar os contatos (${e?.message || e})`)
  } finally {
    carregando.value = false
  }
  verificarConvites()
}
onMounted(async () => {
  const lista = Promise.resolve(dubladores.carregar()).catch(() => {}) // para ligar as páginas pelo nome (cache de 1 dia)
  await carregar()
  await lista
  abrirDaPagina()
})

/* o "Abordar" da página do dublador (?voz=<id>): a mensagem dele, ou ele em "No app" */
const route = useRoute()
const router = useRouter()
function abrirDaPagina() {
  const voz = route.query.voz
  if (!voz) return
  const { voz: _usado, ...resto } = route.query
  router.replace({ query: resto }) // atualizar a página não repete
  const alvo = alvoDaVoz(contatos.value, dubladores.itens, voz)
  if (alvo?.contato) escreverPara(alvo.contato)
  else if (alvo?.busca) busca.value = alvo.busca
  else ui.avisar('Esse dublador não está na lista de dubladores do app.')
}

/* quem usou o convite que recebeu vai sozinho para "Entrou no app" */
async function verificarConvites() {
  const comConvite = contatos.value.filter((c) => c.convite && c.status !== 'entrou')
  if (!comConvite.length) return
  try {
    const usos = await repoContatosDivulgacao.usosDosConvites(comConvite.map((c) => c.convite))
    for (const c of entraramPeloConvite(comConvite, usos)) {
      const campos = { status: 'entrou', historico: comEvento(c.historico, { tipo: 'etapa', etapa: 'entrou', automatico: true }) }
      trocar(c.id, campos)
      await repoContatosDivulgacao.atualizarContato(c.id, campos)
      ui.avisar(`${c.nome} entrou no app com o convite ✓`)
    }
  } catch {
    /* sem conferir agora: na próxima abertura confere de novo */
  }
}

const contagem = computed(() => contagemPorEtapa(contatos.value))
const lista = computed(() => contatosVisiveis(contatos.value, { etapa: etapa.value, tipo: tipo.value, busca: busca.value }))
// os tipos que existem na lista (o filtro só aparece quando há mais de um)
const tiposPresentes = computed(() => TIPOS.filter((t) => contatos.value.some((c) => (c.tipo || 'dublador') === t.id)))
const respostas = computed(() => respostasPorModelo(contatos.value))
const rotuloDoModelo = (id) => (id === 'outra' ? 'Outra / sem o gerador' : modeloPorId(id)?.rotulo || id)
const historicoDe = (c) => [...c.historico].reverse().map((e) => ({ ...e, texto: textoDoEvento(e, rotuloDoModelo) })).filter((e) => e.texto)

/* sugestão do app → contato novo, já com a página ligada (devolve o contato, ou null) */
async function adicionarSugestao(d) {
  if (ocupado.value) return null
  ocupado.value = `sugestao-${d.id}`
  try {
    const salvo = await repoContatosDivulgacao.salvarContato(contatoDaSugestao(d))
    if (!contatos.value.some((c) => c.id === salvo.id)) contatos.value = [...contatos.value, salvo]
    ui.avisar(`${salvo.nome} entrou na lista ✓`)
    return salvo
  } catch (e) {
    ui.avisar(e?.message || 'Não deu para adicionar agora.')
    return null
  } finally {
    ocupado.value = null
  }
}

/* a busca no app: o dublador que ainda não é contato vira contato e a mensagem dele já abre */
const vozesNoApp = computed(() => vozesDaBusca(contatos.value, dubladores.itens, busca.value))
async function adicionarEEscrever(d) {
  const salvo = await adicionarSugestao(d)
  if (salvo) escreverPara(salvo)
}

/* "Hoje": tocar num nome limpa os filtros, abre o gerador dele e rola até o cartão */
async function escreverPara(c) {
  etapa.value = ''
  tipo.value = ''
  busca.value = ''
  editando.value = null
  escrevendo.value = c.id
  await nextTick()
  document.getElementById(`contato-${c.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

/* ligar as páginas de uma vez: mesmo nome de UM dublador do app (homônimo fica de fora) */
const paraLigar = computed(() => paginasParaLigar(contatos.value, dubladores.itens))
async function ligarPaginas() {
  const pares = paraLigar.value.map((p) => ({ id: p.contato.id, pessoaId: String(p.dublador.id) }))
  if (!pares.length || ocupado.value) return
  ocupado.value = 'ligar'
  try {
    await repoContatosDivulgacao.ligarPaginas(pares)
    for (const { id, pessoaId } of pares) trocar(id, { pessoaId })
    ui.avisar(`${pares.length} ${pares.length === 1 ? 'página ligada' : 'páginas ligadas'} ✓`)
  } catch (e) {
    ui.avisar(`Não deu para ligar (${e?.message || e})`)
  } finally {
    ocupado.value = null
  }
}
const atrasados = computed(() => contatos.value.filter((c) => horaDoFollowup(c)).length)
const trocar = (id, mudanca) => { contatos.value = contatos.value.map((c) => (c.id === id ? { ...c, ...mudanca } : c)) }

async function mudarEtapa(c, nova, modelo = null) {
  const base = mudancaDeEtapa(nova)
  if (!base || ocupado.value) return
  // o histórico guarda a etapa e, vindo do "Copiar e marcar", a mensagem usada
  const mudanca = { ...base, historico: comEvento(c.historico, { tipo: 'etapa', etapa: nova, ...(modelo ? { modelo } : {}) }) }
  const antes = { status: c.status, contatoEm: c.contatoEm, historico: c.historico }
  trocar(c.id, mudanca)
  ocupado.value = c.id
  try {
    await repoContatosDivulgacao.atualizarContato(c.id, mudanca)
  } catch (e) {
    trocar(c.id, antes)
    ui.avisar(`Não deu para salvar a etapa (${e?.message || e})`)
  } finally {
    ocupado.value = null
  }
}

/* anotações: grava ao sair do campo, só se mudou */
async function salvarNotas(c, texto) {
  const notas = String(texto || '').slice(0, 2000)
  if (notas === c.notas) return
  trocar(c.id, { notas })
  try {
    await repoContatosDivulgacao.atualizarContato(c.id, { notas })
  } catch (e) {
    ui.avisar(`Não deu para salvar as anotações (${e?.message || e})`)
  }
}

async function salvarFormulario(dados, c = null) {
  ocupado.value = c?.id || 'novo'
  try {
    const salvo = await repoContatosDivulgacao.salvarContato(dados, c?.id || null)
    if (c) trocar(c.id, salvo)
    else if (contatos.value.some((x) => x.id === salvo.id)) throw new Error('Já existe um contato com esse nome.')
    else contatos.value = [...contatos.value, salvo]
    editando.value = null
    ui.avisar(c ? 'Contato atualizado ✓' : `${salvo.nome} entrou na lista ✓`)
  } catch (e) {
    ui.avisar(e?.message || 'Não deu para salvar agora.')
  } finally {
    ocupado.value = null
  }
}

async function apagar(c) {
  if (ocupado.value) return
  if (!(await ui.confirmar({ grupo: 'Contatos', titulo: `Tirar ${c.nome} da lista?`, mensagem: 'As anotações também saem.', confirmar: 'Tirar', perigo: true }))) return
  ocupado.value = c.id
  try {
    await repoContatosDivulgacao.apagarContato(c.id)
    contatos.value = contatos.value.filter((x) => x.id !== c.id)
    editando.value = null
  } catch (e) {
    ui.avisar(`Não deu para tirar (${e?.message || e})`)
  } finally {
    ocupado.value = null
  }
}

async function importarSugestoes() {
  ocupado.value = 'importar'
  try {
    const { CONTATOS_INICIAIS } = await import('@/dados/contatosIniciais')
    const novos = await repoContatosDivulgacao.importarContatos(CONTATOS_INICIAIS, contatos.value.map((c) => c.id))
    contatos.value = [...contatos.value, ...novos]
    ui.avisar(novos.length ? `${novos.length} contatos importados ✓` : 'Todos já estavam na lista.')
  } catch (e) {
    ui.avisar(`Não deu para importar (${e?.message || e})`)
  } finally {
    ocupado.value = null
  }
}

/* o convite gerado no "Escrever mensagem" fica no contato (o próximo texto usa o mesmo) */
async function guardarConvite(c, codigo) {
  const campos = { convite: codigo, historico: comEvento(c.historico, { tipo: 'convite', codigo }) }
  trocar(c.id, campos)
  try {
    await repoContatosDivulgacao.atualizarContato(c.id, campos)
  } catch (e) {
    ui.avisar(`O convite foi criado, mas não ficou guardado no contato (${e?.message || e})`)
  }
}

const ultimoContato = (c) => {
  if (!c.contatoEm) return ''
  const dias = diasDesde(c.contatoEm)
  const data = dataCurta(c.contatoEm)
  return `Último contato ${data} (${dias === 0 ? 'hoje' : dias === 1 ? 'ontem' : `há ${dias} dias`})`
}
</script>

<template>
  <div class="lote">
    <section class="cartao">
      <h2>Contatos</h2>
      <p class="texto">
        Dubladores, canais e podcasts para abordar, e em que pé está cada conversa. Ligue o dublador à página dele no app:
        a mensagem pronta já vai com o link da página aberta, que abre sem convite.
      </p>
      <div class="funil d-grid gap-sx" role="group" aria-label="Filtrar por etapa">
        <button
          v-for="e in ETAPAS" :key="e.id" class="etapa d-grid gap-sx p-default" type="button"
          :class="{ ativa: etapa === e.id }" :aria-pressed="etapa === e.id" @click="etapa = etapa === e.id ? '' : e.id"
        >
          <strong>{{ contagem[e.id] }}</strong>
          <span>{{ e.rotulo }}</span>
        </button>
      </div>
      <div class="d-flex flex-wrap align-center gap-sx m-t-default">
        <input v-model="busca" class="busca" type="search" placeholder="Buscar contato ou dublador do app" aria-label="Buscar contatos e dubladores do app" />
        <span v-if="atrasados" class="selo hora">{{ atrasados }} na hora do follow-up</span>
        <button class="btn-secundario m-l-auto" type="button" :disabled="carregando" @click="carregar">Atualizar</button>
        <button class="btn-principal" type="button" :disabled="editando === 'novo'" @click="editando = 'novo'">Novo contato</button>
      </div>
      <div v-if="tiposPresentes.length > 1" class="d-flex flex-wrap gap-sx m-t-default" role="group" aria-label="Filtrar por tipo">
        <button class="chip" :class="{ ativo: !tipo }" type="button" :aria-pressed="!tipo" @click="tipo = ''">Todos</button>
        <button
          v-for="t in tiposPresentes" :key="t.id" class="chip" :class="{ ativo: tipo === t.id }" type="button"
          :aria-pressed="tipo === t.id" @click="tipo = tipo === t.id ? '' : t.id"
        >{{ t.rotulo }}</button>
      </div>
      <div v-if="paraLigar.length" class="ligar d-flex flex-wrap align-center gap-sx p-default m-t-default">
        <span>
          {{ paraLigar.length }} {{ paraLigar.length === 1 ? 'dublador tem' : 'dubladores têm' }} página no app com o mesmo nome
          ({{ paraLigar.slice(0, 3).map((p) => p.contato.nome).join(', ') }}{{ paraLigar.length > 3 ? '…' : '' }}).
        </span>
        <button class="btn-secundario m-l-auto" type="button" :disabled="ocupado === 'ligar'" @click="ligarPaginas">
          {{ ocupado === 'ligar' ? 'Ligando…' : 'Ligar as páginas' }}
        </button>
      </div>
    </section>

    <!-- a busca também acha quem ainda não é contato: os dubladores do app com esse nome -->
    <section v-if="vozesNoApp.length" class="cartao">
      <h2>No app</h2>
      <p class="texto">
        {{ vozesNoApp.length === 1 ? 'Um dublador do Must Watch ainda não está' : 'Dubladores do Must Watch que ainda não estão' }}
        nos contatos. "Adicionar e escrever" cria o contato com a página ligada e abre a mensagem.
      </p>
      <VozesDoApp :vozes="vozesNoApp" :ocupado="ocupado" acao="Adicionar e escrever" @adicionar="adicionarEEscrever" />
    </section>

    <HojeContatos v-if="contatos.length" :contatos="contatos" @escrever="escreverPara" />

    <SugestoesContatos v-if="contatos.length" :contatos="contatos" :ocupado="ocupado" @adicionar="adicionarSugestao" />

    <section v-if="respostas.enviados" class="cartao">
      <h2>Respostas</h2>
      <p class="texto">
        {{ respostas.responderam }} de {{ respostas.enviados }} responderam ({{ porcentagem(respostas.responderam, respostas.enviados) }}).
        Pela primeira mensagem enviada (o modelo fica guardado quando você usa "Copiar e marcar"):
      </p>
      <ul class="respostas d-grid gap-sx lista-limpa">
        <li v-for="r in respostas.porModelo" :key="r.modelo" class="d-flex flex-wrap align-center gap-sx">
          <span class="resposta-nome">{{ rotuloDoModelo(r.modelo) }}</span>
          <span class="barra" aria-hidden="true"><span :style="{ width: porcentagem(r.responderam, r.enviados) }"></span></span>
          <span class="detalhe">{{ r.responderam }}/{{ r.enviados }} · {{ porcentagem(r.responderam, r.enviados) }}</span>
        </li>
      </ul>
    </section>

    <section v-if="editando === 'novo'" class="cartao">
      <h2>Novo contato</h2>
      <FormContato :salvando="ocupado === 'novo'" @salvar="salvarFormulario($event)" @cancelar="editando = null" />
    </section>

    <section v-if="carregando && !contatos.length" class="cartao"><p class="texto">Carregando…</p></section>
    <section v-else-if="!contatos.length" class="cartao">
      <p class="texto">Nenhum contato ainda. Comece pelas sugestões da pesquisa (28 dubladores ativos nas redes e 4 canais/podcasts) ou adicione o seu.</p>
      <button class="btn-principal" type="button" :disabled="ocupado === 'importar'" @click="importarSugestoes">
        {{ ocupado === 'importar' ? 'Importando…' : 'Importar sugestões' }}
      </button>
    </section>
    <section v-else-if="!lista.length" class="cartao">
      <p class="texto">{{ vozesNoApp.length ? 'Nenhum contato com essa busca: quem bateu no app está em "No app", acima.' : 'Ninguém nesta etapa ou com essa busca.' }}</p>
    </section>

    <ul v-else class="itens d-grid gap-sx lista-limpa">
      <li v-for="c in lista" :id="`contato-${c.id}`" :key="c.id" class="item p-default" :class="{ atrasado: horaDoFollowup(c), descartado: c.status === 'descartado' }">
        <FormContato v-if="editando === c.id" :contato="c" :salvando="ocupado === c.id" @salvar="salvarFormulario($event, c)" @cancelar="editando = null" />
        <div v-else class="ficha">
          <div class="info d-grid gap-sx">
            <div class="d-flex flex-wrap align-center gap-sx">
              <strong class="nome">{{ c.nome }}</strong>
              <span class="selo">{{ rotuloDoTipo(c.tipo) }}</span>
              <span class="prioridade" :class="`p${c.prioridade}`">{{ rotuloDaPrioridade(c.prioridade) }}</span>
              <span v-if="c.seguidores" class="seguidores">{{ c.seguidores }}</span>
            </div>
            <span v-if="c.papeis" class="papeis">{{ c.papeis }}</span>
            <span v-if="c.motivo" class="detalhe">{{ c.motivo }}</span>
            <div v-if="c.redes.length" class="d-flex flex-wrap gap-sx">
              <a v-for="r in c.redes" :key="r.url" class="rede" :href="r.url" target="_blank" rel="noopener">
                <small>{{ r.rede }}</small> {{ r.handle }}
              </a>
            </div>
            <div class="d-flex flex-wrap gap-default detalhe">
              <a v-if="c.pessoaId" :href="linkDaPagina(c.pessoaId)" target="_blank" rel="noopener">Página no app</a>
              <a v-else-if="c.estudioId" :href="linkDoEstudio(c.estudioId)" target="_blank" rel="noopener">Página no app</a>
              <span v-else-if="c.tipo === 'dublador' || c.tipo === 'estudio'">Sem página ligada</span>
              <a v-if="c.fonte" :href="c.fonte" target="_blank" rel="noopener">Fonte</a>
            </div>
            <details v-if="historicoDe(c).length" class="historico detalhe">
              <summary>Histórico ({{ historicoDe(c).length }})</summary>
              <ol class="d-grid gap-sx m-t-sx">
                <li v-for="(e, i) in historicoDe(c)" :key="i"><time>{{ dataCurta(e.em) }}</time> {{ e.texto }}</li>
              </ol>
            </details>
            <div class="d-flex flex-wrap align-center gap-sx m-t-sx">
              <button class="btn-principal" type="button" :aria-expanded="escrevendo === c.id" @click="escrevendo = escrevendo === c.id ? null : c.id">Escrever mensagem</button>
              <RouterLink
                v-if="c.pessoaId" class="btn-secundario"
                :to="{ name: 'divulgacao', query: { aba: 'cartoes', modelo: 'voz', voz: c.pessoaId } }"
              >Cartão</RouterLink>
              <RouterLink
                v-if="c.pessoaId" class="link"
                :to="{ name: 'divulgacao', query: { aba: 'cartoes', modelo: 'voz', voz: c.pessoaId, formato: 'link' } }"
              >prévia do link</RouterLink>
              <!-- estúdio: o cartão dele (Divulgação → Cartões → Um estúdio, já escolhido) -->
              <RouterLink
                v-if="c.estudioId" class="btn-secundario"
                :to="{ name: 'divulgacao', query: { aba: 'cartoes', modelo: 'estudio', estudio: c.estudioId } }"
              >Cartão</RouterLink>
              <button class="link" type="button" @click="editando = c.id; escrevendo = null">editar</button>
              <button class="link" type="button" :disabled="ocupado === c.id" @click="apagar(c)">tirar</button>
            </div>
          </div>

          <div class="lado d-grid gap-sx">
            <span v-if="horaDoFollowup(c)" class="selo hora">Hora do follow-up</span>
            <label class="d-grid gap-sx">
              <span class="rotulo">Etapa</span>
              <select :id="`etapa-${c.id}`" class="campo-lista" :value="c.status" :disabled="ocupado === c.id" @change="mudarEtapa(c, $event.target.value)">
                <option v-for="e in ETAPAS" :key="e.id" :value="e.id">{{ e.rotulo }}</option>
              </select>
            </label>
            <span v-if="c.contatoEm" class="detalhe">{{ ultimoContato(c) }}</span>
            <label class="d-grid gap-sx">
              <span class="rotulo">Anotações</span>
              <textarea
                :id="`notas-${c.id}`" class="campo-lista" rows="2" maxlength="2000" :value="c.notas"
                placeholder="O que mandou, o que respondeu…" @blur="salvarNotas(c, $event.target.value)"
              ></textarea>
            </label>
          </div>
        </div>
        <GeradorMensagem
          v-if="escrevendo === c.id && editando !== c.id" class="m-t-default" :contato="c"
          @fechar="escrevendo = null" @marcar="mudarEtapa(c, $event.etapa, $event.modelo)" @convite="guardarConvite(c, $event)"
        />
      </li>
    </ul>
  </div>
</template>

<style scoped>
/* funil: 6 etapas numa linha (3 no celular), tocar filtra */
.funil { grid-template-columns: repeat(6, minmax(0, 1fr)); }
.etapa {
  border-radius: var(--raio); border: 1px solid rgba(var(--cream-rgb), 0.08); background: rgba(var(--cream-rgb), 0.03);
  color: inherit; font: inherit; text-align: center; cursor: pointer;
}
.etapa:hover, .etapa:focus-visible { border-color: rgba(var(--gold-rgb), 0.5); outline: none; }
.etapa.ativa { border-color: var(--gold); background: rgba(var(--gold-rgb), 0.1); }
.etapa strong { font-family: var(--display); font-size: 1.5rem; font-variant-numeric: tabular-nums; }
.etapa span { color: var(--muted); font-size: var(--texto-min); font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; }
.busca {
  flex: 1 1 240px; min-width: 0; min-height: 40px; padding: 0 16px; border-radius: var(--raio-pilula); border: 1px solid rgba(var(--cream-rgb), 0.14);
  background: rgba(var(--cream-rgb), 0.04); color: var(--cream); font-family: var(--ui); font-size: 13px; outline: none;
}
.busca:focus { border-color: rgba(var(--gold-rgb), 0.5); }
.selo.hora { border-color: var(--gold); color: var(--gold); }

.item { border-radius: var(--raio); background: rgba(var(--cream-rgb), 0.03); border: 1px solid rgba(var(--cream-rgb), 0.07); }
.item.atrasado { border-color: rgba(var(--gold-rgb), 0.55); }
.item.descartado { opacity: 0.55; }
.ficha { display: grid; grid-template-columns: minmax(0, 1fr) 240px; gap: 16px; }
.info { min-width: 0; align-content: start; }
.nome { font-size: 15px; }
.prioridade { font-size: var(--texto-min); font-weight: 800; letter-spacing: 0.08em; text-transform: uppercase; color: var(--muted); }
.prioridade.p1 { color: var(--gold); }
.seguidores { color: var(--teal); font-size: 12px; font-weight: 700; }
.papeis { color: rgba(var(--cream-rgb), 0.82); font-size: 13px; }
.detalhe { color: var(--muted); font-size: var(--texto-min); overflow-wrap: anywhere; }
.detalhe a { color: var(--gold); }
.rede {
  display: inline-flex; align-items: center; gap: 4px; padding: 4px 12px; border-radius: var(--raio-pilula); border: 1px solid rgba(var(--cream-rgb), 0.12);
  color: var(--cream); font-size: 12px; font-weight: 600; text-decoration: none;
}
.rede small { color: var(--muted); font-weight: 500; }
.rede:hover { border-color: var(--gold); color: var(--gold); }
.lado { align-content: start; min-width: 0; }
.rotulo { color: var(--muted); font-size: var(--texto-min); font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; }
.campo-lista {
  width: 100%; min-width: 0; min-height: 40px; padding: 8px 16px; border-radius: var(--raio-sx); border: 1px solid rgba(var(--cream-rgb), 0.14);
  background: rgba(var(--cream-rgb), 0.04); color: var(--cream); font-family: var(--ui); font-size: 13px; outline: none;
}
.campo-lista:focus { border-color: rgba(var(--gold-rgb), 0.5); }
.campo-lista option { background: var(--ink-2); }
textarea.campo-lista { resize: vertical; line-height: 1.5; }
.ligar { border-radius: var(--raio); border: 1px dashed rgba(var(--gold-rgb), 0.45); font-size: 12.5px; color: rgba(var(--cream-rgb), 0.86); }
.resposta-nome { flex: 0 0 180px; font-size: 13px; font-weight: 700; }
.barra { flex: 1 1 120px; height: 8px; border-radius: var(--raio-pilula); background: rgba(var(--cream-rgb), 0.08); overflow: hidden; }
.barra span { display: block; height: 100%; border-radius: inherit; background: var(--gold); }
.historico summary { cursor: pointer; color: var(--gold); width: fit-content; }
.historico ol { margin: 0; padding-left: 16px; }
.historico time { color: rgba(var(--cream-rgb), 0.86); font-variant-numeric: tabular-nums; }
.link { padding: 0; border: 0; background: none; color: var(--gold); font: inherit; font-size: var(--texto-min); text-decoration: underline; cursor: pointer; }
@media (max-width: 760px) {
  .funil { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .ficha { grid-template-columns: minmax(0, 1fr); }
}
</style>
