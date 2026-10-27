<script setup>
/*
 * Escolhas da Home em carrossel de destaque (estilo Disney+): um cartão grande no
 * centro, com as pontas dos vizinhos aparecendo; arrastar (dedo ou mouse) ou as bolinhas trocam.
 * Pôster limpo (sem o nome) com título, classificação, ano e tipo embaixo; sem pôster limpo,
 * fica o pôster normal (que já traz o nome) e só o selo "Novidade".
 * Em cada cartão: onde assistir (logos, os de "Meus streamings" na frente; 1 consulta ao TMDB
 * por título, em cache) e "Já vi" (a Início marca como assistido e troca só aquele cartão).
 */
import { useRotuloDublagem } from '@/composables/useRedublagens'
import IconeApp from '@/components/IconeApp.vue'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { imagem, srcsetPoster } from '@/services/tmdb/imagens'
import { semanaAtual } from '@/services/tmdb/relacionados'
import { CATALOGO_GENEROS } from '@/stores/config'
import { useHistoricoStore } from '@/stores/historico'
import { useUiStore } from '@/stores/ui'
import { useOndeDasEscolhas } from '@/composables/useOndeDasEscolhas'
import { useArtesDasEscolhas } from '@/composables/useArtesDasEscolhas'
import { ESPERA_MAX, criarTextos, umaTroca } from '@/utils/escolhas'
import { baixarImagem } from '@/utils/baixarImagem'
import BotaoLista from '@/components/BotaoLista.vue'
import BotaoQueroVer from '@/components/BotaoQueroVer.vue'
import MarcaDublagem from '@/components/MarcaDublagem.vue'
import { useDublagemParaAdmin } from '@/composables/useObrasDubladas'
import { usePassarSozinho } from '@/composables/usePassarSozinho'
import { useArrastarSlides } from '@/composables/useArrastarSlides'
import { alvoDoArrasto } from '@/utils/arrasto'
import { INTERVALO_SUGESTOES } from '@/utils/aparencia'

/* artes da semana no aparelho: { semana, itens: { chave: { poster, classificacao, exibido } } } (até 60)
   exibido = a imagem que o cartão mostrou: depois de aparecer, ela não troca mais na semana */
const CHAVE_ARTES = 'mustwatch:carrossel-artes'
function lerArtesDaSemana() {
  try {
    const salvo = JSON.parse(localStorage.getItem(CHAVE_ARTES) || 'null')
    return salvo?.semana === semanaAtual() ? salvo.itens || {} : {}
  } catch { return {} }
}
function guardarArtesDaSemana(itens) {
  try {
    const recentes = Object.fromEntries(Object.entries(itens).slice(-60))
    localStorage.setItem(CHAVE_ARTES, JSON.stringify({ semana: semanaAtual(), itens: recentes }))
  } catch { /* sem espaço: só não guarda */ }
}

const props = defineProps({
  midias: { type: Array, default: () => [] },
  carregando: { type: Boolean, default: false },
  trocando: { type: String, default: null }, // chave do cartão sendo trocado ("Já vi")
})
const emit = defineEmits(['ja-vi'])

const dublagemDe = useRotuloDublagem()
const ui = useUiStore()
const historico = useHistoricoStore()

// lista nova ou só um cartão trocado ("Já vi", utils/escolhas.js)? A troca não recomeça o carrossel nem volta ao esqueleto
const chavesDe = () => props.midias.map((m) => m.chave).join()
const trilho = ref(null)

// textos do cartão, iguais aos do banner ("Novidade" = lançado no ano atual)
const { detalheDe: detalhe, infoDe, ehNovidade: novidade } = criarTextos(CATALOGO_GENEROS)

/*
 * Looping (como no Disney+): o trilho tem os títulos repetidos em "cópias".
 *  - Ao abrir: o 1º título no centro e os DOIS ÚLTIMOS à esquerda (presos na margem: arrastando não
 *    chega neles, mas tocar num deles ou na seta ‹ leva até ele). Dois para o lado esquerdo encostar
 *    na borda do container, como o direito. Depois do último vem de novo o 1º.
 *  - Ao passar do último ("deu a volta"): libera os dois lados; daí em diante, ao chegar
 *    numa cópia da ponta, o trilho salta sem animação para a cópia do meio (mesma imagem),
 *    então dá para girar para sempre.
 */
const loopou = ref(false)
const n = computed(() => props.midias.length)
const copias = computed(() => (loopou.value ? ['z', 'a', 'b'] : ['a', 'b']))
const itens = computed(() => (n.value > 1
  ? copias.value.flatMap((c) => props.midias.map((m, i) => ({ m, i, chave: `${c}-${m.chave}` })))
  : props.midias.map((m, i) => ({ m, i, chave: m.chave }))))
const inicioMeio = computed(() => (loopou.value ? n.value : 0)) // onde começa a cópia "a"
const cartoes = () => [...(trilho.value?.querySelectorAll('.cartao:not(.espiao)') || [])]
// pedaços à esquerda antes de dar a volta: índices dos títulos (penúltimo e último)
const espioes = computed(() => (loopou.value || n.value < 2 ? [] : n.value > 2 ? [n.value - 2, n.value - 1] : [n.value - 1]))

/* qual cartão está no centro (posição na lista renderizada) */
const posicao = ref(0)
const ativo = computed(() => (n.value ? posicao.value % n.value : 0)) // título real (bolinhas)
let agendado = false
let paradaTimer = null
function medir() {
  agendado = false
  const el = trilho.value
  if (!el) return
  const meio = el.scrollLeft + el.clientWidth / 2
  let melhor = 0
  let menor = Infinity
  cartoes().forEach((item, i) => {
    const d = Math.abs(item.offsetLeft + item.offsetWidth / 2 - meio)
    if (d < menor) { menor = d; melhor = i }
  })
  posicao.value = melhor
}
const aoRolar = () => {
  if (!agendado) { agendado = true; requestAnimationFrame(medir) }
  clearTimeout(paradaTimer)
  paradaTimer = setTimeout(normalizar, 140) // a rolagem parou: ajusta o looping
}

function irPara(i, suave = true) {
  const el = trilho.value
  const item = cartoes()[i]
  if (!el || !item) return
  el.scrollTo({ left: item.offsetLeft - (el.clientWidth - item.offsetWidth) / 2, behavior: suave ? 'smooth' : 'auto' })
}

// mantém o centro na cópia do meio (salto sem animação = mesma imagem na tela)
async function normalizar() {
  if (n.value < 2 || arrasto.emAndamento()) return // arrastando: o salto tiraria o trilho do mouse
  const p = posicao.value
  if (!loopou.value) {
    if (p < n.value) return
    loopou.value = true // passou do último: libera a volta
    await nextTick()
    irPara(p + n.value, false) // a lista ganhou uma cópia antes: mesma imagem, novo índice
    posicao.value = p + n.value
  }
  const q = posicao.value
  if (q < n.value) irPara(q + n.value, false)
  else if (q >= 2 * n.value) irPara(q - n.value, false)
  else return
  medir()
}

// novas escolhas: recomeça sem looping, com o 1º título no centro (troca de um cartão: fica onde está)
watch(chavesDe, async (atual, anterior) => {
  if (umaTroca(atual, anterior)) return
  loopou.value = false
  posicao.value = 0
  await nextTick()
  if (trilho.value) trilho.value.scrollLeft = 0
})

/*
 * Estilo Disney+: pôster sem o nome da obra e, embaixo, o título em texto,
 * classificação, ano e tipo. Pôster limpo e classificação vêm numa consulta por título
 * (em cache); até chegarem, fica o pôster normal (que já traz o nome) e sem texto.
 */
// guardado no aparelho por dia: ao voltar à Início (ou recarregar), a arte do dia aparece
// direto, sem passar pelo pôster normal antes (o que parecia uma "troca" a cada visita)
const { extras, carregarExtras, garantirExtra, definirExtra } = useArtesDasEscolhas({
  inicial: lerArtesDaSemana(), // chave -> { poster, fundo, classificacao, exibido }
  aoGuardar: guardarArtesDaSemana,
})
watch(chavesDe, () => carregarExtras(props.midias), { immediate: true })
const posterLimpo = (m) => extras.value[m.chave]?.poster || null
const posterDe = (m) => extras.value[m.chave]?.exibido || posterLimpo(m) || m.poster
// texto por cima só quando a imagem mostrada é a limpa (a normal já traz o nome na arte)
const temArteLimpa = (m) => Boolean(posterDe(m)) && posterDe(m) !== m.poster

/*
 * Trava a imagem que cada cartão mostrou: a partir daí, nada troca a arte desse título
 * até a semana virar (mesmo que outra resposta do TMDB chegue depois ou a página
 * seja montada de novo). Era a "troca em tempo real" ao voltar para a Início.
 */
function travarExibidos() {
  let mudou = false
  const novos = { ...extras.value }
  for (const m of props.midias) {
    const atual = novos[m.chave] || { poster: null, classificacao: null }
    if (atual.exibido) continue
    novos[m.chave] = { ...atual, exibido: atual.poster || m.poster }
    mudou = true
  }
  if (mudou) {
    extras.value = novos
    guardarArtesDaSemana(novos)
  }
}
const classificacaoDe = (m) => extras.value[m.chave]?.classificacao?.codigo || null

/*
 * Sem flicker: os cartões ficam no skeleton até as artes (limpas ou normais) estarem
 * baixadas e decodificadas — no máximo ESPERA_MAX; então aparecem de uma vez, com fade.
 * Na primeira carga, avisa a abertura do app (splash) que a Início está pronta.
 */
// voltando à Início com as artes já guardadas: mostra direto (sem skeleton + fade, que
// parecia o banner "atualizando" a cada visita); o navegador já tem as imagens em cache
const artesProntas = ref(props.midias.length > 0 && props.midias.every((m) => extras.value[m.chave]?.exibido))
const entrouPronto = artesProntas.value // sem a animação de entrada dos cartões nesse caso
// mesma escolha de tamanho dos cartões (srcset/sizes), para aproveitar o cache do navegador
const urlDoPoster = (caminho) => ({ src: imagem(caminho, 'g'), srcset: srcsetPoster(caminho), sizes: window.innerWidth <= 560 ? '72vw' : '320px' })
watch(
  () => [props.midias.map((m) => m.chave).join(), Object.keys(extras.value).length],
  async () => {
    if (!props.midias.length) return
    const faltam = props.midias.some((m) => !(m.chave in extras.value))
    if (faltam) return // espera as artes do dia chegarem
    const urls = props.midias.slice(0, 3).map((m) => urlDoPoster(posterDe(m))) // as que aparecem primeiro
    await Promise.race([Promise.all(urls.map((u) => baixarImagem(u))), new Promise((ok) => setTimeout(ok, ESPERA_MAX))])
    travarExibidos()
    artesProntas.value = true
    ui.inicioPronto = true
  },
  { immediate: true },
)
// sorteio novo: volta ao skeleton até as novas artes baixarem (troca de um cartão, não)
watch(chavesDe, (atual, anterior) => {
  if (anterior !== undefined && atual !== anterior && !umaTroca(atual, anterior)) artesProntas.value = false
})

/*
 * "Já vi": antes de o cartão novo entrar, a arte dele já vem baixada e travada (como a dos
 * outros), e o onde assistir também — assim ele aparece pronto, sem trocar de imagem na tela.
 */
async function prepararArte(m) {
  if (!m) return
  const [extra] = await Promise.all([garantirExtra(m), garantirOnde(m)])
  const exibido = extra?.exibido || extra?.poster || m.poster
  if (exibido) await baixarImagem(urlDoPoster(exibido), ESPERA_MAX)
  definirExtra(m.chave, { ...extra, exibido })
}

/* onde assistir de cada título do sorteio (consulta em cache: voltar à Início não repete) */
const { carregarOnde, garantirOnde, ondeDe, nomeProvedor } = useOndeDasEscolhas()
watch(chavesDe, () => carregarOnde(props.midias), { immediate: true })
const ondePorChave = computed(() => Object.fromEntries(props.midias.map((m) => [m.chave, ondeDe(m)])))
// rede lenta: não segura o skeleton para sempre
setTimeout(() => { if (props.midias.length && !artesProntas.value) { travarExibidos(); artesProntas.value = true; ui.inicioPronto = true } }, ESPERA_MAX * 3)


/*
 * Arrastar com o mouse (no celular o dedo já rola o trilho nativamente): composables/
 * useArrastarSlides.js. Antes de dar a volta, o mouse não leva o trilho
 * para antes do 1º título; ao soltar, vai para o vizinho (utils/arrasto.js).
 */
const minimoDoArrasto = () => {
  if (loopou.value) return 0
  const primeiro = cartoes()[0]
  return (primeiro?.offsetLeft ?? 0) - ((trilho.value?.clientWidth ?? 0) - (primeiro?.offsetWidth ?? 0)) / 2
}
const arrasto = useArrastarSlides(trilho, {
  posicao: () => posicao.value,
  limitar: (scroll) => Math.max(minimoDoArrasto(), scroll),
  aoComecar: () => pausar('arrasto'),
  aoSoltar({ dx, inicio }) {
    medir()
    let alvo = alvoDoArrasto({ dx, inicio, perto: posicao.value })
    if (!loopou.value) alvo = Math.max(0, alvo)
    irPara(Math.min(alvo, cartoes().length - 1))
    retomar('arrasto')
  },
})
const arrastando = arrasto.arrastando
function aoClicarCartao(e, k, m) {
  if (!arrasto.cliqueLiberado()) return
  if (k === posicao.value) ui.abrirDetalhes(m)
  else irPara(k)
}

/*
 * Tocar num pedaço à esquerda (antes de dar a volta): libera o looping e vai até ele
 * (passos: 1 = último, 2 = penúltimo). A lista ganha uma cópia antes; o salto sem animação
 * mantém a mesma imagem no centro e daí o trilho desliza para a esquerda.
 */
async function voltarPara(passos = 1) {
  if (loopou.value || n.value < 2) return
  const atual = posicao.value
  loopou.value = true
  await nextTick()
  irPara(atual + n.value, false)
  posicao.value = atual + n.value
  requestAnimationFrame(() => irPara(atual + n.value - passos))
}
const voltarParaUltimo = () => voltarPara(1)

const anterior = () => {
  if (loopou.value || posicao.value > 0) irPara(posicao.value - 1)
  else voltarParaUltimo() // no 1º título, antes de dar a volta: vai para o último
}
const proximo = () => irPara(posicao.value + 1)
const irParaTitulo = (i) => irPara(inicioMeio.value + i) // bolinhas

/*
 * Passa sozinho a cada INTERVALO — com o interruptor de Perfil → Aparência e todas as pausas
 * (mouse, foco, dedo, aba, fora da tela, arrasto) em composables/usePassarSozinho.js.
 */
const carrosselEl = ref(null)
const { pausar, retomar, aoTocar } = usePassarSozinho(proximo, {
  intervalo: INTERVALO_SUGESTOES.cartoes,
  total: () => n.value,
  carregando: () => props.carregando,
  alvo: carrosselEl,
})

onMounted(() => {
  window.addEventListener('resize', medir, { passive: true })
})
onBeforeUnmount(() => {
  window.removeEventListener('resize', medir)
  clearTimeout(paradaTimer)
})

// o cabeçalho da seção (na Início) usa as setas daqui
defineExpose({
  prepararArte, // "Já vi": a Início prepara o cartão novo antes de trocar
  anterior,
  proximo,
  podeVoltar: computed(() => n.value > 1), // no 1º título, a seta volta para o último
  podeAvancar: computed(() => n.value > 1),
})
const total = computed(() => (props.carregando ? 3 : props.midias.length))

const temDublagemAdmin = useDublagemParaAdmin() // admin: "D" nos títulos com dublagem cadastrada
</script>

<template>
  <div
    ref="carrosselEl"
    class="carrossel"
    :class="{ 'sem-entrada': entrouPronto }"
    @mouseenter="pausar('mouse')"
    @mouseleave="retomar('mouse')"
    @focusin="pausar('foco')"
    @focusout="retomar('foco')"
    @touchstart.passive="aoTocar"
  >
    <div
      ref="trilho"
      class="trilho"
      :class="{ arrastando }"
      @scroll.passive="aoRolar"
      v-on="arrasto.eventos"
    >
      <template v-if="carregando || !artesProntas">
        <div v-for="e in 2" :key="`e${e}`" class="cartao esqueleto espiao" :style="{ '--espioes': 2 }" aria-hidden="true"></div>
        <div v-for="e in 3" :key="e" class="cartao esqueleto" aria-hidden="true"></div>
      </template>
      <template v-else>
      <!-- pedaços dos últimos títulos à esquerda, só visual (antes de dar a volta) -->
      <div
        v-for="(j, e) in espioes"
        :key="`espiao-${midias[j].chave}`"
        class="cartao espiao"
        :style="{ '--espioes': espioes.length }"
        role="button"
        tabindex="-1"
        :aria-label="`Voltar para ${midias[j].titulo}`"
        @click="voltarPara(espioes.length - e)"
      >
        <img v-if="midias[j].poster" class="poster" :src="imagem(posterDe(midias[j]), 'g')" :srcset="srcsetPoster(posterDe(midias[j]))" sizes="(max-width: 560px) 72vw, 320px" alt="" />
        <!-- mesmas informações dos outros cartões (só visual) -->
        <template v-if="temArteLimpa(midias[j])">
          <div class="veu"></div>
          <div class="rodape">
            <span v-if="novidade(midias[j])" class="selo">Novidade</span>
            <strong class="titulo">{{ midias[j].titulo }}</strong>
            <span class="info">
              <span v-if="classificacaoDe(midias[j])" class="classif" :class="`c-${classificacaoDe(midias[j])}`">{{ classificacaoDe(midias[j]) }}</span>
              {{ infoDe(midias[j]) }}
              <span v-if="dublagemDe(midias[j])" class="dublagem d-inline-flex align-center gap-sx"><IconeApp nome="microfone" />{{ dublagemDe(midias[j]) }}</span>
            </span>
          </div>
        </template>
      </div>
      <article
        v-for="({ m }, k) in itens"
        v-pre-carregar="m"
        :key="itens[k].chave"
        class="cartao"
        :class="{ ativo: k === posicao, trocando: m.chave === trocando }"
        :aria-busy="m.chave === trocando"
        role="button"
        tabindex="0"
        :aria-label="`${m.titulo}${detalhe(m) ? `, ${detalhe(m)}` : ''}`"

        @click="aoClicarCartao($event, k, m)"
        @keydown.enter.prevent="ui.abrirDetalhes(m)"
      >
        <img v-if="m.poster" class="poster" :src="imagem(posterDe(m), 'g')" :srcset="srcsetPoster(posterDe(m))" sizes="(max-width: 560px) 72vw, 320px" :alt="`Pôster de ${m.titulo}`" :loading="k < 2 ? 'eager' : 'lazy'" />
        <div v-else class="poster vazio">{{ m.titulo }}</div>

        <span class="canto-sup d-flex gap-sx">
          <BotaoQueroVer :midia="m" />
          <!-- "Já vi": vai para Assistidos e o cartão dá lugar a outro título (não gasta sorteio) -->
          <button
            class="botao-redondo ja-vi"
            :class="{ on: historico.jaAssistiu(m.chave) }"
            type="button"
            :disabled="Boolean(trocando)"
            :aria-label="`Já vi ${m.titulo}: tirar das sugestões`"
            title="Já vi"
            @click.stop="emit('ja-vi', m)"
          >
            <IconeApp nome="ja-vi" />
          </button>
          <MarcaDublagem v-if="temDublagemAdmin(m)" />
        </span>
        <BotaoLista :midia="m" class="canto-sup-dir" />

        <!-- texto só sobre o pôster limpo (o normal já traz o nome na arte) -->
        <!-- degradê do cartão: escuro embaixo, sumindo para cima (atrás do texto) -->
        <div v-if="temArteLimpa(m)" class="veu" aria-hidden="true"></div>
        <div v-if="temArteLimpa(m)" class="rodape">
          <span v-if="novidade(m)" class="selo">Novidade</span>
          <strong class="titulo">{{ m.titulo }}</strong>
          <span class="info">
            <span v-if="classificacaoDe(m)" class="classif" :class="`c-${classificacaoDe(m)}`">{{ classificacaoDe(m) }}</span>
            {{ infoDe(m) }}
            <!-- "Dublado" (foco na dublagem) ou "2 dublagens" (para todos): o mesmo selo dos cartões -->
            <span v-if="dublagemDe(m)" class="dublagem d-inline-flex align-center gap-sx"><IconeApp nome="microfone" />{{ dublagemDe(m) }}</span>
          </span>
          <span v-if="ondePorChave[m.chave]?.lista.length" class="onde d-flex align-center gap-sx">
            <img
              v-for="p in ondePorChave[m.chave].lista"
              :key="p.id"
              class="onde-logo"
              :src="imagem(p.logo, 'p')"
              :alt="nomeProvedor(p)"
              :title="nomeProvedor(p)"
              loading="lazy"
            />
            <small v-if="ondePorChave[m.chave].rotulo">{{ ondePorChave[m.chave].rotulo }}</small>
          </span>
        </div>
        <!-- pôster normal (já traz o nome): só o selo e os logos, embaixo -->
        <span v-else-if="novidade(m) || dublagemDe(m) || ondePorChave[m.chave]?.lista.length" class="rodape-solto d-grid gap-sx">
          <span v-if="novidade(m)" class="selo">Novidade</span>
          <span v-if="dublagemDe(m)" class="dublagem solta d-inline-flex align-center gap-sx"><IconeApp nome="microfone" />{{ dublagemDe(m) }}</span>
          <span v-if="ondePorChave[m.chave]?.lista.length" class="onde onde-solta d-flex align-center gap-sx p-sx">
            <img v-for="p in ondePorChave[m.chave].lista" :key="p.id" class="onde-logo" :src="imagem(p.logo, 'p')" :alt="nomeProvedor(p)" :title="nomeProvedor(p)" loading="lazy" />
          </span>
        </span>
      </article>
      </template>
    </div>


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
        @click="irParaTitulo(i - 1)"
      ></button>
    </div>
  </div>
</template>

<style scoped>
.carrossel { position: relative; --largura-cartao: min(72vw, 320px); }
/* cartão central grande; as pontas dos vizinhos aparecem nas laterais */
.trilho {
  --largura: var(--largura-cartao);
  display: flex; gap: 16px; overflow-x: auto; scroll-snap-type: x mandatory; scrollbar-width: none;
  padding: 8px calc((100% - var(--largura)) / 2) 16px;
}
.trilho::-webkit-scrollbar { display: none; }
/* arrastando com o mouse: o trilho segue o ponteiro (sem snap) e nada é selecionado */
@media (hover: hover) and (pointer: fine) { .trilho { cursor: grab; } }
.trilho.arrastando { scroll-snap-type: none; cursor: grabbing; user-select: none; }
.trilho.arrastando .cartao { cursor: grabbing; transition: opacity 0.3s ease, box-shadow 0.3s ease; }
.cartao {
  position: relative; flex: 0 0 var(--largura); aspect-ratio: 2 / 3; /* proporção do pôster: nada é cortado */ overflow: hidden; scroll-snap-align: center;
  border-radius: 22px; border: 1px solid rgba(var(--cream-rgb), 0.12); background: var(--ink-2); cursor: pointer;
  transform: scale(0.94); opacity: 0.75; transition: transform 0.3s ease, opacity 0.3s ease, box-shadow 0.3s ease, border-color 0.3s ease;
}
.cartao:not(.esqueleto) { animation: surgir 0.35s ease-out both; }
.sem-entrada .cartao { animation: none; }
@keyframes surgir { from { opacity: 0; } }
.cartao.ativo { transform: none; opacity: 1; box-shadow: 0 24px 60px rgba(0, 0, 0, 0.55); }
.cartao.trocando { opacity: 0.45; pointer-events: none; }
/* passar o mouse (mesma linguagem do _cartao-vivo.scss): o da vez acende a borda e aproxima a
   arte devagar; os vizinhos clareiam um pouco, para mostrar que dá para tocar neles */
.poster { transition: scale 0.6s cubic-bezier(0.2, 0.8, 0.2, 1); }
@media (hover: hover) and (pointer: fine) {
  .trilho:not(.arrastando) .cartao.ativo:hover { border-color: rgba(var(--gold-rgb), 0.6); }
  .trilho:not(.arrastando) .cartao.ativo:hover .poster { scale: 1.03; }
  .trilho:not(.arrastando) .cartao:not(.ativo, .esqueleto):hover { opacity: 0.9; }
}
/* "Já vi" ao lado do coração; marcado (já assistido), dourado como os outros botões ligados */
.ja-vi.on svg { stroke: var(--gold); }
.ja-vi:disabled { opacity: 0.5; cursor: default; }
/* onde assistir: logos pequenos embaixo das informações (os da pessoa primeiro) */
.onde { justify-content: center; }
.onde-logo { width: 24px; height: 24px; border-radius: 8px; object-fit: cover; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.45); }
.onde small { color: rgba(var(--cream-rgb), 0.8); font-family: var(--ui); font-size: 11px; font-weight: 700; }
.rodape-solto { position: absolute; left: 50%; bottom: 16px; z-index: 2; justify-items: center; transform: translateX(-50%); pointer-events: none; }
.onde-solta { border-radius: 999px; background: rgba(var(--veu-rgb), 0.72); backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px); }
.cartao:focus-visible { outline: 2px solid var(--gold); outline-offset: 3px; }
.poster { width: 100%; height: 100%; object-fit: cover; display: block; }
.poster.vazio { display: grid; place-items: center; padding: 24px; color: var(--muted); text-align: center; }
.canto-sup { position: absolute; top: 12px; left: 12px; z-index: 2; }
.canto-sup-dir { position: absolute; top: 12px; right: 12px; z-index: 2; }
.rodape {
  position: absolute; left: 0; right: 0; bottom: 0; z-index: 2; display: grid; justify-items: center; gap: 8px;
  padding: 0 16px 16px; text-align: center; pointer-events: none;
}
.veu {
  position: absolute; left: 0; right: 0; bottom: 0; height: 60%; z-index: 1; pointer-events: none;
  background: linear-gradient(0deg, rgba(var(--veu-rgb), 0.95) 0%, rgba(var(--veu-rgb), 0.7) 30%, rgba(var(--veu-rgb), 0.25) 65%, transparent 100%);
}
.titulo {
  font-family: var(--display); font-size: clamp(1.3rem, 5.6vw, 1.75rem); line-height: 1.08; color: var(--cream);
  display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
  text-shadow: 0 2px 14px rgba(0, 0, 0, 0.6);
}
.info { display: inline-flex; align-items: center; gap: 8px; color: rgba(var(--cream-rgb), 0.9); font-family: var(--ui); font-size: 13px; font-weight: 600; }
/* selo da classificação indicativa nas cores oficiais (L verde … 18 preto) */
.classif {
  min-width: 22px; padding: 4px 4px; border-radius: 4px; color: #fff; font-size: 11px; font-weight: 800; text-align: center;
  background: #555; border: 1px solid rgba(255, 255, 255, 0.25);
}
.classif.c-L { background: #0a9e48; }
.classif.c-10 { background: #0f7dc2; }
.classif.c-12 { background: #e8b900; color: #1a1300; }
.classif.c-14 { background: #e66c19; }
.classif.c-16 { background: #d3171d; }
.classif.c-18 { background: #111; }
.dublagem {
  padding: 4px 8px; border-radius: 999px; border: 1px solid rgba(var(--gold-rgb), 0.55); background: rgba(var(--ink-rgb), 0.55);
  color: var(--gold); font-family: var(--ui); font-size: 11px; font-weight: 800; letter-spacing: 0.06em; text-transform: uppercase;
}
.dublagem.solta { justify-self: start; background: rgba(var(--ink-rgb), 0.82); }
.dublagem svg { width: 14px; height: 14px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.selo {
  padding: 4px 8px; border-radius: 8px; background: rgba(var(--cream-rgb), 0.92); color: var(--ink);
  font-family: var(--ui); font-size: 11px; font-weight: 800;
}
.cartao.espiao:first-child {
  /* ficam na margem esquerda do trilho: aparecem, mas a rolagem não chega neles; tocar leva ao título.
     O mais à esquerda é cortado pela borda do container, como o último da direita */
  margin-left: calc(-1 * var(--espioes, 1) * (var(--largura) + 16px));
}
.bolinhas { display: flex; justify-content: center; gap: 8px; margin-top: 4px; }
.bolinha { width: 7px; height: 7px; padding: 0; border: 0; border-radius: 999px; background: rgba(var(--cream-rgb), 0.25); cursor: pointer; transition: width 0.25s, background 0.25s; }
.bolinha.ativa { width: 20px; background: var(--gold); }
.esqueleto.cartao { cursor: default; }
@media (prefers-reduced-motion: reduce) { .cartao, .poster { transition: none; } .cartao .poster { scale: none !important; } }
</style>
