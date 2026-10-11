<script setup>
import { ref, computed, nextTick } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import CabecalhoTela from '@/components/CabecalhoTela.vue'
import ItemMidia from '@/components/ItemMidia.vue'
import ModalCapaLista from '@/components/ModalCapaLista.vue'
import { useListasStore } from '@/stores/listas'
import { useUiStore } from '@/stores/ui'
import { plural, tempoRelativo, resumoTipos } from '@/utils/midia'
import { idPublico, linkListaPublica } from '@/utils/listasPublicas'

/* o id vem da URL (/listas/:id); "quero-ver" é a lista fixa */
const props = defineProps({ id: { type: String, required: true } })
const listas = useListasStore()
const ui = useUiStore()
const router = useRouter()

const ehQueroVer = computed(() => props.id === 'quero-ver')
const lista = computed(() => (ehQueroVer.value ? null : listas.listaPorId(props.id)))
const existe = computed(() => ehQueroVer.value || Boolean(lista.value))
const nome = computed(() => (ehQueroVer.value ? 'Quero ver' : (lista.value?.nome ?? '')))
const itens = computed(() => (ehQueroVer.value ? listas.queroVer : (lista.value?.itens ?? [])))

const subtitulo = computed(() => {
  if (!itens.value.length) return 'lista vazia'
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
async function compartilharLink() {
  const url = linkPublico()
  if (!url) return
  try {
    if (navigator.share) await navigator.share({ title: nome.value, text: `Minha lista “${nome.value}” no Must Watch`, url })
    else {
      await navigator.clipboard?.writeText(url)
      ui.avisar('Link copiado ✓')
    }
  } catch { /* cancelou */ }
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
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 18-6-6 6-6" /></svg>
      Listas
    </RouterLink>
    <div v-if="lista && !editando" class="acoes">
      <button v-if="publica" class="btn contorno smaller" @click="compartilharLink">Compartilhar</button>
      <button class="btn contorno smaller" :class="{ ativo: publica }" :aria-pressed="publica" @click="alternarPublica">
        {{ publica ? 'Pública ✓' : 'Tornar pública' }}
      </button>
      <button class="btn contorno smaller" @click="comecarRenomear">Renomear</button>
      <button v-if="temPoster" class="btn contorno smaller" @click="capaAberta = true">Capa</button>
      <button class="btn contorno smaller perigo" @click="excluir">Excluir</button>
    </div>
  </div>

  <div v-if="!existe" class="estado">
    <h2>Lista não encontrada</h2>
    <p>Ela pode ter sido excluída.</p>
  </div>

  <template v-else>
    <form v-if="editando" class="renomear" @submit.prevent="salvarNome">
      <input
        ref="campoNome"
        v-model="novoNome"
        maxlength="40"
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

    <TransitionGroup v-if="itens.length" name="lista-item" tag="div" class="lista-itens">
      <ItemMidia v-for="item in itens" :key="item.chave" :item="item" @remover="remover(item)">
        adicionado {{ tempoRelativo(item.adicionado) }}
      </ItemMidia>
    </TransitionGroup>

    <div v-else class="estado">
      <div class="emoji">{{ ehQueroVer ? '❤' : '🎞️' }}</div>
      <h2>{{ ehQueroVer ? 'Sua lista está vazia' : 'Nenhum título ainda' }}</h2>
      <p>
        {{
          ehQueroVer
            ? 'Toque no coração sobre o pôster de um filme ou série para guardá-lo aqui.'
            : 'Toque no ícone de marcador em qualquer filme ou série para salvar aqui.'
        }}
      </p>
      <RouterLink to="/busca" class="btn primary radius-md small ir-busca">Buscar títulos</RouterLink>
    </div>
  </template>

  <ModalCapaLista v-if="lista" :aberto="capaAberta" :lista-id="id" @fechar="capaAberta = false" />
</template>

<style scoped>
.topo {
  display: flex;
  align-items: center;
  justify-content: space-between;
gap: 8px;
  max-width: 620px;
margin: 0 auto;
padding: 16px 16px 0;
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
.acoes {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 8px;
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
.emoji {
font-size: 40px;
  opacity: 0.5;
margin-bottom: 16px;
}
/* ação principal do estado vazio: dourada, centralizada (o .btn é bloco) */
.ir-busca {
  margin: 16px auto 0;
}
</style>
