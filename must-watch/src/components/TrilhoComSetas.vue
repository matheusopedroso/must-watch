<script setup>
/*
 * Trilho horizontal padrão do app: itens lado a lado com rolagem, encaixe e setas
 * (esquerda/direita) que só aparecem quando há para onde ir. No toque as setas
 * somem (arrastar basta). Cada filho do slot é um item.
 *
 *   <TrilhoComSetas largura="210px" largura-movel="150px" rotulo="Títulos relacionados">
 *     <CartaoMidia v-for=... />
 *   </TrilhoComSetas>
 *
 * largura / larguraMedia / larguraMovel: largura de cada item (qualquer valor CSS, ex.:
 * '140px', 'calc((100% - 48px) / 4)'); larguraMedia vale até 899px, larguraMovel até 560px.
 */
import IconeApp from '@/components/IconeApp.vue'
import { nextTick, onUpdated, ref } from 'vue'
import { useRolagemLateral } from '@/composables/useRolagemLateral'

defineProps({
  largura: { type: String, default: '160px' },
  larguraMedia: { type: String, default: '' }, // até 899px (tablet)
  larguraMovel: { type: String, default: '' },
  espaco: { type: String, default: '14px' },
  espacoMovel: { type: String, default: '' },
  rotulo: { type: String, default: '' }, // aria-label do trilho
  // quantos por vez iguais aos das faixas de títulos (FaixaTitulos.vue): 5, 6 ou 8 conforme a tela
  // (--faixa-posteres), 4 no tablet e 2 e a ponta do 3º no celular — ignora largura/espaco
  comoFaixa: { type: Boolean, default: false },
})

const trilho = ref(null)
// setas só quando há para onde ir (composables/useRolagemLateral.js, o mesmo das Abas)
const { podeEsq, podeDir, rolar, atualizar } = useRolagemLateral(trilho)

// rola até o item de índice `i`, centralizado (ex.: o filme atual de uma coleção)
function rolarAte(i, { suave = false } = {}) {
  const el = trilho.value
  const item = el?.children?.[i]
  if (!el || !item) return
  const deslocamento = item.getBoundingClientRect().left - el.getBoundingClientRect().left + el.scrollLeft
  el.scrollTo({ left: Math.max(0, deslocamento - (el.clientWidth - item.clientWidth) / 2), behavior: suave ? 'smooth' : 'auto' })
  atualizar()
}
defineExpose({ rolarAte })

onUpdated(() => nextTick(atualizar)) // itens chegaram/mudaram
</script>

<template>
  <div
    class="trilho-setas"
    :class="{ 'como-faixa': comoFaixa }"
    :style="{
      '--trilho-largura': largura,
      '--trilho-largura-media': larguraMedia || largura,
      '--trilho-largura-movel': larguraMovel || larguraMedia || largura,
      '--trilho-espaco': espaco,
      '--trilho-espaco-movel': espacoMovel || espaco,
    }"
  >
    <button v-show="podeEsq" class="seta esquerda" type="button" aria-label="Anteriores" @click="rolar(-1)">
      <IconeApp nome="seta-esquerda" />
    </button>
    <div ref="trilho" class="trilho" :role="rotulo ? 'group' : undefined" :aria-label="rotulo || undefined" @scroll.passive="atualizar">
      <slot />
    </div>
    <button v-show="podeDir" class="seta direita" type="button" aria-label="Próximos" @click="rolar(1)">
      <IconeApp nome="seta-direita-curta" />
    </button>
  </div>
</template>

<style scoped>
.trilho-setas { position: relative; min-width: 0; }
.trilho {
  /* position: o trilho é o bloco de quem está nele com position: absolute (o texto só para leitor
     de tela, .so-leitor). Sem isto eles se posicionavam pela moldura de fora, escapavam da rolagem
     e alargavam a página no celular (a de pessoa chegava a 1600px numa tela de 390). */
  position: relative;
  display: grid; grid-auto-flow: column; grid-auto-columns: var(--trilho-largura); gap: var(--trilho-espaco);
  /* folga em cima: cartões que sobem no hover ou têm borda não são cortados pela rolagem */
  overflow-x: auto; padding: 8px 0 8px; margin-top: -8px; scroll-snap-type: x proximity; scrollbar-width: none;
  /* contexto próprio de camadas: z-index dos itens (ex.: rostos encavalados) não passa por cima das setas */
  isolation: isolate;
}
.trilho::-webkit-scrollbar { display: none; }
.trilho > :deep(*) { min-width: 0; scroll-snap-align: start; }
.seta {
  position: absolute; top: calc(50% - 4px); z-index: 10; width: 38px; height: 38px; transform: translateY(-50%);
  display: grid; place-items: center; border-radius: 50%; cursor: pointer;
  border: 1px solid rgba(var(--cream-rgb), 0.2); background: rgba(var(--ink-rgb), 0.82); color: var(--cream);
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.45); backdrop-filter: blur(6px); transition: background 0.2s;
}
.seta:hover { background: var(--gold); color: var(--sobre-destaque); }
.seta svg { width: 20px; height: 20px; stroke-width: 2.2; }
.seta.esquerda { left: -10px; }
.seta.direita { right: -10px; }
/* mesma regra do cabeçalho das seções (_cabecalho-secao.scss): sem mouse OU em tela de
   celular, as setas não servem — e a janela estreita no PC é como se testa o celular */
@media (max-width: 760px), (hover: none) { .seta { display: none !important; } }
@media (max-width: 899px) {
  .trilho { grid-auto-columns: var(--trilho-largura-media); }
}
@media (max-width: 560px) {
  .trilho { grid-auto-columns: var(--trilho-largura-movel); gap: var(--trilho-espaco-movel); }
}
/* como as faixas de títulos (FaixaTitulos.vue): a mesma quantidade por vez, para as linhas baterem */
.como-faixa .trilho { gap: 16px; grid-auto-columns: calc((100% - (var(--faixa-posteres) - 1) * 16px) / var(--faixa-posteres)); }
@media (max-width: 860px) { .como-faixa .trilho { grid-auto-columns: calc((100% - 3 * 16px) / 4); } }
@media (max-width: 560px) { .como-faixa .trilho { grid-auto-columns: calc((100% - 2 * 16px) / 2.4); } }
</style>
