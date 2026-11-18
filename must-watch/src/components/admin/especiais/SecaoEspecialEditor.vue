<script setup>
/*
 * Admin → Especiais → uma seção da página (utils/especiais.js). O tipo é escolhido ao adicionar:
 *   Títulos     uma faixa com duas partes, nas abas (trocar de aba não perde nada: as duas ficam
 *               na seção e são salvas juntas):
 *                 À mão       títulos buscados no TMDB, um atrás do outro (a busca fica aberta),
 *                             ou uma franquia inteira (a coleção do TMDB, em ordem de lançamento);
 *                             adicionou um filme de franquia, sugere os outros. Na ordem daqui —
 *                             vêm primeiro na faixa; a cena de um deles pode ir para o topo
 *                 Automática  palavras-chave do TMDB (qualquer uma), gêneros (todos), gêneros de
 *                             fora (nenhum), anos, ordem e "só dublados" — completa a faixa.
 *                             Embaixo, o que ela acha agora (ResultadosRegra.vue): fixar à mão,
 *                             usar a cena no topo ou tirar um título
 *   Dubladores  pelo nome (a lista de dubladores que o app guarda no aparelho) ou pelo título
 *               (VozesDoTitulo.vue: quem dubla quem num filme ou série)
 * Os títulos e as vozes mudam de ordem arrastando pela alça (ou com as setas ↑ ↓ nela:
 * useReordenar.js). A alça do cabeçalho é a da seção: quem arrasta é o EditorEspecial.
 * Recolhida (`recolhida`, quem guarda é o EditorEspecial), fica só o cabeçalho com o título e o
 * resumo ("4 à mão · automática ligada"): a página com muitas seções cabe na tela e é mais fácil
 * de reordenar. O que estava aberto (aba, busca) continua lá ao abrir de novo.
 */
import CaixaAviso from '@/components/CaixaAviso.vue'
import CampoSelect from '@/components/campos/CampoSelect.vue'
import { computed, ref } from 'vue'
import IconeApp from '@/components/IconeApp.vue'
import Interruptor from '@/components/Interruptor.vue'
import CampoBusca from './CampoBusca.vue'
import ResultadosRegra from './ResultadosRegra.vue'
import VozesDoTitulo from './VozesDoTitulo.vue'
import { imagem } from '@/services/tmdb/imagens'
import { CATALOGO_GENEROS } from '@/stores/config'
import { useDubladoresStore } from '@/stores/dubladores'
import { useFotosDasVozes } from '@/composables/useFotosDasVozes'
import { useReordenar } from '@/composables/useReordenar'
import { useUiStore } from '@/stores/ui'
import { buscarVozes } from '@/utils/cartaoDivulgacao'
import { plural } from '@/utils/numeros'
import { moverPara } from '@/utils/reordenar'
import {
  MAX_PALAVRAS, MAX_TITULOS, MAX_VOZES, MIDIAS, ORDENS, TITULO_VOZES, adicionarTitulos, itemVoz, regraTemFiltro, regraVazia, tiposDaRegra,
} from '@/utils/especiais'

const secao = defineModel('secao', { type: Object, required: true })
defineProps({
  recolhida: { type: Boolean, default: false }, // só o cabeçalho, com o resumo
  fundo: { type: String, default: null }, // a cena do topo da página (para marcar a escolhida)
  titulosDaPagina: { type: Array, default: () => [] }, // os escolhidos à mão nas seções (vozes "pelo título")
})
const emit = defineEmits(['arrastar', 'teclado', 'recolher', 'remover', 'capa'])
const dubladores = useDubladoresStore()
const ui = useUiStore()

const atualizar = (campos) => { secao.value = { ...secao.value, ...campos } }
const regra = computed(() => secao.value.regra || {})
const mudarRegra = (campos) => atualizar({ regra: { ...regra.value, ...campos } })

/* as abas da seção de títulos: só mudam o que aparece aqui (abre na parte que já tem algo) */
const ehVozes = computed(() => secao.value.tipo === 'vozes')
const aba = ref(!(secao.value.titulos || []).length && regraTemFiltro(secao.value.regra) ? 'regra' : 'manual')
const regraLigada = computed(() => regraTemFiltro(regra.value))
const abas = computed(() => [
  { id: 'manual', rotulo: 'À mão', info: titulos.value.length ? String(titulos.value.length) : '' },
  { id: 'regra', rotulo: 'Automática', info: regraLigada.value ? 'ligada' : '' },
])
const limparRegra = () => atualizar({ regra: regraVazia() })

/* recolhida: o título e o que ela tem, numa linha */
const nomeRecolhida = computed(() => secao.value.titulo?.trim() || (ehVozes.value ? `Sem título: “${TITULO_VOZES}”` : 'Sem título (em grade)'))
const resumo = computed(() => {
  if (ehVozes.value) return vozes.value.length ? plural(vozes.value.length, 'voz', 'vozes') : 'nenhuma voz ainda'
  const partes = [titulos.value.length ? `${titulos.value.length} à mão` : '', regraLigada.value ? 'automática ligada' : ''].filter(Boolean)
  return partes.join(' · ') || 'vazia'
})

/* ─── automática ─── */
async function buscarPalavras(texto) {
  const { buscarPalavrasChave } = await import('@/services/tmdb/busca')
  return (await buscarPalavrasChave(texto)).map((p) => ({ id: p.id, nome: p.nome, valor: p }))
}
const temPalavra = (p) => (regra.value.palavras || []).some((x) => x.id === p.id)
function addPalavra(p) {
  if (temPalavra(p)) return
  if ((regra.value.palavras || []).length >= MAX_PALAVRAS) { ui.avisar(`Até ${MAX_PALAVRAS} palavras-chave por seção.`, { icone: 'aviso' }); return }
  mudarRegra({ palavras: [...(regra.value.palavras || []), { id: p.id, nome: p.nome }] })
}
const tirarPalavra = (id) => mudarRegra({ palavras: regra.value.palavras.filter((p) => p.id !== id) })
/* um gênero fica num lado só: marcar como "de fora" tira dos pedidos, e vice-versa */
function alternarGenero(id, campo = 'generos') {
  const outro = campo === 'generos' ? 'foraGeneros' : 'generos'
  const atual = regra.value[campo] || []
  mudarRegra({
    [campo]: atual.includes(id) ? atual.filter((g) => g !== id) : [...atual, id].slice(-4),
    [outro]: (regra.value[outro] || []).filter((g) => g !== id),
  })
}
const semSeries = computed(() => regra.value.midia !== 'filme' && !tiposDaRegra(regra.value).includes('serie'))
const ano = (v) => (v === '' || v == null ? null : Number(v))

/* os resultados da automática: tirar, devolver e fixar à mão */
const excluir = (chave) => mudarRegra({ excluir: [...new Set([...(regra.value.excluir || []), chave])] })
const devolver = (chave) => mudarRegra({ excluir: (regra.value.excluir || []).filter((c) => c !== chave) })

/* ─── à mão ─── */
async function buscarTitulos(texto) {
  const { buscar } = await import('@/services/tmdb/busca')
  return (await buscar(texto)).midias.map((m) => ({
    id: m.chave, nome: m.titulo, sub: [m.tipo === 'serie' ? 'Série' : 'Filme', m.ano].filter(Boolean).join(' · '), imagem: m.poster, valor: m,
  }))
}
const titulos = computed(() => secao.value.titulos || [])
const temTitulo = (m) => titulos.value.some((t) => t.chave === m.chave)
const modoTitulo = ref('titulo') // 'titulo' | 'franquia'

/* um título (ou vários): no fim da lista. Um filme de franquia sugere os outros */
function addTitulo(m) {
  const antes = titulos.value.length
  const nova = adicionarTitulos(titulos.value, m)
  if (nova.length === antes) {
    if (antes >= MAX_TITULOS) ui.avisar(`A seção já tem ${MAX_TITULOS} títulos.`, { icone: 'aviso' })
    return
  }
  atualizar({ titulos: nova })
  if (!Array.isArray(m) && m?.tipo === 'filme') sugerirFranquia(m)
}

/* ─── franquias (as coleções do TMDB) ─── */
async function buscarFranquias(texto) {
  const { buscarFranquias: doTmdb } = await import('@/services/tmdb/busca')
  return (await doTmdb(texto)).map((f) => ({ id: `franquia-${f.id}`, nome: f.nome, sub: 'Franquia', imagem: f.poster, valor: f }))
}
const filmesDe = async (id) => (await (await import('@/services/tmdb/relacionados')).franquiaDoTmdb(id)).filmes
const franquiasInteiras = ref(new Set()) // as que já entraram inteiras (o ✓ da busca)
const temFranquia = (f) => franquiasInteiras.value.has(f.id)
async function addFranquia(f) {
  try {
    const filmes = await filmesDe(f.id)
    const antes = titulos.value.length
    const nova = adicionarTitulos(titulos.value, filmes)
    atualizar({ titulos: nova })
    franquiasInteiras.value = new Set([...franquiasInteiras.value, f.id])
    const entraram = nova.length - antes
    const fora = filmes.filter((m) => !nova.some((t) => t.chave === m.chave)).length
    ui.avisar(entraram
      ? `${entraram} ${entraram === 1 ? 'filme' : 'filmes'} de ${f.nome}${fora ? ` (${fora} não couberam: o limite é ${MAX_TITULOS})` : ''}`
      : `Os filmes de ${f.nome} já estão na seção.`)
    if (sugestao.value?.id === f.id) sugestao.value = null
  } catch {
    ui.avisar('Não deu para buscar a franquia agora.', { icone: 'aviso' })
  }
}

/* adicionou um filme de franquia: "faz parte de X — adicionar os outros N?" (1 consulta ao TMDB, em cache) */
const sugestao = ref(null) // { id, nome, filmes }
const recusadas = new Set()
async function sugerirFranquia(m) {
  try {
    const { detalhes } = await import('@/services/tmdb/detalhes')
    const colecao = (await detalhes('filme', m.id, { comNotas: false }))?.colecao
    if (!colecao?.id || recusadas.has(colecao.id) || franquiasInteiras.value.has(colecao.id)) return
    const filmes = await filmesDe(colecao.id)
    if (filmes.length > 1) sugestao.value = { id: colecao.id, nome: colecao.nome, filmes }
  } catch { /* sem sugestão */ }
}
const faltamDaSugestao = computed(() => (sugestao.value?.filmes || []).filter((m) => !temTitulo(m)))
function recusarSugestao() {
  if (sugestao.value) recusadas.add(sugestao.value.id)
  sugestao.value = null
}
const listaTitulos = ref(null)
const ordemTitulos = useReordenar(listaTitulos, (de, para) => atualizar({ titulos: moverPara(titulos.value, de, para) }))
const tirarTitulo = (chave) => atualizar({ titulos: titulos.value.filter((t) => t.chave !== chave) })

/* ─── dubladores ─── */
async function buscarDubladores(texto) {
  await dubladores.carregar()
  return buscarVozes(dubladores.itens, texto).map((d) => ({
    id: String(d.id), nome: d.nome, sub: d.obras ? `${d.obras} títulos` : '', imagem: d.foto || null, valor: d,
  }))
}
const vozes = computed(() => secao.value.vozes || [])
const fotoDaVoz = useFotosDasVozes(() => vozes.value)
const modoVoz = ref('nome')
const temVoz = (d) => vozes.value.some((v) => v.id === String(d.id))
/* uma voz ou várias de uma vez ("Adicionar todas" do VozesDoTitulo), sem repetir e até o limite */
function addVoz(d) {
  const novas = (Array.isArray(d) ? d : [d]).map(itemVoz).filter((v) => v && !temVoz(v))
  if (!novas.length) return
  atualizar({ vozes: [...vozes.value, ...novas].slice(0, MAX_VOZES) })
}
const listaVozes = ref(null)
const ordemVozes = useReordenar(listaVozes, (de, para) => atualizar({ vozes: moverPara(vozes.value, de, para) }))
const tirarVoz = (id) => atualizar({ vozes: vozes.value.filter((v) => v.id !== id) })
</script>

<template>
  <section class="secao-editor d-grid gap-default p-default radius-default">
    <header class="d-flex flex-wrap align-center gap-sx">
      <button
        class="botao-icone alca-arrastar"
        type="button"
        aria-label="Mudar a ordem da seção: arraste, ou use as setas para cima e para baixo"
        title="Arraste para mudar a ordem"
        @pointerdown="emit('arrastar', $event)"
        @keydown="emit('teclado', $event)"
      ><IconeApp nome="arrastar" /></button>
      <button
        class="botao-icone recolher"
        :class="{ fechada: recolhida }"
        type="button"
        :aria-expanded="!recolhida"
        :aria-label="recolhida ? 'Abrir a seção' : 'Recolher a seção'"
        :title="recolhida ? 'Abrir' : 'Recolher'"
        @click="emit('recolher')"
      ><IconeApp nome="seta-baixo" /></button>
      <span class="tipo">{{ ehVozes ? 'Dubladores' : 'Títulos' }}</span>
      <button v-if="recolhida" class="resumo d-flex flex-wrap align-center gap-sx p-0" type="button" @click="emit('recolher')">
        <strong>{{ nomeRecolhida }}</strong>
        <small>{{ resumo }}</small>
      </button>
      <div v-else-if="!ehVozes" class="segmentos" role="tablist" aria-label="Partes da seção">
        <button v-for="a in abas" :key="a.id" type="button" class="segmento" :class="{ ativa: aba === a.id }" role="tab" :aria-selected="aba === a.id" @click="aba = a.id">
          {{ a.rotulo }}<small v-if="a.info" class="info-aba">{{ a.info }}</small>
        </button>
      </div>
      <button class="botao-icone perigo m-l-auto" type="button" aria-label="Tirar a seção" @click="emit('remover')"><IconeApp nome="excluir" /></button>
    </header>

    <div v-show="!recolhida" class="d-grid gap-default">

    <label class="d-grid gap-sx">
      <span class="rotulo">Título da seção (opcional)</span>
      <input class="campo compacto" :value="secao.titulo" maxlength="80" :placeholder="ehVozes ? `Sem título: “${TITULO_VOZES}”` : 'Sem título: os títulos em grade, como uma lista'" @input="atualizar({ titulo: $event.target.value })" />
      <small v-if="!ehVozes" class="aviso">
        {{ secao.titulo?.trim()
          ? 'Com título, os títulos aparecem numa faixa (até 20, com setas).'
          : 'Sem título, os títulos aparecem em grade, todos de uma vez — para a página que é uma lista só.' }}
      </small>
    </label>

    <small v-if="!ehVozes" class="aviso">
      As duas partes ficam juntas: os escolhidos à mão primeiro e a automática completando. Use uma só ou as duas.
    </small>

    <!-- automática -->
    <template v-if="!ehVozes && aba === 'regra'">
      <div class="d-flex flex-wrap gap-default">
        <label class="d-grid gap-sx">
          <span class="rotulo">O quê</span>
          <CampoSelect compacto rotulo="Tipo de título" :opcoes="MIDIAS" chave-valor="id" :model-value="regra.midia" @update:model-value="mudarRegra({ midia: $event })" />
        </label>
        <label class="d-grid gap-sx">
          <span class="rotulo">Ordem</span>
          <CampoSelect compacto rotulo="Ordem" :opcoes="ORDENS" chave-valor="id" :model-value="regra.ordem" @update:model-value="mudarRegra({ ordem: $event })" />
        </label>
        <label class="d-grid gap-sx">
          <span class="rotulo">De (ano)</span>
          <input class="campo compacto ano" type="number" min="1900" max="2100" :value="regra.anoDe ?? ''" @change="mudarRegra({ anoDe: ano($event.target.value) })" />
        </label>
        <label class="d-grid gap-sx">
          <span class="rotulo">Até (ano)</span>
          <input class="campo compacto ano" type="number" min="1900" max="2100" :value="regra.anoAte ?? ''" @change="mudarRegra({ anoAte: ano($event.target.value) })" />
        </label>
      </div>

      <div class="d-grid gap-sx">
        <span class="rotulo">Palavras-chave do TMDB (qualquer uma, até {{ MAX_PALAVRAS }})</span>
        <div v-if="regra.palavras?.length" class="d-flex flex-wrap gap-sx">
          <button v-for="p in regra.palavras" :key="p.id" type="button" class="chip ativo" :aria-label="`Tirar ${p.nome}`" @click="tirarPalavra(p.id)">{{ p.nome }} ✕</button>
        </div>
        <CampoBusca :buscar="buscarPalavras" rotulo="Buscar palavra-chave" placeholder="christmas, halloween, zombie…" :ja-tem="temPalavra" alternar @escolher="addPalavra" @tirar="tirarPalavra($event.id)" />
      </div>

      <div class="d-grid gap-sx">
        <span class="rotulo">Gêneros (todos os marcados)</span>
        <div class="d-flex flex-wrap gap-sx">
          <button v-for="g in CATALOGO_GENEROS" :key="g.id" type="button" class="chip" :class="{ ativo: regra.generos?.includes(g.id) }" :aria-pressed="Boolean(regra.generos?.includes(g.id))" @click="alternarGenero(g.id)">
            {{ g.nome }}
          </button>
        </div>
        <CaixaAviso v-if="semSeries">Esses gêneros não existem nas séries do TMDB: só entram filmes.</CaixaAviso>
      </div>

      <div class="d-grid gap-sx">
        <span class="rotulo">Gêneros de fora (nenhum dos marcados)</span>
        <div class="d-flex flex-wrap gap-sx">
          <button v-for="g in CATALOGO_GENEROS" :key="g.id" type="button" class="chip" :class="{ ativo: regra.foraGeneros?.includes(g.id) }" :aria-pressed="Boolean(regra.foraGeneros?.includes(g.id))" @click="alternarGenero(g.id, 'foraGeneros')">
            {{ g.nome }}
          </button>
        </div>
      </div>

      <div class="d-flex align-center gap-sx">
        <Interruptor :model-value="Boolean(regra.soDublados)" rotulo="Só títulos com dublagem cadastrada" @update:model-value="mudarRegra({ soDublados: $event })" />
        <span>Só os que têm dublagem cadastrada no app</span>
      </div>

      <div class="d-grid gap-sx">
        <span class="d-flex flex-wrap align-center gap-sx">
          <span class="rotulo">O que ela acha agora</span>
          <button v-if="regraLigada" class="btn-secundario pequeno m-l-auto" type="button" @click="limparRegra">Desligar a automática</button>
        </span>
        <ResultadosRegra
          :regra="regra"
          :manuais="titulos.map((t) => t.chave)"
          :fundo="fundo"
          @fixar="addTitulo"
          @excluir="excluir"
          @devolver="devolver"
          @capa="emit('capa', $event)"
        />
      </div>
    </template>

    <!-- à mão -->
    <template v-else-if="!ehVozes">
      <div v-if="sugestao && faltamDaSugestao.length" class="sugestao d-flex flex-wrap align-center gap-sx p-sx radius-sx" role="status">
        <span class="d-grid">
          <strong>Faz parte de {{ sugestao.nome }}</strong>
          <small>{{ faltamDaSugestao.length === 1 ? 'Falta 1 filme' : `Faltam ${faltamDaSugestao.length} filmes` }} da franquia nesta seção.</small>
        </span>
        <span class="d-flex gap-sx m-l-auto">
          <button class="btn-principal pequeno" type="button" @click="addFranquia({ id: sugestao.id, nome: sugestao.nome })">
            Adicionar {{ faltamDaSugestao.length === 1 ? 'o outro' : `os ${faltamDaSugestao.length}` }}
          </button>
          <button class="btn-secundario pequeno" type="button" @click="recusarSugestao">Agora não</button>
        </span>
      </div>

      <div class="d-flex flex-wrap align-center gap-sx">
        <div class="segmentos" role="tablist" aria-label="O que buscar">
          <button v-for="m in [{ id: 'titulo', rotulo: 'Filme ou série' }, { id: 'franquia', rotulo: 'Franquia inteira' }]" :key="m.id" type="button" class="segmento" :class="{ ativa: modoTitulo === m.id }" role="tab" :aria-selected="modoTitulo === m.id" @click="modoTitulo = m.id">
            {{ m.rotulo }}
          </button>
        </div>
        <small class="vazio m-l-auto">{{ titulos.length }} de {{ MAX_TITULOS }}</small>
      </div>
      <CampoBusca
        v-if="modoTitulo === 'titulo'"
        :buscar="buscarTitulos"
        rotulo="Buscar título"
        placeholder="Busque e vá adicionando: a busca fica aberta…"
        imagens="poster"
        :maximo="10"
        :ja-tem="temTitulo"
        alternar
        @escolher="addTitulo"
        @tirar="tirarTitulo($event.chave)"
      />
      <CampoBusca
        v-else
        :buscar="buscarFranquias"
        rotulo="Buscar franquia"
        placeholder="A Hora do Pesadelo, Harry Potter, Toy Story…"
        imagens="poster"
        :ja-tem="temFranquia"
        texto-ja-tem="adicionada"
        @escolher="addFranquia"
      />
      <ol v-if="titulos.length" ref="listaTitulos" class="lista-limpa d-grid m-0">
        <li v-for="(t, i) in titulos" :key="t.chave" class="item d-flex align-center gap-sx p-bl-sx">
          <button
            class="botao-icone alca-arrastar"
            type="button"
            :aria-label="`Mudar a ordem de ${t.titulo}: arraste, ou use as setas para cima e para baixo`"
            title="Arraste para mudar a ordem"
            @pointerdown="ordemTitulos.arrastar($event, i)"
            @keydown="ordemTitulos.teclado($event, i)"
          ><IconeApp nome="arrastar" /></button>
          <img v-if="t.poster" class="poster radius-sx" :src="imagem(t.poster, 'c')" alt="" loading="lazy" />
          <span v-else class="poster radius-sx" aria-hidden="true" />
          <span class="dados d-grid">
            <strong>{{ t.titulo }}</strong>
            <small>{{ t.tipo === 'serie' ? 'Série' : 'Filme' }}{{ t.ano ? ` · ${t.ano}` : '' }}</small>
          </span>
          <button
            v-if="t.fundo"
            class="botao-icone"
            :class="{ ativa: fundo === t.fundo }"
            type="button"
            :aria-pressed="fundo === t.fundo"
            :aria-label="`Usar a cena de ${t.titulo} no topo`"
            :title="fundo === t.fundo ? 'É a cena do topo' : 'Usar a cena no topo'"
            @click="emit('capa', fundo === t.fundo ? null : t.fundo)"
          ><IconeApp nome="imagem" /></button>
          <button class="botao-icone perigo" type="button" :aria-label="`Tirar ${t.titulo}`" @click="tirarTitulo(t.chave)"><IconeApp nome="excluir" /></button>
        </li>
      </ol>
    </template>

    <!-- dubladores -->
    <template v-else>
      <div class="segmentos justify-self-start" role="tablist" aria-label="Como achar as vozes">
        <button v-for="m in [{ id: 'nome', rotulo: 'Pelo nome' }, { id: 'titulo', rotulo: 'Pelo título' }]" :key="m.id" type="button" class="segmento" :class="{ ativa: modoVoz === m.id }" role="tab" :aria-selected="modoVoz === m.id" @click="modoVoz = m.id">
          {{ m.rotulo }}
        </button>
      </div>
      <CampoBusca v-if="modoVoz === 'nome'" :buscar="buscarDubladores" rotulo="Buscar dublador" placeholder="Busque e vá adicionando: Guilherme Briggs, Wendel Bezerra…" imagens="foto" :ja-tem="temVoz" alternar @escolher="addVoz" @tirar="tirarVoz(String($event.id))" />
      <VozesDoTitulo v-else :titulos-da-pagina="titulosDaPagina" :ja-tem="temVoz" :cheio="vozes.length >= MAX_VOZES" @escolher="addVoz" />
      <small class="vazio">{{ vozes.length }} de {{ MAX_VOZES }}</small>
      <ol v-if="vozes.length" ref="listaVozes" class="lista-limpa d-grid m-0">
        <li v-for="(v, i) in vozes" :key="v.id" class="item d-flex align-center gap-sx p-bl-sx">
          <button
            class="botao-icone alca-arrastar"
            type="button"
            :aria-label="`Mudar a ordem de ${v.nome}: arraste, ou use as setas para cima e para baixo`"
            title="Arraste para mudar a ordem"
            @pointerdown="ordemVozes.arrastar($event, i)"
            @keydown="ordemVozes.teclado($event, i)"
          ><IconeApp nome="arrastar" /></button>
          <img v-if="fotoDaVoz(v)" class="foto radius-full" :src="imagem(fotoDaVoz(v), 'c')" alt="" loading="lazy" referrerpolicy="no-referrer" />
          <span v-else class="foto radius-full" aria-hidden="true" />
          <span class="dados d-grid">
            <strong>{{ v.nome }}</strong>
            <small v-if="v.resumo">{{ v.resumo }}</small>
          </span>
          <button class="botao-icone perigo" type="button" :aria-label="`Tirar ${v.nome}`" @click="tirarVoz(v.id)"><IconeApp nome="excluir" /></button>
        </li>
      </ol>
    </template>
    </div>
  </section>
</template>

<style scoped>
.secao-editor { border: 1px solid rgba(var(--cream-rgb), 0.1); background: rgba(var(--cream-rgb), 0.02); }
.rotulo { color: var(--muted); font-size: 0.75rem; font-weight: 700; }
.tipo { color: var(--gold); font-size: 0.75rem; font-weight: 800; letter-spacing: 0.1em; text-transform: uppercase; }
.info-aba { margin-left: 8px; opacity: 0.7; font-size: 0.75rem; }
.recolher svg { transition: transform 0.2s ease; }
.recolher.fechada svg { transform: rotate(-90deg); }
.resumo { flex: 1; min-width: 0; border: 0; background: none; color: var(--cream); font: inherit; font-size: 0.875rem; text-align: left; cursor: pointer; }
.resumo small { color: var(--muted); font-size: 0.75rem; }
@media (prefers-reduced-motion: reduce) { .recolher svg { transition: none; } }
.ano { width: 112px; }
.aviso, .vazio { color: var(--muted); font-size: 0.75rem; }
.item + .item { border-top: 1px solid rgba(var(--cream-rgb), 0.06); }
.poster { width: 40px; aspect-ratio: 2 / 3; flex: 0 0 auto; object-fit: cover; background: rgba(var(--cream-rgb), 0.06); }
.foto { width: 40px; height: 40px; flex: 0 0 auto; object-fit: cover; background: rgba(var(--cream-rgb), 0.06); }
.dados { flex: 1; min-width: 0; font-size: 0.8125rem; }
.dados small { color: var(--muted); font-size: 0.75rem; }
.sugestao { border: 1px solid rgba(var(--gold-rgb), 0.4); background: rgba(var(--gold-rgb), 0.08); font-size: 0.8125rem; }
.sugestao small { color: var(--muted); font-size: 0.75rem; }
</style>
