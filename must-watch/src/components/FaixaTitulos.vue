<script setup>
/*
 * Faixa horizontal de títulos da Início (mesmo visual do "Agora na Pluto TV" e do
 * "Continuar Assistindo"): cabeçalho com ícone, título e setas; trilho que arrasta com o mouse.
 *   itens: [{ chave, imagem, titulo, info, selo, seloClasse, ... }]  (o item volta inteiro no @abrir)
 *   formato: 'poster' (2:3, 5 por vez) | 'cena' (16:9, 3 por vez) — nas faixas de mídia
 *            quem decide é o useFaixaMidias, conforme o ajuste de Aparência
 *   slot "icone": troca o ícone (ex.: foto do dublador); slot "acao": link no cabeçalho
 *   secaoInicio: id da seção (utils/secoesInicio.js) — mostra o "⋮" com ocultar/organizar
 *   comMenu: mostra um "⋮" em CADA card e emite "menu" com o item (quem usa monta a folha
 *            de ações com o ModalAcoes, como o Continuar assistindo). É opcional de
 *            propósito: quatro faixas usam este componente, e só uma precisa disso.
 * Some sozinha com menos de `minimo` itens (fora o carregando).
 * Carregando e sem título: o cabeçalho também vira esqueleto (o esqueleto da página da pessoa,
 * components/pessoa/EsqueletoPessoa.vue, ainda não sabe qual faixa vem primeiro).
 */
import { nextTick, ref, watch } from 'vue'
import { imagem } from '@/services/tmdb/imagens'
import { useTrilho } from '@/composables/useTrilho'
import CabecalhoSecao from './CabecalhoSecao.vue'
import MarcaDublagem from './MarcaDublagem.vue'
import { useDublagemParaAdmin } from '@/composables/useObrasDubladas'

const props = defineProps({
  id: { type: String, required: true },
  titulo: { type: String, default: '' },
  icone: { type: String, default: '✦' },
  itens: { type: Array, default: () => [] },
  formato: { type: String, default: 'poster' },
  carregando: { type: Boolean, default: false },
  minimo: { type: Number, default: 3 },
  rotulo: { type: String, default: '' },
  secaoInicio: { type: String, default: '' }, // id em utils/secoesInicio.js: mostra o "⋮" (ocultar/organizar)
  comMenu: { type: Boolean, default: false }, // "⋮" em cada card (ver o comentário no topo)
})
const emit = defineEmits(['abrir', 'menu'])

const trilhoRef = ref(null)
const temDublagemAdmin = useDublagemParaAdmin() // admin: "D" nos títulos com dublagem cadastrada
const trilho = useTrilho(trilhoRef)
watch(() => props.itens.length, () => nextTick(trilho.atualizar))
</script>

<template>
  <section
    v-if="(carregando && !itens.length) || itens.length >= minimo"
    class="faixa"
    :class="`faixa-${formato}`"
    :aria-labelledby="titulo ? `${id}-titulo` : undefined"
    :aria-busy="carregando || undefined"
  >
    <div v-if="!titulo" class="cabecalho-secao" aria-hidden="true">
      <span class="cabecalho-secao-titulo">
        <span class="cabecalho-secao-icone esqueleto"></span>
        <span class="esqueleto esqueleto-titulo-secao radius-sx"></span>
      </span>
    </div>
    <CabecalhoSecao
      v-else
      :id="id"
      :titulo="titulo"
      :icone="icone"
      :secao-inicio="secaoInicio"
      :pode-voltar="trilho.podeVoltar.value"
      :pode-avancar="trilho.podeAvancar.value"
      @voltar="trilho.rolar(-1)"
      @avancar="trilho.rolar(1)"
    >
      <template v-if="$slots.icone" #icone><slot name="icone" /></template>
      <template v-if="$slots.acao" #acao><slot name="acao" /></template>
    </CabecalhoSecao>

    <div
      ref="trilhoRef"
      class="faixa-trilho d-grid gap-default"
      :class="{ arrastando: trilho.arrastando.value }"
      role="list"
      :aria-label="rotulo || titulo"
      v-on="trilho.eventos"
    >
      <template v-if="carregando && !itens.length">
        <div v-for="n in 8" :key="n" class="faixa-item d-grid gap-sx" aria-hidden="true">
          <div class="faixa-capa esqueleto radius-default" />
          <div class="esqueleto faixa-linha" />
        </div>
      </template>
      <article v-for="item in itens" :key="item.chave" class="faixa-item cartao-vivo d-grid gap-sx" role="listitem">
        <button class="faixa-capa capa-viva radius-default overflow-hidden" :class="{ 'sem-cena': item.semCena }" type="button" :aria-label="`Abrir ${item.titulo}`" @click="emit('abrir', item)">
          <img v-if="item.imagem" :src="imagem(item.imagem, formato === 'cena' ? 'g' : 'c')" :alt="`Imagem de ${item.titulo}`" loading="lazy" />
          <span v-else class="faixa-sem-capa p-sx">{{ item.titulo }}</span>
          <span v-if="item.selo" class="faixa-selo" :class="item.seloClasse">{{ item.selo }}</span>
          <MarcaDublagem v-if="temDublagemAdmin(item)" class="faixa-marca" />
        </button>
        <!-- fora do botão da capa, senão clicar no "⋮" abriria o título junto -->
        <button
          v-if="comMenu"
          class="faixa-menu"
          type="button"
          :aria-label="`Opções de ${item.titulo}`"
          @click.stop="emit('menu', item)"
        >⋮</button>
        <strong class="faixa-titulo nome-vivo" :title="item.titulo">{{ item.titulo }}</strong>
        <small v-if="item.info" class="faixa-info" :title="item.info">{{ item.info }}</small>
      </article>
    </div>
  </section>
</template>

<style scoped>
.faixa { margin-bottom: 32px; } /* largura do container da página (HomeView) */
.faixa-trilho {
  grid-auto-flow: column;
  overflow-x: auto; scrollbar-width: none; scroll-snap-type: x proximity; padding-bottom: 8px;
}
.faixa-trilho::-webkit-scrollbar { display: none; }
/* pôster: 5, 6 ou 8 por vez conforme a tela (--faixa-posteres); 4 no tablet; no celular 2 e a
   ponta do 3º, para mostrar que rola */
.faixa-poster .faixa-trilho { grid-auto-columns: calc((100% - (var(--faixa-posteres) - 1) * 16px) / var(--faixa-posteres)); }
/* cena 16:9: 3, 4 ou 5 por vez (--faixa-cenas); 2 no tablet; 1 e meio no celular */
.faixa-cena .faixa-trilho { grid-auto-columns: calc((100% - (var(--faixa-cenas) - 1) * 16px) / var(--faixa-cenas)); }
@media (max-width: 860px) {
  .faixa-poster .faixa-trilho { grid-auto-columns: calc((100% - 3 * 16px) / 4); }
  .faixa-cena .faixa-trilho { grid-auto-columns: calc((100% - 16px) / 2); }
}
@media (max-width: 560px) {
  .faixa-poster .faixa-trilho { grid-auto-columns: calc((100% - 2 * 16px) / 2.4); }
  .faixa-cena .faixa-trilho { grid-auto-columns: calc((100% - 16px) / 1.5); }
}
@media (hover: hover) and (pointer: fine) { .faixa-trilho { cursor: grab; } }
.faixa-trilho.arrastando { cursor: grabbing; scroll-snap-type: none; user-select: none; }
.faixa-item { position: relative; min-width: 0; scroll-snap-align: start; align-content: start; }
/* mesmo "⋮" do Continuar assistindo, para os cards da Início falarem a mesma língua */
.faixa-menu {
  position: absolute;
  top: 4px;
  right: 4px;
  z-index: 3;
  width: 32px;
  height: 32px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: #fff;
  font-size: 24px;
  line-height: 1;
  text-shadow: 0 1px 8px rgba(0, 0, 0, 0.55);
  cursor: pointer;
}
.faixa-menu:hover { background: rgba(var(--ink-rgb), 0.45); }
.faixa-capa {
  position: relative; display: block; width: 100%; padding: 0; border: 1px solid rgba(var(--cream-rgb), 0.1);
  background: var(--ink-2); cursor: pointer;
}
.faixa-poster .faixa-capa { aspect-ratio: 2 / 3; }
.faixa-cena .faixa-capa { aspect-ratio: 16 / 9; border: 0; }
.faixa-capa img { display: block; width: 100%; height: 100%; object-fit: cover; }
/* título sem cena numa faixa de cena: o pôster aparece inteiro dentro do quadro, em vez de
   virar uma tira do meio dele (ver composables/useFaixaMidias.js) */
.faixa-capa.sem-cena img { object-fit: contain; background: var(--ink-2); }
.faixa-sem-capa { display: grid; place-items: center; height: 100%; color: var(--muted); font-size: 12px; text-align: center; }
/* selo no padrão dos cards do app (CartaoNovidade / Continuar Assistindo) */
.faixa-selo {
  position: absolute; left: 8px; bottom: 8px; z-index: 1; padding: 4px 8px; border-radius: 999px;
  background: rgba(var(--veu-rgb), 0.82); color: var(--cream); backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px);
  font-family: var(--ui); font-size: 10.5px; font-weight: 800; letter-spacing: 0.08em; line-height: 1.2;
  text-transform: uppercase; white-space: nowrap;
}
/* no pôster, o selo fica em cima: embaixo ele tapava o nome que vem na arte (ex.: "SILO") */
.faixa-poster .faixa-selo { top: 8px; bottom: auto; }
.faixa-marca { position: absolute; right: 8px; bottom: 8px; z-index: 1; }
.faixa-selo.novo { background: var(--gold); color: var(--sobre-destaque); }
.faixa-selo.gratis { background: var(--teal); color: var(--sobre-teal); }
/* prazo acabando ("Saindo do streaming": último dia, até sexta…) */
.faixa-selo.alerta { background: rgba(var(--perigo-rgb), 0.92); color: var(--cream); }
.faixa-titulo { overflow: hidden; color: var(--cream); font-family: var(--ui); font-size: 13px; text-overflow: ellipsis; white-space: nowrap; }
.faixa-info { overflow: hidden; color: var(--muted); font-size: 12px; text-overflow: ellipsis; white-space: nowrap; }
.faixa-linha { height: 10px; width: 70%; border-radius: 999px; }
.faixa-capa.esqueleto { border: 0; }
</style>
