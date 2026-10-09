<script setup>
/*
 * Faixa horizontal de títulos da Início (mesmo visual do "Agora na Pluto TV" e do
 * "Continuar Assistindo"): cabeçalho com ícone, título e setas; trilho que arrasta com o mouse.
 *   itens: [{ chave, imagem, titulo, info, selo, seloClasse, ... }]  (o item volta inteiro no @abrir)
 *   formato: 'poster' (2:3, 5 por vez) | 'cena' (16:9, 3 por vez)
 *   slot "icone": troca o ícone (ex.: foto do dublador); slot "acao": link no cabeçalho
 *   secaoInicio: id da seção (utils/secoesInicio.js) — mostra o "⋮" com ocultar/organizar
 * Some sozinha com menos de `minimo` itens (fora o carregando).
 */
import { nextTick, ref, watch } from 'vue'
import { imagem } from '@/services/tmdb'
import { useTrilho } from '@/composables/useTrilho'
import MenuSecaoInicio from './MenuSecaoInicio.vue'

const props = defineProps({
  id: { type: String, required: true },
  titulo: { type: String, required: true },
  icone: { type: String, default: '✦' },
  itens: { type: Array, default: () => [] },
  formato: { type: String, default: 'poster' },
  carregando: { type: Boolean, default: false },
  minimo: { type: Number, default: 3 },
  rotulo: { type: String, default: '' },
  secaoInicio: { type: String, default: '' }, // id em utils/secoesInicio.js: mostra o "⋮" (ocultar/organizar)
})
const emit = defineEmits(['abrir'])

const trilhoRef = ref(null)
const trilho = useTrilho(trilhoRef)
watch(() => props.itens.length, () => nextTick(trilho.atualizar))
</script>

<template>
  <section
    v-if="(carregando && !itens.length) || itens.length >= minimo"
    class="faixa"
    :class="`faixa-${formato}`"
    :aria-labelledby="`${id}-titulo`"
  >
    <div class="cabecalho-secao">
      <span class="cabecalho-secao-titulo">
        <slot name="icone"><span class="cabecalho-secao-icone" aria-hidden="true">{{ icone }}</span></slot>
        <span :id="`${id}-titulo`">{{ titulo }}</span>
      </span>
      <span class="cabecalho-secao-nav">
        <slot name="acao" />
        <button class="cabecalho-secao-seta" type="button" :aria-label="`Voltar: ${titulo}`" :disabled="!trilho.podeVoltar.value" @click="trilho.rolar(-1)">‹</button>
        <button class="cabecalho-secao-seta" type="button" :aria-label="`Avançar: ${titulo}`" :disabled="!trilho.podeAvancar.value" @click="trilho.rolar(1)">›</button>
        <MenuSecaoInicio v-if="secaoInicio" :secao="secaoInicio" />
      </span>
    </div>

    <div
      ref="trilhoRef"
      class="faixa-trilho d-grid gap-default"
      :class="{ arrastando: trilho.arrastando.value }"
      role="list"
      :aria-label="rotulo || titulo"
      v-on="trilho.eventos"
    >
      <template v-if="carregando && !itens.length">
        <div v-for="n in 5" :key="n" class="faixa-item d-grid gap-sx" aria-hidden="true">
          <div class="faixa-capa esqueleto radius-default" />
          <div class="esqueleto faixa-linha" />
        </div>
      </template>
      <article v-for="item in itens" :key="item.chave" class="faixa-item d-grid gap-sx" role="listitem">
        <button class="faixa-capa radius-default overflow-hidden" type="button" :aria-label="`Abrir ${item.titulo}`" @click="emit('abrir', item)">
          <img v-if="item.imagem" :src="imagem(item.imagem, formato === 'cena' ? 'g' : 'c')" :alt="`Imagem de ${item.titulo}`" loading="lazy" />
          <span v-else class="faixa-sem-capa p-sx">{{ item.titulo }}</span>
          <span v-if="item.selo" class="faixa-selo" :class="item.seloClasse">{{ item.selo }}</span>
        </button>
        <strong class="faixa-titulo" :title="item.titulo">{{ item.titulo }}</strong>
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
/* pôster: 5 por vez (4 no tablet; no celular 2 e a ponta do 3º, para mostrar que rola) */
.faixa-poster .faixa-trilho { grid-auto-columns: calc((100% - 4 * 16px) / 5); }
/* cena 16:9: 3 por vez (2 no tablet; 1 e meio no celular), como o Continuar Assistindo */
.faixa-cena .faixa-trilho { grid-auto-columns: calc((100% - 2 * 16px) / 3); }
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
.faixa-item { min-width: 0; scroll-snap-align: start; align-content: start; }
.faixa-capa {
  position: relative; display: block; width: 100%; padding: 0; border: 1px solid rgba(244, 237, 224, 0.1);
  background: var(--ink-2); cursor: pointer;
}
.faixa-poster .faixa-capa { aspect-ratio: 2 / 3; }
.faixa-cena .faixa-capa { aspect-ratio: 16 / 9; border: 0; }
.faixa-capa img { display: block; width: 100%; height: 100%; object-fit: cover; }
.faixa-sem-capa { display: grid; place-items: center; height: 100%; color: var(--muted); font-size: 12px; text-align: center; }
/* selo no padrão dos cards do app (CartaoNovidade / Continuar Assistindo) */
.faixa-selo {
  position: absolute; left: 8px; bottom: 8px; z-index: 1; padding: 4px 8px; border-radius: 999px;
  background: rgba(10, 8, 5, 0.82); color: var(--cream); backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px);
  font-family: var(--ui); font-size: 9.5px; font-weight: 800; letter-spacing: 0.08em; line-height: 1.2;
  text-transform: uppercase; white-space: nowrap;
}
/* no pôster, o selo fica em cima: embaixo ele tapava o nome que vem na arte (ex.: "SILO") */
.faixa-poster .faixa-selo { top: 8px; bottom: auto; }
.faixa-selo.novo { background: var(--gold); color: #231803; }
.faixa-selo.gratis { background: var(--teal); color: #08201d; }
.faixa-titulo { overflow: hidden; color: var(--cream); font-family: var(--ui); font-size: 13px; text-overflow: ellipsis; white-space: nowrap; }
.faixa-info { overflow: hidden; color: var(--muted); font-size: 12px; text-overflow: ellipsis; white-space: nowrap; }
.faixa-linha { height: 10px; width: 70%; border-radius: 999px; }
.faixa-capa.esqueleto { border: 0; }
</style>
