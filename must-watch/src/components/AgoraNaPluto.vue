<script setup>
/*
 * Início: "Agora na Pluto TV" — filmes passando agora, de graça, nos canais da Pluto TV.
 * Usa a mesma grade do selo da página do título (pluto/grade: 1 leitura a cada 30 min,
 * guardada no aparelho). Os títulos já vêm ligados ao TMDB pelo servidor: tocar abre a página
 * do filme na hora; sem par, busca no TMDB pelo nome e, sem nada, abre o canal na Pluto.
 * "Assistir" abre direto o canal. Filmes já assistidos ficam de fora. Some com poucos filmes.
 * Respeita "Meus streamings": com o filtro ligado e sem a Pluto TV marcada, nem lê a grade.
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { carregarGradePluto } from '@/repositorios/pluto'
import { buscar } from '@/services/tmdb/busca'
import { imagem } from '@/services/tmdb/imagens'
import { filmesNoAr, posterPluto, linkCanalPluto, normalizarTituloPluto, mostrarFaixaPluto } from '@/utils/pluto'
import { useUiStore } from '@/stores/ui'
import { useHistoricoStore } from '@/stores/historico'
import { useConfigStore } from '@/stores/config'
import { useTrilho } from '@/composables/useTrilho'
import CabecalhoSecao from './CabecalhoSecao.vue'
import MarcaDublagem from '@/components/MarcaDublagem.vue'
import { useDublagemParaAdmin } from '@/composables/useObrasDubladas'
import { hora } from '@/utils/datas'

const MINIMO = 3
const temDublagemAdmin = useDublagemParaAdmin() // admin: "D" nos títulos com dublagem cadastrada
const ui = useUiStore()
const historico = useHistoricoStore()
const config = useConfigStore()
const grade = ref(null)
const agora = ref(Date.now())
const abrindo = ref(null)
let relogio = null

const visivel = computed(() => mostrarFaixaPluto(config.filtros))
let carregada = false
async function carregar() {
  if (carregada || !visivel.value) return
  carregada = true
  try { grade.value = await carregarGradePluto() } catch { grade.value = null; carregada = false }
}
// marcou a Pluto TV (ou desligou o filtro) com a Início aberta: carrega na hora
watch(visivel, carregar)
onMounted(() => {
  relogio = setInterval(() => { agora.value = Date.now() }, 60_000)
  carregar()
})
onBeforeUnmount(() => clearInterval(relogio))

// sem as vinhetas: "programa" com o mesmo nome do canal (ex.: "Runtime" no canal Runtime)
// e sem os filmes que a pessoa já assistiu (quando o servidor ligou o título ao TMDB)
const filmes = computed(() => filmesNoAr(grade.value, agora.value, 40)
  .filter((p) => normalizarTituloPluto(p.titulo) !== normalizarTituloPluto(p.canal.nome))
  .filter((p) => !p.chave || !historico.jaAssistiu(p.chave))
  .slice(0, 20))

// setas do cabeçalho + arrastar com o mouse
const trilhoRef = ref(null)
const trilho = useTrilho(trilhoRef)
watch(() => filmes.value.length, () => nextTick(trilho.atualizar))

// sem código (grade antiga ou título não achado): procura pelo nome; sem par, abre a Pluto
async function abrir(p) {
  if (abrindo.value) return
  // ligado ao TMDB no servidor: abre direto
  if (p.chave) {
    const [tipo, id] = p.chave.split(':')
    ui.abrirDetalhes({ chave: p.chave, tipo, id: Number(id), titulo: p.titulo, poster: p.poster?.startsWith('/') ? p.poster : null, ano: p.ano })
    return
  }
  abrindo.value = p.titulo
  try {
    const alvo = normalizarTituloPluto(p.titulo)
    const { midias } = await buscar(p.titulo)
    const achado = midias.find((m) => m.tipo === 'filme'
      && [m.titulo, m.tituloOriginal].some((t) => normalizarTituloPluto(t) === alvo))
    if (achado) ui.abrirDetalhes(achado)
    else window.open(linkCanalPluto(p.canal), '_blank', 'noopener')
  } catch {
    window.open(linkCanalPluto(p.canal), '_blank', 'noopener')
  } finally {
    abrindo.value = null
  }
}
</script>

<template>
  <section v-if="visivel && filmes.length >= MINIMO" class="agora-pluto" aria-labelledby="agora-pluto-titulo">
    <CabecalhoSecao
      id="agora-pluto"
      titulo="Agora na Pluto TV"
      secao-inicio="pluto"
      rotulo-voltar="Voltar filmes da Pluto TV"
      rotulo-avancar="Avançar filmes da Pluto TV"
      :pode-voltar="trilho.podeVoltar.value"
      :pode-avancar="trilho.podeAvancar.value"
      @voltar="trilho.rolar(-1)"
      @avancar="trilho.rolar(1)"
    >
      <!-- ponto vermelho piscando: está no ar agora -->
      <template #icone><span class="cabecalho-secao-icone" aria-hidden="true"><span class="ponto radius-full" /></span></template>
    </CabecalhoSecao>

    <div
      ref="trilhoRef"
      class="agora-trilho d-grid gap-default"
      :class="{ arrastando: trilho.arrastando.value }"
      role="list"
      aria-label="Filmes passando agora na Pluto TV, de graça"
      v-on="trilho.eventos"
    >
      <article v-for="(p, i) in filmes" :key="`${p.canal.id}-${p.inicio}`" class="agora-item cartao-vivo d-grid gap-sx" role="listitem">
        <button class="agora-capa capa-viva radius-default overflow-hidden" type="button" :aria-label="`Abrir ${p.titulo}`" :aria-busy="abrindo === p.titulo" @click="abrir(p)">
          <img class="img-cobrir" v-if="p.poster" :src="trilho.pedeImagem(i) ? posterPluto(p.poster, imagem) : undefined" :alt="`Pôster de ${p.titulo}`" loading="lazy" />
          <span v-else class="agora-sem-capa p-sx">{{ p.titulo }}</span>
          <!-- só dá para saber com o título ligado ao TMDB pelo servidor (p.chave) -->
          <MarcaDublagem v-if="p.chave && temDublagemAdmin({ chave: p.chave })" class="agora-marca" />
          <!-- abrindo: o giro por cima do pôster (o pôster continua à vista) -->
          <span v-if="abrindo === p.titulo" class="giro agora-giro" aria-hidden="true" />
        </button>
        <strong class="agora-titulo nome-vivo" :title="p.titulo">{{ p.titulo }}</strong>
        <small class="agora-info">{{ p.canal.nome }} · até {{ hora(p.fim) }}</small>
        <a class="btn contorno smaller radius-md full-width agora-assistir m-t-sx" :href="linkCanalPluto(p.canal)" target="_blank" rel="noopener" :aria-label="`Assistir ${p.titulo} na Pluto TV`">
          <span class="ponto radius-full" aria-hidden="true" />Assistir
        </a>
      </article>
    </div>
  </section>
</template>

<style scoped>
.agora-pluto { margin-bottom: 32px; } /* largura do container da página (HomeView) */
.agora-trilho {
  /* 5, 6 ou 8 por vez (--faixa-posteres); 4 no tablet; no celular 2 e a ponta do 3º */
  grid-auto-flow: column; grid-auto-columns: calc((100% - (var(--faixa-posteres) - 1) * 16px) / var(--faixa-posteres));
  overflow-x: auto; scrollbar-width: none; scroll-snap-type: x proximity; padding-bottom: 8px;
}
.agora-trilho::-webkit-scrollbar { display: none; }
@media (max-width: 860px) { .agora-trilho { grid-auto-columns: calc((100% - 3 * 16px) / 4); } }
@media (max-width: 560px) { .agora-trilho { grid-auto-columns: calc((100% - 2 * 16px) / 2.4); } }
@media (hover: hover) and (pointer: fine) { .agora-trilho { cursor: grab; } }
.agora-trilho.arrastando { cursor: grabbing; scroll-snap-type: none; user-select: none; }
.agora-item { min-width: 0; scroll-snap-align: start; align-content: start; }
.agora-capa {
  position: relative; display: block; width: 100%; aspect-ratio: 2 / 3; padding: 0; border: 1px solid rgba(var(--cream-rgb), 0.1);
  background: var(--ink-2); cursor: pointer;
}
/* abrindo (buscando o filme no TMDB): véu escuro e giro no meio do pôster
   (o giro padrão dos botões ocupados ficaria pequeno, no canto, empurrando a imagem) */
.agora-capa[aria-busy='true']::after {
  content: ''; position: absolute; inset: 0; z-index: 1; background: rgba(var(--veu-rgb), 0.6);
}
.agora-capa[aria-busy='true']::before {
  position: absolute; top: 50%; left: 50%; z-index: 2; width: 32px; height: 32px; margin: -16px 0 0 -16px;
  border-width: 3px; border-color: var(--gold); border-top-color: transparent; color: var(--gold);
}
.agora-marca { position: absolute; right: 8px; bottom: 8px; z-index: 1; }
.agora-sem-capa { display: grid; place-items: center; height: 100%; color: var(--muted); font-size: 12px; text-align: center; }
.agora-titulo { overflow: hidden; color: var(--cream); font-family: var(--ui); font-size: 13px; text-overflow: ellipsis; white-space: nowrap; }
.agora-info { overflow: hidden; color: var(--muted); font-size: var(--texto-min); text-overflow: ellipsis; white-space: nowrap; }
/* botão "contorno" do design system (button/_special-variants.scss), largura do cartão;
   aqui só o ponto vermelho ao lado do texto (o .btn é grid e empilharia o ponto em cima) */
.agora-assistir { display: flex; align-items: center; justify-content: center; gap: 8px; min-width: 0; }
.ponto { display: inline-block; width: 8px; height: 8px; flex: 0 0 auto; background: var(--ao-vivo); animation: piscar 1.4s ease-in-out infinite; }
@keyframes piscar { 50% { opacity: 0.25; } }
@media (prefers-reduced-motion: reduce) { .ponto { animation: none; } }
.agora-giro { position: absolute; inset: 0; width: 32px; height: 32px; margin: auto; color: var(--cream); filter: drop-shadow(0 2px 6px rgba(0, 0, 0, 0.6)); }
</style>
