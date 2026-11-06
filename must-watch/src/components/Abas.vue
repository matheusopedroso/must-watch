<script setup>
/*
 * As abas do app, um componente só.
 *
 * Antes cada tela reescrevia a sua tira: 12 cópias da mesma pílula, 4 nomes diferentes para a
 * classe ativa, e dois jeitos de resolver "não cabe" — ou cortava o texto (as páginas de título
 * dividiam a largura por igual com flex: 1 1 0, e no celular a última aba virava "ELENC…"), ou
 * quebrava linha, ou estourava a tela. Aqui a regra é uma:
 *
 *   cada aba tem a largura do próprio nome (flex: 0 0 auto + nowrap) — o rótulo nunca é
 *   cortado e a pílula da aba ativa envolve exatamente o texto;
 *   se o conjunto couber, fica centralizado; se não couber, rola de lado.
 *
 * O truque da centralização que rola é do SessaoView: overflow no pai, e no trilho
 * `width: max-content; min-width: 100%; justify-content: center`. Sem media query, sem JS.
 *
 * Uso:
 *   <Abas v-model="aba" :abas="ABAS" rotulo="Listas e assistidos" />
 *   <Abas v-model="aba" :abas="ABAS" variante="capsula" rotulo="Detalhes do título" />
 *
 * `abas`: [{ id, rotulo, total?, para? }]
 *   total  → contador ao lado do nome (null/undefined = sem contador; 0 aparece)
 *   para   → vira RouterLink em vez de botão (painel admin). Nesse modo quem diz qual está
 *            ativa é o v-model que o pai calcula da rota; o clique é da navegação.
 *
 * `variante`:
 *   pilula  (padrão) — pílulas soltas, a ativa branca (como os chips claros). Listas, Pessoa, Estúdio, Elenco, Admin.
 *   capsula          — cápsula de vidro com o fundo dourado deslizante (v-indicador), alinhada
 *                      à esquerda com o conteúdo. Páginas de título, temporada, episódio e pessoa.
 *
 * `esquerda`: as pílulas começam à esquerda em vez de centralizar (ex.: as categorias da
 * pessoa, logo abaixo da cápsula, que já fica à esquerda).
 * `direita`: terminam à direita (ex.: Listas, com o título à esquerda na mesma linha).
 *
 * Não coube: setas nas pontas (só do lado em que há abas escondidas, com um esmaecido) e a roda do
 * mouse anda de lado — antes a tira rolava escondida e no computador as últimas abas sumiam
 * (composables/useRolagemLateral.js, o mesmo do TrilhoComSetas).
 *
 * Teclado: ← → andam entre as abas e já trocam (padrão ARIA de ativação automática),
 * Home/End vão para a primeira/última. Só a aba ativa é alcançável por Tab.
 *
 * Testes em tests/abas.test.mjs (as regras de navegação, sem DOM).
 */
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import IconeApp from '@/components/IconeApp.vue'
import { proximaAba } from '@/utils/abas'
import { useRolagemLateral } from '@/composables/useRolagemLateral'

const props = defineProps({
  abas: { type: Array, required: true },
  variante: { type: String, default: 'pilula' },
  rotulo: { type: String, default: 'Abas' },
  esquerda: { type: Boolean, default: false },
  direita: { type: Boolean, default: false },
})

const ativa = defineModel({ type: String, default: '' })

const trilho = ref(null)
const rolagem = ref(null)
const { podeEsq, podeDir, rolar, atualizar } = useRolagemLateral(rolagem, { comRoda: true })
const itens = computed(() => props.abas.filter(Boolean))
const indiceAtivo = computed(() => itens.value.findIndex((a) => a.id === ativa.value))
const ehLink = (aba) => Boolean(aba.para)

function escolher(aba) {
  if (ehLink(aba) || aba.id === ativa.value) return
  ativa.value = aba.id
}

/* ← → Home End: anda e já troca. O foco segue a aba nova (role=tab com tabindex roving) */
function pelaTecla(evento) {
  const destino = proximaAba(evento.key, indiceAtivo.value, itens.value.length)
  if (destino === null) return

  evento.preventDefault()
  const alvo = itens.value[destino]
  if (ehLink(alvo)) return // no modo link, quem navega é o RouterLink
  ativa.value = alvo.id
  nextTick(() => trilho.value?.querySelectorAll('[role="tab"]')?.[destino]?.focus())
}

/* abrir já numa aba do fim (?aba=pausadas) ou trocar por teclado deixa a aba à vista */
async function trazerAtivaParaAVista(suave) {
  await nextTick()
  const alvo = trilho.value?.querySelector('.aba-item.ativa')
  if (!alvo) return
  // no meio (não só "à vista"): na ponta, a seta ficaria por cima dela
  alvo.scrollIntoView({ inline: 'center', block: 'nearest', behavior: suave ? 'smooth' : 'auto' })
}

watch(ativa, () => trazerAtivaParaAVista(true))
watch(() => itens.value.length, () => trazerAtivaParaAVista(false))
onMounted(() => trazerAtivaParaAVista(false))
</script>

<template>
  <div class="abas-raiz" :class="[`v-${props.variante}`, { 'a-esquerda': props.esquerda, 'a-direita': props.direita, 'sobra-esq': podeEsq, 'sobra-dir': podeDir }]">
    <button v-show="podeEsq" class="abas-seta esquerda flex-center radius-full" type="button" tabindex="-1" aria-label="Ver as abas anteriores" @click="rolar(-1)">
      <IconeApp nome="seta-esquerda" />
    </button>
    <div ref="rolagem" class="abas-rolagem" @scroll.passive="atualizar">
    <div
      ref="trilho"
      v-indicador="props.variante === 'capsula'"
      class="abas-trilho d-flex align-center"
      :class="props.variante === 'capsula' ? 'gap-sx p-sx' : 'gap-sx'"
      role="tablist"
      :aria-label="props.rotulo"
      @keydown="pelaTecla"
    >
      <component
        v-for="aba in itens"
        :is="ehLink(aba) ? RouterLink : 'button'"
        :key="aba.id"
        :to="aba.para"
        :type="ehLink(aba) ? undefined : 'button'"
        class="aba-item d-flex align-center gap-sx radius-pilula p-bl-sx p-i-default"
        :class="{ ativa: aba.id === ativa }"
        role="tab"
        :aria-selected="aba.id === ativa"
        :tabindex="aba.id === ativa || indiceAtivo < 0 ? 0 : -1"
        @click="escolher(aba)"
      >
        <span class="aba-nome">{{ aba.rotulo }}</span>
        <span v-if="aba.total !== null && aba.total !== undefined" class="aba-total">{{ aba.total }}</span>
      </component>
    </div>
    </div>
    <button v-show="podeDir" class="abas-seta direita flex-center radius-full" type="button" tabindex="-1" aria-label="Ver as outras abas" @click="rolar(1)">
      <IconeApp nome="seta-direita-curta" />
    </button>
  </div>
</template>

<style scoped>
/* a raiz segura as setas; a .abas-rolagem rola; o trilho tem a largura do conteúdo e se centraliza
   quando sobra espaço */
.abas-raiz {
  /* min-width/max-width: sem eles, um pai em grid ou flex deixa a tira crescer até o
     conteúdo (min-width: auto) e ela empurra a página em vez de rolar */
  position: relative;
  min-width: 0;
  max-width: 100%;
}
.abas-rolagem {
  min-width: 0;
  overflow-x: auto;
  overscroll-behavior-x: contain;
  scrollbar-width: none;
  -webkit-overflow-scrolling: touch;
}
.abas-rolagem::-webkit-scrollbar {
  display: none;
}
/* esmaecido do lado em que há abas escondidas (as setas ficam por cima dele) */
.sobra-esq .abas-rolagem { mask-image: linear-gradient(90deg, transparent 0, #000 56px); }
.sobra-dir .abas-rolagem { mask-image: linear-gradient(90deg, #000 calc(100% - 56px), transparent 100%); }
.sobra-esq.sobra-dir .abas-rolagem { mask-image: linear-gradient(90deg, transparent 0, #000 56px, #000 calc(100% - 56px), transparent 100%); }
.abas-seta {
  position: absolute;
  top: 50%;
  z-index: 2;
  width: 32px;
  height: 32px;
  padding: 0;
  transform: translateY(-50%);
  border: 1px solid rgba(var(--cream-rgb), 0.16);
  background: var(--ink-2);
  color: var(--cream);
  cursor: pointer;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.4);
}
.abas-seta:hover { background: var(--gold); border-color: var(--gold); color: var(--sobre-destaque); }
.abas-seta svg { width: 16px; height: 16px; stroke-width: 2.2; }
.abas-seta.esquerda { left: 4px; }
.abas-seta.direita { right: 4px; }
.abas-trilho {
  width: max-content;
  min-width: 100%;
  justify-content: center;
}
.a-esquerda .abas-trilho { justify-content: flex-start; }
.a-direita .abas-trilho { justify-content: flex-end; }
.aba-item {
  flex: 0 0 auto;
  min-height: 40px;
  border: 0;
  background: none;
  color: var(--muted);
  font-family: var(--ui);
  font-size: 0.75rem;
  font-weight: 800;
  letter-spacing: 0.06em;
  text-decoration: none;
  white-space: nowrap; /* a aba tem a largura do nome: nada de rótulo cortado */
  cursor: pointer;
  transition:
    color 0.18s,
    background 0.18s,
    border-color 0.18s;
}
.aba-item:focus-visible {
  outline: 2px solid var(--gold);
  outline-offset: 2px;
}
.aba-total {
  opacity: 0.72;
  font-weight: 700;
}

/* ── pílulas soltas ───────────────────────────────────────── */
.v-pilula {
  margin-bottom: 24px;
}
.v-pilula .aba-item {
  border: 1px solid rgba(var(--cream-rgb), 0.1);
  background: rgba(var(--cream-rgb), 0.035);
}
.v-pilula .aba-item:hover {
  background: rgba(var(--cream-rgb), 0.07);
  color: var(--cream);
}
/* a ativa no mesmo branco dos chips claros (os streamings da Novidades, os filtros da Busca:
   .chip.claro.ativo), não na cor de destaque do tema */
.v-pilula .aba-item.ativa {
  border-color: var(--cream);
  background: var(--cream);
  color: var(--ink);
}
.v-pilula .aba-item.ativa .aba-total {
  opacity: 0.75;
}

/* ── cápsula de vidro com o fundo deslizante ──────────────── */
.v-capsula {
  /* a cápsula abraça as abas (antes era 700px fixos e sobrava vidro vazio dos dois lados);
     quando não couber, ela para na largura da tela e rola por dentro. Fica à esquerda, alinhada
     com o conteúdo, e com 32px em cima também: antes vinha grudada no topo da página */
  width: fit-content;
  max-width: min(700px, 100%);
  margin-block: 32px;
  border: 1px solid rgba(var(--cream-rgb), 0.09);
  border-radius: var(--raio-pilula);
  background: rgba(var(--ink-rgb), 0.66);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
}
.v-capsula .abas-rolagem { border-radius: inherit; }
.v-capsula .aba-item {
  padding-inline: 24px;
  font-size: var(--texto-min);
  letter-spacing: 0.08em;
  text-transform: uppercase;
}
.v-capsula .aba-item:hover {
  color: var(--cream);
}
.v-capsula .aba-item.ativa {
  color: var(--sobre-destaque);
}
@media (max-width: 500px) {
  .v-capsula .aba-item {
    padding-inline: 16px;
    font-size: var(--texto-min);
    letter-spacing: 0.04em;
  }
}

</style>
