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
 *   <Abas v-model="aba" :abas="ABAS" variante="capsula" grudada rotulo="Detalhes do título" />
 *
 * `abas`: [{ id, rotulo, total?, para? }]
 *   total  → contador ao lado do nome (null/undefined = sem contador; 0 aparece)
 *   para   → vira RouterLink em vez de botão (painel admin). Nesse modo quem diz qual está
 *            ativa é o v-model que o pai calcula da rota; o clique é da navegação.
 *
 * `variante`:
 *   pilula  (padrão) — pílulas soltas, a ativa dourada. Listas, Pessoa, Estúdio, Elenco, Admin.
 *   capsula          — cápsula de vidro com o fundo dourado deslizante (v-indicador), alinhada
 *                      à esquerda com o conteúdo. Páginas de título, temporada, episódio e pessoa.
 *
 * `esquerda`: as pílulas começam à esquerda em vez de centralizar (ex.: as categorias da
 * pessoa, logo abaixo da cápsula, que já fica à esquerda).
 *
 * Teclado: ← → andam entre as abas e já trocam (padrão ARIA de ativação automática),
 * Home/End vão para a primeira/última. Só a aba ativa é alcançável por Tab.
 *
 * Testes em tests/abas.test.mjs (as regras de navegação, sem DOM).
 */
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import { proximaAba } from '@/utils/abas'

const props = defineProps({
  abas: { type: Array, required: true },
  variante: { type: String, default: 'pilula' },
  rotulo: { type: String, default: 'Abas' },
  grudada: { type: Boolean, default: false },
  esquerda: { type: Boolean, default: false },
})

const ativa = defineModel({ type: String, default: '' })

const trilho = ref(null)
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
  alvo.scrollIntoView({ inline: 'nearest', block: 'nearest', behavior: suave ? 'smooth' : 'auto' })
}

watch(ativa, () => trazerAtivaParaAVista(true))
watch(() => itens.value.length, () => trazerAtivaParaAVista(false))
onMounted(() => trazerAtivaParaAVista(false))
</script>

<template>
  <div class="abas-raiz" :class="[`v-${props.variante}`, { grudada: props.grudada, 'a-esquerda': props.esquerda }]">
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
</template>

<style scoped>
/* o pai rola; o trilho tem a largura do conteúdo e se centraliza quando sobra espaço */
.abas-raiz {
  /* min-width/max-width: sem eles, um pai em grid ou flex deixa a tira crescer até o
     conteúdo (min-width: auto) e ela empurra a página em vez de rolar */
  min-width: 0;
  max-width: 100%;
  overflow-x: auto;
  overscroll-behavior-x: contain;
  scrollbar-width: none;
  -webkit-overflow-scrolling: touch;
}
.abas-raiz::-webkit-scrollbar {
  display: none;
}
.abas-trilho {
  width: max-content;
  min-width: 100%;
  justify-content: center;
}
.a-esquerda .abas-trilho { justify-content: flex-start; }
.aba-item {
  flex: 0 0 auto;
  min-height: 40px;
  border: 0;
  background: none;
  color: var(--muted);
  font-family: var(--ui);
  font-size: 12px;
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
  border: 1px solid rgba(244, 237, 224, 0.1);
  background: rgba(244, 237, 224, 0.035);
}
.v-pilula .aba-item:hover {
  background: rgba(244, 237, 224, 0.07);
  color: var(--cream);
}
.v-pilula .aba-item.ativa {
  border-color: var(--gold);
  background: var(--gold);
  color: var(--sobre-destaque);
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
  border: 1px solid rgba(244, 237, 224, 0.09);
  border-radius: 999px;
  background: rgba(20, 16, 10, 0.66);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
}
.v-capsula .aba-item {
  padding-inline: 24px;
  font-size: 11px;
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
    font-size: 10px;
    letter-spacing: 0.04em;
  }
}

/* presas abaixo da barra do título ao rolar */
.grudada {
  position: sticky;
  top: calc(var(--nav-stack-offset) + 72px);
  z-index: 25;
  transition: top 220ms ease;
}
@media (max-width: 500px) {
  .grudada {
    top: calc(var(--nav-stack-offset) + 64px); /* a barra do título é mais baixa no celular */
  }
}
</style>
