<script setup>
import { useCompartilhar } from '@/composables/useCompartilhar'
import IconeApp from '@/components/IconeApp.vue'
import EstadoVazio from '@/components/EstadoVazio.vue'
import { ref, computed, defineAsyncComponent, nextTick, reactive } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import CabecalhoTela from '@/components/CabecalhoTela.vue'
import GradeMidias from '@/components/GradeMidias.vue'
import BotaoMaisAcoes from '@/components/BotaoMaisAcoes.vue'
import ModalAcoes from '@/components/ModalAcoes.vue'
import ModalCapaLista from '@/components/ModalCapaLista.vue'
import ChipDublagem from '@/components/ChipDublagem.vue'
import { useFiltroDublagem } from '@/composables/useFiltroDublagem'
import { useListasStore } from '@/stores/listas'
import { useUiStore } from '@/stores/ui'
import { plural, resumoTipos } from '@/utils/midia'
import { MAX_NOME_LISTA, naOrdemDaLista, temPosicoes } from '@/utils/listas'
import { idPublico, linkListaPublica } from '@/utils/listasPublicas'

// a roleta (sortear um título para ver hoje): o código só baixa quando alguém gira
const ModalRoleta = defineAsyncComponent(() => import('@/components/ModalRoleta.vue'))
const roletaAberta = ref(false)
const roletaMontada = ref(false)
function abrirRoleta() {
  roletaMontada.value = true
  roletaAberta.value = true
}

/* o id vem da URL (/listas/:id); "quero-ver" é a lista fixa */
const props = defineProps({ id: { type: String, required: true } })
const listas = useListasStore()
const ui = useUiStore()
const router = useRouter()

const ehQueroVer = computed(() => props.id === 'quero-ver')
const lista = computed(() => (ehQueroVer.value ? null : listas.listaPorId(props.id)))
const existe = computed(() => ehQueroVer.value || Boolean(lista.value))
const nome = computed(() => (ehQueroVer.value ? 'Quero ver' : (lista.value?.nome ?? '')))
// lista numerada (importada com ordem): na ordem dela, #1 primeiro (utils/listas.js)
const itens = computed(() => (ehQueroVer.value ? listas.queroVer : naOrdemDaLista(lista.value?.itens ?? [])))
const numerada = computed(() => !ehQueroVer.value && temPosicoes(itens.value))
// "Com dublagem" (?dublagem=1): só os títulos da lista com voz cadastrada no app
const dublagem = reactive(useFiltroDublagem())
const visiveis = computed(() => dublagem.filtrar(itens.value))

const subtitulo = computed(() => {
  if (!itens.value.length) return 'lista vazia'
  if (dublagem.ativo && !dublagem.esperando) return `${visiveis.value.length} de ${plural(itens.value.length, 'título', 'títulos')} com dublagem`
  const tipos = resumoTipos(itens.value)
  // só detalha "filmes · séries" quando a lista mistura os dois
  return tipos.includes('·') ? tipos : plural(itens.value.length, 'título', 'títulos')
})

function remover(item) {
  const id = props.id
  const doQueroVer = ehQueroVer.value
  if (doQueroVer) listas.removerDeQueroVer(item.chave)
  else listas.removerDaLista(id, item.chave)
  // "Desfazer" devolve o título à mesma lista
  ui.avisar(`“${item.titulo}” removido`, {
    icone: 'remover',
    desfazer: () => (doQueroVer ? listas.alternarQueroVer(item) : listas.alternarNaLista(id, item)),
  })
}

/* ── renomear (edição no próprio título) ── */
const editando = ref(false)
const novoNome = ref('')
const erroNome = ref('')
const campoNome = ref(null)

async function comecarRenomear() {
  novoNome.value = nome.value
  erroNome.value = ''
  editando.value = true
  await nextTick()
  campoNome.value?.select()
}
function salvarNome() {
  if (novoNome.value.trim() === nome.value) {
    editando.value = false
    return
  }
  const { erro } = listas.renomearLista(props.id, novoNome.value)
  if (erro) {
    erroNome.value = erro
    return
  }
  editando.value = false
  ui.avisar('Lista renomeada ✓')
}

/*
 * Lista pública: uma cópia vai para listasPublicas e ganha link; pode aparecer em Populares.
 * Precisa de conta Google (o nome e a foto aparecem como "por …").
 */
const publica = computed(() => Boolean(lista.value?.publica))
const linkPublico = () => {
  const uid = listas.uidDono()
  return uid ? linkListaPublica(idPublico(uid, props.id)) : ''
}
// a folha nativa do celular ou, sem ela, copiar o link (utils/compartilharLink.js)
const compartilharNativo = useCompartilhar()
function compartilharLink() {
  const url = linkPublico()
  if (url) compartilharNativo({ titulo: nome.value, texto: `Minha lista “${nome.value}” no Must Watch`, url })
}
async function alternarPublica() {
  if (!(await ui.exigirLogin('lista', () => alternarPublica()))) return
  if (!publica.value) {
    if (!(await ui.confirmar({
      grupo: 'Lista',
      titulo: `Tornar “${nome.value}” pública?`,
      mensagem: 'Quem tiver o link vê a lista e o seu nome, e ela pode aparecer em Listas → Populares. Você pode voltar a deixá-la privada quando quiser.',
      confirmar: 'Tornar pública',
    }))) return
    listas.alternarPublica(props.id)
    ui.avisar('Lista pública ✓', { desfazer: () => listas.alternarPublica(props.id) })
    return
  }
  if (!(await ui.confirmar({
    grupo: 'Lista',
    titulo: `Deixar “${nome.value}” privada?`,
    mensagem: 'O link para de funcionar e ela sai das Populares e das Salvas de quem tinha guardado.',
    confirmar: 'Deixar privada',
  }))) return
  listas.alternarPublica(props.id)
  ui.avisar('Lista privada')
}

/*
 * Capa: só aparece quando há pôster para escolher — "Capa" num botão que abre um modal vazio
 * é pior que não ter o botão. "Quero ver" fica de fora: ela não é uma lista editável.
 */
const capaAberta = ref(false)
const temPoster = computed(() => !ehQueroVer.value && itens.value.some((i) => i.poster))

/* ── a folha de ações (botão ⋮ ao lado da Roleta) ── */
const acoesAbertas = ref(false)
const opcoesDaLista = computed(() => [
  publica.value && { id: 'compartilhar', rotulo: 'Compartilhar', descricao: 'O link da lista pública', icone: 'compartilhar' },
  {
    id: 'publica', icone: 'globo', ativa: publica.value,
    rotulo: publica.value ? 'Pública' : 'Tornar pública',
    descricao: publica.value ? 'Toque para deixar privada' : 'Ganha link e pode aparecer em Populares',
  },
  { id: 'renomear', rotulo: 'Renomear', icone: 'editar' },
  temPoster.value && { id: 'capa', rotulo: 'Capa', descricao: 'Um pôster ou o mosaico', icone: 'imagem' },
  { id: 'excluir', rotulo: 'Excluir lista', descricao: 'Os títulos continuam no app', icone: 'excluir', perigo: true },
].filter(Boolean))
const ACOES = {
  compartilhar: () => compartilharLink(),
  publica: () => alternarPublica(),
  renomear: () => comecarRenomear(),
  capa: () => { capaAberta.value = true },
  excluir: () => excluir(),
}
const escolherAcao = (id) => ACOES[id]?.()

async function excluir() {
  if (!(await ui.confirmar({
    grupo: 'Lista',
    titulo: `Excluir “${nome.value}”?`,
    mensagem: 'Os títulos continuam no app, só a lista some.',
    confirmar: 'Excluir',
    perigo: true,
  }))) return
  listas.excluirLista(props.id)
  ui.avisar('Lista excluída')
  router.replace('/listas')
}
</script>

<template>
  <div class="topo">
    <RouterLink to="/listas" class="voltar">
      <IconeApp nome="seta-esquerda" />
      Listas
    </RouterLink>
  </div>

  <EstadoVazio v-if="!existe" titulo="Lista não encontrada" texto="Ela pode ter sido excluída." />

  <template v-else>
    <form v-if="editando" class="renomear" @submit.prevent="salvarNome">
      <input
        ref="campoNome"
        v-model="novoNome"
        :maxlength="MAX_NOME_LISTA"
        aria-label="Nome da lista"
        @input="erroNome = ''"
      />
      <div class="renomear-botoes">
        <button type="button" class="btn contorno smaller" @click="editando = false">Cancelar</button>
        <button type="submit" class="btn primary radius-md smaller">Salvar</button>
      </div>
      <p v-if="erroNome" class="msg-erro">{{ erroNome }}</p>
    </form>
    <CabecalhoTela v-else :titulo="nome" :subtitulo="subtitulo" />

    <div v-if="itens.length || (lista && !editando)" class="filtro-lista d-flex flex-wrap align-center gap-sx">
      <ChipDublagem v-if="itens.length" v-model="dublagem.ativo" />
      <div class="d-flex align-center gap-sx m-l-auto">
        <!-- sorteia entre os visíveis (com o filtro de dublagem ligado, só entre os dublados) -->
        <button v-if="visiveis.length > 1" class="chip roleta d-flex align-center gap-sx" type="button" @click="abrirRoleta">
          <IconeApp nome="roleta" /> Roleta
        </button>
        <!-- as ações da lista (compartilhar, pública, renomear, capa, excluir) na folha de ações -->
        <BotaoMaisAcoes v-if="lista && !editando" rotulo="Ações da lista" @click="acoesAbertas = true" />
      </div>
    </div>
    <p v-if="itens.length && dublagem.ativo && !dublagem.esperando && !visiveis.length" class="sem-dublagem txt-color-muted txt-align-center">
      Nenhum título desta lista tem dublagem cadastrada no app ainda.
    </p>
    <!-- os mesmos cartões da Início (formato e tamanho de Perfil → Aparência). No Quero ver, o
         coração já tira da lista; nas suas listas, o × no canto (com "Desfazer") -->
    <GradeMidias v-if="itens.length" :midias="visiveis" :removivel="!ehQueroVer" com-ocultos :min-colunas="4" :mostrar-posicao="numerada" @remover="remover" />

    <EstadoVazio
      v-else
      :emoji="ehQueroVer ? '❤' : '🎞️'"
      :titulo="ehQueroVer ? 'Sua lista está vazia' : 'Nenhum título ainda'"
      :texto="ehQueroVer ? 'Toque no coração sobre o pôster de um filme ou série para guardá-lo aqui.' : 'Toque no ícone de marcador em qualquer filme ou série para salvar aqui.'">
      <RouterLink to="/busca" class="btn primary radius-md small ir-busca">Buscar títulos</RouterLink>
    </EstadoVazio>
  </template>

  <ModalCapaLista v-if="lista" :aberto="capaAberta" :lista-id="id" @fechar="capaAberta = false" />
  <ModalAcoes v-if="lista" :aberto="acoesAbertas" :titulo="nome" :subtitulo="subtitulo" :opcoes="opcoesDaLista" @escolher="escolherAcao" @fechar="acoesAbertas = false" />
  <ModalRoleta v-if="roletaMontada" :aberto="roletaAberta" :itens="visiveis" :nome="nome" @fechar="roletaAberta = false" />
</template>

<style scoped>
/* o chip na mesma largura da lista */
.filtro-lista { max-width: calc(var(--largura-conteudo) + 2 * var(--margem-lateral)); margin: 0 auto; padding: 0 var(--margem-lateral) 16px; }
.roleta { border-color: rgba(var(--gold-rgb), 0.5); color: var(--gold); }
.roleta svg { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
.sem-dublagem { margin: 0 auto; padding: 16px; max-width: 620px; font-size: 13px; }
.topo {
  display: flex;
  align-items: center;
  justify-content: space-between;
gap: 8px;
  max-width: calc(var(--largura-conteudo) + 2 * var(--margem-lateral));
  margin: 0 auto;
  padding: 16px var(--margem-lateral) 0;
}
.voltar {
  display: inline-flex;
  align-items: center;
gap: 4px;
  color: var(--muted);
font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  text-decoration: none;
padding: 8px 4px;
}
.voltar:hover {
  color: var(--cream);
}
.voltar svg {
  width: 18px;
  height: 18px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.renomear {
  max-width: 620px;
margin: 0 auto;
padding: 24px 16px 16px;
  text-align: center;
}
.renomear input {
  width: 100%;
  background: rgba(244, 237, 224, 0.05);
  border: 1px solid var(--gold);
border-radius: 16px;
padding: 8px 16px;
  color: var(--cream);
  font-family: var(--display);
font-size: 24px;
  font-weight: 600;
  text-align: center;
  outline: none;
}
.renomear-botoes {
  display: flex;
  justify-content: center;
gap: 8px;
margin-top: 16px;
}
/* ação principal do estado vazio: dourada, centralizada (o .btn é bloco) */
.ir-busca {
  margin: 16px auto 0;
}
</style>
