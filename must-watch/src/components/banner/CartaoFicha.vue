<script setup>
/*
 * O cartão de ficha do canto direito dos banners (só no computador): uma linha por dado, com o
 * rótulo à esquerda e o valor à direita, e "Mais detalhes" embaixo, que leva à ficha completa.
 * Usado pelo título (titulo/FichaHero.vue monta as linhas) e pela pessoa (PessoaView, a ficha de
 * utils/detalhesPessoa.js). `longo`: o valor pode ser grande (prêmios) — duas linhas e o resto na dica.
 * `acao`: a linha inteira vira botão (com a seta) e avisa quem usa por "acao" (o perfil profissional
 * do dublador abre o modal).
 *
 * Valor que não cabe ao lado do rótulo desce para a linha de baixo e ocupa ela toda, com as partes
 * espalhadas ("878 títulos · 809 atores · 1104 personagens"; "Desde 1989 · 37 anos" e a seta na
 * ponta, como o "Mais detalhes"). Quem quebrou é medido no navegador (o texto e a fonte decidem):
 * ao montar, ao trocar as linhas e quando a largura do cartão muda — sem a marca, cabe ou não cabe.
 */
import { nextTick, ref, watch } from 'vue'
import { useResizeObserver } from '@vueuse/core'
import IconeApp from '@/components/IconeApp.vue'

const props = defineProps({
  linhas: { type: Array, default: () => [] }, // [{ rotulo, valor, longo?, acao? }]
  rotulo: { type: String, default: 'Ficha' }, // para o leitor de tela
  // ainda chegam linhas (a dublagem da pessoa): duas linhas de esqueleto no fim, sem o bloco crescer de repente
  carregando: { type: Boolean, default: false },
  esqueletos: { type: Number, default: 2 }, // quantas linhas de esqueleto (a página inteira carregando: 5)
  rotuloMais: { type: String, default: 'Mais detalhes' }, // o botão do rodapé (a franquia: "Ver os filmes")
  comMais: { type: Boolean, default: true }, // sem o botão do rodapé
})
defineEmits(['mais', 'acao'])

/* "3 filmes · 2 séries" → as partes (o "·" vira separador próprio, para espalhar quando quebra) */
const partes = (valor) => String(valor ?? '').split(' · ').filter(Boolean)

const cartao = ref(null)
const quebradas = ref(new Set()) // rótulos das linhas cujo valor desceu
let largura = 0
async function medir() {
  if (!cartao.value) return
  quebradas.value = new Set() // mede como fica sem a marca (antes da tela pintar: sem piscar)
  await nextTick()
  const novas = new Set()
  for (const linha of cartao.value.querySelectorAll('.linha')) {
    const dt = linha.querySelector('dt')
    const dd = linha.querySelector('dd')
    if (linha.dataset.rotulo && dt && dd && dd.offsetTop > dt.offsetTop + dt.offsetHeight / 2) novas.add(linha.dataset.rotulo)
  }
  quebradas.value = novas
}
// só a LARGURA importa (a altura muda com a própria marca)
useResizeObserver(cartao, ([e]) => {
  const w = Math.round(e.contentRect.width)
  if (w && w !== largura) { largura = w; medir() }
})
watch(() => props.linhas, medir, { deep: true, flush: 'post' })
// a fonte do app chegou depois: as larguras mudam
if (typeof document !== 'undefined') document.fonts?.ready.then(medir).catch(() => {})
</script>

<template>
  <aside v-if="linhas.length || carregando" ref="cartao" class="ficha-hero radius-default" :aria-label="rotulo" :aria-busy="carregando">
    <dl class="m-0">
      <div
        v-for="l in linhas"
        :key="l.rotulo"
        :data-rotulo="l.rotulo"
        class="linha d-flex flex-wrap justify-between gap-default"
        :class="{ 'com-acao': l.acao, quebrada: quebradas.has(l.rotulo) }"
      >
        <dt>{{ l.rotulo }}</dt>
        <dd v-if="l.acao">
          <!-- o botão cobre a linha toda (::after), mas o leitor de tela lê o rótulo e o valor -->
          <button type="button" class="linha-acao d-flex align-center gap-sx" :aria-label="`${l.rotulo}: ${l.valor}`" @click="$emit('acao', l.acao)">
            <span>{{ l.valor }}</span> <IconeApp nome="seta-direita-curta" />
          </button>
        </dd>
        <dd v-else-if="l.longo" class="longo" :title="l.valor">{{ l.valor }}</dd>
        <dd v-else class="partes d-flex flex-wrap">
          <template v-for="(p, n) in partes(l.valor)" :key="n">
            <span v-if="n" class="separador" aria-hidden="true">·</span>
            <span>{{ p }}</span>
          </template>
        </dd>
      </div>
      <template v-if="carregando">
        <div v-for="n in esqueletos" :key="`esqueleto-${n}`" class="linha d-flex justify-between align-center gap-default" aria-hidden="true">
          <dt class="esqueleto esqueleto-rotulo radius-sx"></dt>
          <dd class="esqueleto esqueleto-valor radius-sx"></dd>
        </div>
      </template>
    </dl>
    <button v-if="comMais" type="button" class="mais d-flex align-center justify-between" :disabled="!linhas.length" @click="$emit('mais')">
      {{ rotuloMais }} <IconeApp nome="seta-direita-curta" />
    </button>
  </aside>
</template>

<style scoped>
.ficha-hero {
  overflow: hidden;
  border: 1px solid rgba(var(--cream-rgb), 0.1);
  background: rgba(var(--ink-rgb), 0.55);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
}
.linha {
  align-items: baseline;
  row-gap: 8px; /* valor que não cabe ao lado do rótulo desce para a linha de baixo (flex-wrap) */
  padding: 16px;
  border-bottom: 1px solid rgba(var(--cream-rgb), 0.07);
}
dt {
  flex: 0 0 auto;
  color: var(--muted);
  font-size: var(--texto-min);
  font-weight: 800;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}
dd {
  min-width: 0;
  margin: 0 0 0 auto;
  color: var(--cream);
  font-size: 0.8125rem;
  font-weight: 700;
  text-align: right;
  overflow-wrap: anywhere;
}
/* prêmios: o texto do IMDb pode ser longo — duas linhas e o resto no title */
dd.longo {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  font-weight: 600;
}
/* as partes do valor ("3 filmes · 2 séries"): juntas à direita; o separador com o respiro de um espaço */
.partes { justify-content: flex-end; }
.separador { padding: 0 0.3em; color: var(--muted); }
/* o valor desceu: ocupa a linha de baixo inteira, com as partes espalhadas (e a seta na ponta) */
.quebrada dd { flex: 1 0 100%; margin: 0; }
.quebrada .partes { justify-content: space-between; }
.quebrada .separador { padding: 0; }
.quebrada .linha-acao { width: 100%; justify-content: space-between; text-align: left; }
/* linha que abre algo: a linha toda é o alvo (o ::after do botão), com a seta no fim */
.com-acao { position: relative; transition: background 0.2s; }
.com-acao:hover { background: rgba(var(--cream-rgb), 0.04); }
.linha-acao {
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  text-align: right;
  cursor: pointer;
}
.linha-acao::after { content: ''; position: absolute; inset: 0; }
.com-acao:hover .linha-acao { color: var(--gold); }
.linha-acao svg { flex: 0 0 auto; width: 16px; height: 16px; }
.mais {
  width: 100%;
  padding: 16px;
  border: 0;
  background: none;
  color: var(--cream);
  font-family: var(--ui);
  font-size: 0.75rem;
  font-weight: 700;
  cursor: pointer;
}
.mais:hover:not(:disabled) { color: var(--gold); }
.mais:disabled { opacity: 0.4; cursor: default; } /* ficha ainda carregando */
.mais svg { width: 16px; height: 16px; }
</style>
