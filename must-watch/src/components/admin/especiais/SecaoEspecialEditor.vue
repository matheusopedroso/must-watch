<script setup>
/*
 * Admin → Especiais → uma seção da página (utils/especiais.js):
 *   Automática  palavras-chave do TMDB (qualquer uma), gêneros (todos), gêneros de fora (nenhum),
 *               anos, ordem e "só dublados";
 *               "Ver prévia" mostra o que a regra acha agora (TMDB, em cache)
 *   À mão       títulos buscados no TMDB, na ordem daqui; a cena de um deles pode ir para o topo
 *   Dubladores  vozes da lista de dubladores (a que o app guarda no aparelho)
 * Trocar o tipo começa a seção de novo (mantém o título).
 */
import { computed, ref, watch } from 'vue'
import IconeApp from '@/components/IconeApp.vue'
import Interruptor from '@/components/Interruptor.vue'
import CampoBusca from './CampoBusca.vue'
import { imagem } from '@/services/tmdb/imagens'
import { CATALOGO_GENEROS } from '@/stores/config'
import { useDubladoresStore } from '@/stores/dubladores'
import { buscarVozes } from '@/utils/cartaoDivulgacao'
import {
  MAX_PALAVRAS, MAX_TITULOS, MAX_VOZES, MIDIAS, ORDENS, TIPOS_SECAO, itemManual, itemVoz, moverSecao, novaSecao, tiposDaRegra,
} from '@/utils/especiais'

const secao = defineModel('secao', { type: Object, required: true })
defineProps({
  primeira: { type: Boolean, default: false },
  ultima: { type: Boolean, default: false },
  fundo: { type: String, default: null }, // a cena do topo da página (para marcar a escolhida)
})
const emit = defineEmits(['mover', 'remover', 'capa'])
const dubladores = useDubladoresStore()

const atualizar = (campos) => { secao.value = { ...secao.value, ...campos } }
const regra = computed(() => secao.value.regra || {})
const mudarRegra = (campos) => atualizar({ regra: { ...regra.value, ...campos } })
function trocarTipo(tipo) {
  if (tipo === secao.value.tipo) return
  secao.value = { ...novaSecao(tipo, secao.value.id), titulo: secao.value.titulo }
}

/* ─── automática ─── */
async function buscarPalavras(texto) {
  const { buscarPalavrasChave } = await import('@/services/tmdb/busca')
  return (await buscarPalavrasChave(texto)).map((p) => ({ id: p.id, nome: p.nome, valor: p }))
}
const temPalavra = (p) => (regra.value.palavras || []).some((x) => x.id === p.id)
function addPalavra(p) {
  if (temPalavra(p) || (regra.value.palavras || []).length >= MAX_PALAVRAS) return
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

const previa = ref(null) // null = não pedida; [] = nada
const vendoPrevia = ref(false)
async function verPrevia() {
  vendoPrevia.value = true
  try {
    const { carregarSecaoDaRegra } = await import('@/services/especiais')
    previa.value = await carregarSecaoDaRegra(regra.value)
  } catch {
    previa.value = []
  }
  vendoPrevia.value = false
}
watch(() => JSON.stringify(regra.value), () => { previa.value = null })

/* ─── à mão ─── */
async function buscarTitulos(texto) {
  const { buscar } = await import('@/services/tmdb/busca')
  return (await buscar(texto)).midias.map((m) => ({
    id: m.chave, nome: m.titulo, sub: [m.tipo === 'serie' ? 'Série' : 'Filme', m.ano].filter(Boolean).join(' · '), imagem: m.poster, valor: m,
  }))
}
const titulos = computed(() => secao.value.titulos || [])
const temTitulo = (m) => titulos.value.some((t) => t.chave === m.chave)
function addTitulo(m) {
  const item = itemManual(m)
  if (!item || temTitulo(m) || titulos.value.length >= MAX_TITULOS) return
  atualizar({ titulos: [...titulos.value, item] })
}
const moverTitulo = (i, passo) => atualizar({ titulos: moverSecao(titulos.value, i, passo) })
const tirarTitulo = (chave) => atualizar({ titulos: titulos.value.filter((t) => t.chave !== chave) })

/* ─── dubladores ─── */
async function buscarDubladores(texto) {
  await dubladores.carregar()
  return buscarVozes(dubladores.itens, texto).map((d) => ({
    id: String(d.id), nome: d.nome, sub: d.obras ? `${d.obras} títulos` : '', imagem: d.foto || null, valor: d,
  }))
}
const vozes = computed(() => secao.value.vozes || [])
const temVoz = (d) => vozes.value.some((v) => v.id === String(d.id))
function addVoz(d) {
  const item = itemVoz(d)
  if (!item || temVoz(d) || vozes.value.length >= MAX_VOZES) return
  atualizar({ vozes: [...vozes.value, item] })
}
const moverVoz = (i, passo) => atualizar({ vozes: moverSecao(vozes.value, i, passo) })
const tirarVoz = (id) => atualizar({ vozes: vozes.value.filter((v) => v.id !== id) })
</script>

<template>
  <section class="secao-editor d-grid gap-default p-default radius-default">
    <header class="d-flex flex-wrap align-center gap-sx">
      <div class="segmentos" role="radiogroup" aria-label="Tipo da seção">
        <button v-for="t in TIPOS_SECAO" :key="t.id" type="button" class="segmento" :class="{ ativa: secao.tipo === t.id }" role="radio" :aria-checked="secao.tipo === t.id" @click="trocarTipo(t.id)">
          {{ t.rotulo }}
        </button>
      </div>
      <span class="d-flex gap-sx m-l-auto">
        <button class="botao-icone" type="button" :disabled="primeira" aria-label="Subir a seção" @click="emit('mover', -1)">↑</button>
        <button class="botao-icone" type="button" :disabled="ultima" aria-label="Descer a seção" @click="emit('mover', 1)">↓</button>
        <button class="botao-icone perigo" type="button" aria-label="Tirar a seção" @click="emit('remover')"><IconeApp nome="excluir" /></button>
      </span>
    </header>

    <label class="d-grid gap-sx">
      <span class="rotulo">Título da seção</span>
      <input class="campo compacto" :value="secao.titulo" maxlength="80" placeholder="Ex.: Clássicos do terror dublados" @input="atualizar({ titulo: $event.target.value })" />
    </label>

    <!-- automática -->
    <template v-if="secao.tipo === 'regra'">
      <div class="d-flex flex-wrap gap-default">
        <label class="d-grid gap-sx">
          <span class="rotulo">O quê</span>
          <select class="campo compacto" :value="regra.midia" @change="mudarRegra({ midia: $event.target.value })">
            <option v-for="m in MIDIAS" :key="m.id" :value="m.id">{{ m.rotulo }}</option>
          </select>
        </label>
        <label class="d-grid gap-sx">
          <span class="rotulo">Ordem</span>
          <select class="campo compacto" :value="regra.ordem" @change="mudarRegra({ ordem: $event.target.value })">
            <option v-for="o in ORDENS" :key="o.id" :value="o.id">{{ o.rotulo }}</option>
          </select>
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
        <CampoBusca v-if="(regra.palavras?.length || 0) < MAX_PALAVRAS" :buscar="buscarPalavras" rotulo="Buscar palavra-chave" placeholder="christmas, halloween, zombie…" :ja-tem="temPalavra" @escolher="addPalavra" />
      </div>

      <div class="d-grid gap-sx">
        <span class="rotulo">Gêneros (todos os marcados)</span>
        <div class="d-flex flex-wrap gap-sx">
          <button v-for="g in CATALOGO_GENEROS" :key="g.id" type="button" class="chip" :class="{ ativo: regra.generos?.includes(g.id) }" :aria-pressed="Boolean(regra.generos?.includes(g.id))" @click="alternarGenero(g.id)">
            {{ g.nome }}
          </button>
        </div>
        <small v-if="semSeries" class="aviso">Esses gêneros não existem nas séries do TMDB: só entram filmes.</small>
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
        <button class="btn-secundario pequeno justify-self-start" type="button" :disabled="vendoPrevia || !(regra.palavras?.length || regra.generos?.length)" @click="verPrevia">
          {{ vendoPrevia ? 'Buscando…' : 'Ver prévia' }}
        </button>
        <p v-if="previa && !previa.length" class="vazio m-0">Nada com essa regra. Tente outra palavra ou menos gêneros.</p>
        <div v-else-if="previa" class="previa-regra d-flex gap-sx">
          <img v-for="m in previa.slice(0, 12)" :key="m.chave" class="radius-sx" :src="imagem(m.poster, 'c')" :alt="m.titulo" :title="`${m.titulo} (${m.ano})`" loading="lazy" />
        </div>
      </div>
    </template>

    <!-- à mão -->
    <template v-else-if="secao.tipo === 'manual'">
      <ol v-if="titulos.length" class="lista-limpa d-grid m-0">
        <li v-for="(t, i) in titulos" :key="t.chave" class="item d-flex align-center gap-sx p-bl-sx">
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
          <button class="botao-icone" type="button" :disabled="i === 0" :aria-label="`Subir ${t.titulo}`" @click="moverTitulo(i, -1)">↑</button>
          <button class="botao-icone" type="button" :disabled="i === titulos.length - 1" :aria-label="`Descer ${t.titulo}`" @click="moverTitulo(i, 1)">↓</button>
          <button class="botao-icone perigo" type="button" :aria-label="`Tirar ${t.titulo}`" @click="tirarTitulo(t.chave)"><IconeApp nome="excluir" /></button>
        </li>
      </ol>
      <CampoBusca v-if="titulos.length < MAX_TITULOS" :buscar="buscarTitulos" rotulo="Buscar título" placeholder="Buscar filme ou série…" imagens="poster" :ja-tem="temTitulo" @escolher="addTitulo" />
      <small class="vazio">{{ titulos.length }} de {{ MAX_TITULOS }}</small>
    </template>

    <!-- dubladores -->
    <template v-else>
      <ol v-if="vozes.length" class="lista-limpa d-grid m-0">
        <li v-for="(v, i) in vozes" :key="v.id" class="item d-flex align-center gap-sx p-bl-sx">
          <img v-if="v.foto" class="foto radius-full" :src="imagem(v.foto, 'c')" alt="" loading="lazy" referrerpolicy="no-referrer" />
          <span v-else class="foto radius-full" aria-hidden="true" />
          <strong class="dados">{{ v.nome }}</strong>
          <button class="botao-icone" type="button" :disabled="i === 0" :aria-label="`Subir ${v.nome}`" @click="moverVoz(i, -1)">↑</button>
          <button class="botao-icone" type="button" :disabled="i === vozes.length - 1" :aria-label="`Descer ${v.nome}`" @click="moverVoz(i, 1)">↓</button>
          <button class="botao-icone perigo" type="button" :aria-label="`Tirar ${v.nome}`" @click="tirarVoz(v.id)"><IconeApp nome="excluir" /></button>
        </li>
      </ol>
      <CampoBusca v-if="vozes.length < MAX_VOZES" :buscar="buscarDubladores" rotulo="Buscar dublador" placeholder="Guilherme Briggs, Wendel Bezerra…" imagens="foto" :ja-tem="temVoz" @escolher="addVoz" />
    </template>
  </section>
</template>

<style scoped>
.secao-editor { border: 1px solid rgba(var(--cream-rgb), 0.1); background: rgba(var(--cream-rgb), 0.02); }
.rotulo { color: var(--muted); font-size: 12px; font-weight: 700; }
.ano { width: 112px; }
.aviso, .vazio { color: var(--muted); font-size: 12px; }
.previa-regra { overflow-x: auto; padding-bottom: 8px; }
.previa-regra img { width: 64px; aspect-ratio: 2 / 3; flex: 0 0 auto; object-fit: cover; }
.item + .item { border-top: 1px solid rgba(var(--cream-rgb), 0.06); }
.poster { width: 40px; aspect-ratio: 2 / 3; flex: 0 0 auto; object-fit: cover; background: rgba(var(--cream-rgb), 0.06); }
.foto { width: 40px; height: 40px; flex: 0 0 auto; object-fit: cover; background: rgba(var(--cream-rgb), 0.06); }
.dados { flex: 1; min-width: 0; font-size: 13px; }
.dados small { color: var(--muted); font-size: 12px; }
.botao-icone.ativa { background: var(--gold); color: var(--sobre-destaque); }
</style>
