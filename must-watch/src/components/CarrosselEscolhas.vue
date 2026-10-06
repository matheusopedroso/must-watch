<script setup>
/*
 * Escolhas da Home em carrossel de destaque (estilo Disney+): um cartão grande no
 * centro, com as pontas dos vizinhos aparecendo; arrastar (ou as bolinhas) troca.
 * Só o pôster em alta resolução (a arte já traz o título) e o selo "Novidade" para lançamentos;
 * o nome, ano e gênero ficam no rótulo de acessibilidade.
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { imagem } from '@/services/tmdb'
import { CATALOGO_GENEROS } from '@/stores/config'
import { useUiStore } from '@/stores/ui'
import BotaoLista from '@/components/BotaoLista.vue'
import BotaoQueroVer from '@/components/BotaoQueroVer.vue'

const props = defineProps({
  midias: { type: Array, default: () => [] },
  carregando: { type: Boolean, default: false },
  destaque: { type: String, default: null }, // chave escolhida pelo "Decide por mim"
})

const ui = useUiStore()
const trilho = ref(null)
const ativo = ref(0)

const NOME_GENERO = new Map(CATALOGO_GENEROS.map((g) => [g.id, g.nome]))
const genero = (m) => m.generos?.[0] || NOME_GENERO.get(m.generoIds?.[0]) || ''
const detalhe = (m) => [m.ano, genero(m)].filter(Boolean).join(' • ')
// "Novidade": lançado no ano atual (a lista não traz a data completa de todos)
const anoAtual = new Date().getFullYear()
const novidade = (m) => Number(m.ano) >= anoAtual

/* qual cartão está no centro: o mais próximo do meio do trilho */
let agendado = false
function medir() {
  agendado = false
  const el = trilho.value
  if (!el) return
  const meio = el.scrollLeft + el.clientWidth / 2
  let melhor = 0
  let menor = Infinity
  ;[...el.children].forEach((item, i) => {
    const d = Math.abs(item.offsetLeft + item.offsetWidth / 2 - meio)
    if (d < menor) { menor = d; melhor = i }
  })
  ativo.value = melhor
}
const aoRolar = () => { if (!agendado) { agendado = true; requestAnimationFrame(medir) } }

function irPara(i, suave = true) {
  const el = trilho.value
  const item = el?.children?.[i]
  if (!item) return
  el.scrollTo({ left: item.offsetLeft - (el.clientWidth - item.offsetWidth) / 2, behavior: suave ? 'smooth' : 'auto' })
}

// começa no cartão do meio, para ter vizinhos dos dois lados (ex.: 4 títulos → o 2º)
const meio = () => Math.max(0, Math.floor((props.midias.length - 1) / 2))
async function centralizarNoMeio() {
  await nextTick()
  requestAnimationFrame(() => {
    irPara(meio(), false)
    ativo.value = meio()
  })
}
// novas escolhas (sortear de novo) também recomeçam pelo meio
watch(() => props.midias.map((m) => m.chave).join(), centralizarNoMeio)

/* setas (só no desktop): anterior / próximo */
const anterior = () => irPara(Math.max(0, ativo.value - 1))
const proximo = () => irPara(Math.min(props.midias.length - 1, ativo.value + 1))
// "Decide por mim": leva o escolhido ao centro
watch(() => props.destaque, (chave) => {
  const i = props.midias.findIndex((m) => m.chave === chave)
  if (i >= 0) irPara(i)
})

onMounted(() => {
  if (props.midias.length) centralizarNoMeio()
  window.addEventListener('resize', medir, { passive: true })
})
onBeforeUnmount(() => window.removeEventListener('resize', medir))
const total = computed(() => (props.carregando ? 3 : props.midias.length))
</script>

<template>
  <div class="carrossel">
    <div ref="trilho" class="trilho" @scroll.passive="aoRolar">
      <template v-if="carregando">
        <div v-for="n in 3" :key="n" class="cartao esqueleto" aria-hidden="true"></div>
      </template>
      <article
        v-for="(m, i) in midias"
        v-else
        :key="m.chave"
        class="cartao"
        :class="{ ativo: i === ativo, destaque: m.chave === destaque }"
        role="button"
        tabindex="0"
        :aria-label="`${m.titulo}${detalhe(m) ? `, ${detalhe(m)}` : ''}`"
        @click="i === ativo ? ui.abrirDetalhes(m) : irPara(i)"
        @keydown.enter.prevent="ui.abrirDetalhes(m)"
      >
        <img v-if="m.poster" class="poster" :src="imagem(m.poster, 'g')" :alt="`Pôster de ${m.titulo}`" :loading="i < 2 ? 'eager' : 'lazy'" />
        <div v-else class="poster vazio">{{ m.titulo }}</div>

        <BotaoQueroVer :midia="m" class="canto-sup" />
        <BotaoLista :midia="m" class="canto-sup-dir" />

        <span v-if="novidade(m)" class="selo">Novidade</span>
      </article>
    </div>

    <template v-if="!carregando && midias.length > 1">
      <button v-show="ativo > 0" class="seta esquerda" type="button" aria-label="Título anterior" @click="anterior">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 18-6-6 6-6" /></svg>
      </button>
      <button v-show="ativo < midias.length - 1" class="seta direita" type="button" aria-label="Próximo título" @click="proximo">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 18 6-6-6-6" /></svg>
      </button>
    </template>

    <div v-if="total > 1" class="bolinhas" role="tablist" aria-label="Escolher título">
      <button
        v-for="i in total"
        :key="i"
        class="bolinha"
        :class="{ ativa: i - 1 === ativo }"
        type="button"
        role="tab"
        :aria-selected="i - 1 === ativo"
        :aria-label="`Título ${i}`"
        @click="irPara(i - 1)"
      ></button>
    </div>
  </div>
</template>

<style scoped>
.carrossel { position: relative; --largura-cartao: min(72vw, 320px); }
/* cartão central grande; as pontas dos vizinhos aparecem nas laterais */
.trilho {
  --largura: var(--largura-cartao);
  display: flex; gap: 14px; overflow-x: auto; scroll-snap-type: x mandatory; scrollbar-width: none;
  padding: 8px calc((100% - var(--largura)) / 2) 12px;
}
.trilho::-webkit-scrollbar { display: none; }
.cartao {
  position: relative; flex: 0 0 var(--largura); aspect-ratio: 2 / 3; /* proporção do pôster: nada é cortado */ overflow: hidden; scroll-snap-align: center;
  border-radius: 22px; border: 1px solid rgba(244, 237, 224, 0.12); background: var(--ink-2); cursor: pointer;
  transform: scale(0.94); opacity: 0.75; transition: transform 0.3s ease, opacity 0.3s ease, box-shadow 0.3s ease;
}
.cartao.ativo { transform: none; opacity: 1; box-shadow: 0 24px 60px rgba(0, 0, 0, 0.55); }
.cartao.destaque { box-shadow: 0 0 0 3px var(--gold), 0 24px 60px rgba(0, 0, 0, 0.55); }
.cartao:focus-visible { outline: 2px solid var(--gold); outline-offset: 3px; }
.poster { width: 100%; height: 100%; object-fit: cover; display: block; }
.poster.vazio { display: grid; place-items: center; padding: 20px; color: var(--muted); text-align: center; }
.canto-sup { position: absolute; top: 12px; left: 12px; z-index: 2; }
.canto-sup-dir { position: absolute; top: 12px; right: 12px; z-index: 2; }
.selo {
  position: absolute; left: 50%; bottom: 16px; z-index: 1; transform: translateX(-50%);
  padding: 3px 10px; border-radius: 8px; background: rgba(244, 237, 224, 0.92); color: #14100b;
  font-family: var(--ui); font-size: 11px; font-weight: 800;
}
.seta {
  position: absolute; top: calc(50% - 14px); z-index: 3; width: 44px; height: 44px; transform: translateY(-50%);
  display: grid; place-items: center; border-radius: 50%; cursor: pointer;
  border: 1px solid rgba(244, 237, 224, 0.2); background: rgba(20, 16, 10, 0.82); color: var(--cream);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45); backdrop-filter: blur(6px); transition: background 0.2s;
}
.seta:hover { background: var(--gold); color: #231803; }
.seta svg { width: 22px; height: 22px; fill: none; stroke: currentColor; stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round; }
/* nos limites do carrossel */
.seta.esquerda { left: 8px; }
.seta.direita { right: 8px; }
/* só no desktop: no toque, arrastar basta */
@media (hover: none), (max-width: 760px) { .seta { display: none !important; } }
.bolinhas { display: flex; justify-content: center; gap: 6px; margin-top: 2px; }
.bolinha { width: 7px; height: 7px; padding: 0; border: 0; border-radius: 999px; background: rgba(244, 237, 224, 0.25); cursor: pointer; transition: width 0.25s, background 0.25s; }
.bolinha.ativa { width: 20px; background: var(--gold); }
.esqueleto.cartao { cursor: default; }
@media (prefers-reduced-motion: reduce) { .cartao { transition: none; } }
</style>
