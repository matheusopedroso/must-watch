<script setup>
/*
 * Escolhas da Home em carrossel de destaque (estilo Disney+): um cartão grande no
 * centro, com as pontas dos vizinhos aparecendo; arrastar (dedo ou mouse) ou as bolinhas trocam.
 * Pôster limpo (sem o nome) com título, classificação, ano e tipo embaixo; sem pôster limpo,
 * fica o pôster normal (que já traz o nome) e só o selo "Novidade".
 * Em cada cartão: onde assistir (logos, os de "Meus streamings" na frente; 1 consulta ao TMDB
 * por título, em cache) e "Já vi" (a Início marca como assistido e troca só aquele cartão).
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { extrasDoCarrossel, imagem, ondeAssistir, semanaAtual, srcsetPoster } from '@/services/tmdb'
import { CATALOGO_GENEROS, useConfigStore } from '@/stores/config'
import { useHistoricoStore } from '@/stores/historico'
import { analisarProvedor, resumoOndeAssistir } from '@/utils/provedores'
import { useUiStore } from '@/stores/ui'
import BotaoLista from '@/components/BotaoLista.vue'
import BotaoQueroVer from '@/components/BotaoQueroVer.vue'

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

const ui = useUiStore()
const config = useConfigStore()
const historico = useHistoricoStore()

// lista nova ou só um cartão trocado ("Já vi")? A troca não recomeça o carrossel nem volta ao esqueleto
const chavesDe = () => props.midias.map((m) => m.chave).join()
function umaTroca(atual, anterior) {
  if (!anterior) return false
  const a = atual.split(',')
  const b = anterior.split(',')
  return a.length === b.length && a.filter((k, i) => k !== b[i]).length === 1
}
const trilho = ref(null)

const NOME_GENERO = new Map(CATALOGO_GENEROS.map((g) => [g.id, g.nome]))
const genero = (m) => m.generos?.[0] || NOME_GENERO.get(m.generoIds?.[0]) || ''
const detalhe = (m) => [m.ano, genero(m)].filter(Boolean).join(' • ')
// "Novidade": lançado no ano atual (a lista não traz a data completa de todos)
const anoAtual = new Date().getFullYear()
const novidade = (m) => Number(m.ano) >= anoAtual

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
  if (n.value < 2 || arrasto?.moveu) return // arrastando: o salto tiraria o trilho do mouse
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
const extras = ref(lerArtesDaSemana()) // chave -> { poster, classificacao }
watch(() => props.midias.map((m) => m.chave).join(), async () => {
  const lista = props.midias.filter((m) => !(m.chave in extras.value))
  if (!lista.length) return
  const resultados = await Promise.all(lista.map((m) => extrasDoCarrossel(m.tipo, m.id)))
  extras.value = { ...extras.value, ...Object.fromEntries(lista.map((m, i) => [m.chave, { ...resultados[i], ...(extras.value[m.chave]?.exibido ? { exibido: extras.value[m.chave].exibido } : {}) }])) }
  guardarArtesDaSemana(extras.value)
}, { immediate: true })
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
const infoDe = (m) => [m.ano, m.tipo === 'serie' ? 'Série' : 'Filme', genero(m)].filter(Boolean).join(' • ')

/*
 * Sem flicker: os cartões ficam no skeleton até as artes (limpas ou normais) estarem
 * baixadas e decodificadas — no máximo ESPERA_MAX; então aparecem de uma vez, com fade.
 * Na primeira carga, avisa a abertura do app (splash) que a Início está pronta.
 */
const ESPERA_MAX = 1200
// voltando à Início com as artes já guardadas: mostra direto (sem skeleton + fade, que
// parecia o banner "atualizando" a cada visita); o navegador já tem as imagens em cache
const artesProntas = ref(props.midias.length > 0 && props.midias.every((m) => extras.value[m.chave]?.exibido))
const entrouPronto = artesProntas.value // sem a animação de entrada dos cartões nesse caso
const baixar = (url) => new Promise((ok) => {
  const img = new Image()
  img.onload = img.onerror = () => ok()
  // mesma escolha de tamanho dos cartões (srcset/sizes), para aproveitar o cache
  img.sizes = window.innerWidth <= 560 ? '72vw' : '320px'
  img.srcset = url.srcset || ''
  img.src = url.src || url
  img.decode?.().then(ok, ok)
})
watch(
  () => [props.midias.map((m) => m.chave).join(), Object.keys(extras.value).length],
  async () => {
    if (!props.midias.length) return
    const faltam = props.midias.some((m) => !(m.chave in extras.value))
    if (faltam) return // espera as artes do dia chegarem
    const urls = props.midias.slice(0, 3).map((m) => ({ src: imagem(posterDe(m), 'g'), srcset: srcsetPoster(posterDe(m)) })) // as que aparecem primeiro
    await Promise.race([Promise.all(urls.map(baixar)), new Promise((ok) => setTimeout(ok, ESPERA_MAX))])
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
  const [extra, provedores] = await Promise.all([
    m.chave in extras.value ? extras.value[m.chave] : extrasDoCarrossel(m.tipo, m.id).catch(() => ({ poster: null, classificacao: null })),
    m.chave in onde.value ? onde.value[m.chave] : ondeAssistir(m.tipo, m.id),
  ])
  onde.value = { ...onde.value, [m.chave]: provedores }
  const exibido = extra?.exibido || extra?.poster || m.poster
  if (exibido) {
    await Promise.race([baixar({ src: imagem(exibido, 'g'), srcset: srcsetPoster(exibido) }), new Promise((ok) => setTimeout(ok, ESPERA_MAX))])
  }
  extras.value = { ...extras.value, [m.chave]: { ...extra, exibido } }
  guardarArtesDaSemana(extras.value)
}

/* onde assistir de cada título do sorteio (consulta em cache: voltar à Início não repete) */
const onde = ref({}) // chave -> provedores (TMDB) | null
watch(chavesDe, async () => {
  const faltam = props.midias.filter((m) => !(m.chave in onde.value))
  if (!faltam.length) return
  const resultados = await Promise.all(faltam.map((m) => ondeAssistir(m.tipo, m.id)))
  onde.value = { ...onde.value, ...Object.fromEntries(faltam.map((m, i) => [m.chave, resultados[i]])) }
}, { immediate: true })
const meus = computed(() => new Set(config.filtros.streamingAtivo ? config.filtros.streamingSelecionados || [] : []))
const ondePorChave = computed(() => Object.fromEntries(props.midias.map((m) =>
  [m.chave, resumoOndeAssistir(onde.value[m.chave], meus.value, { maxStreaming: 3, maxLoja: 2 })])))
const nomeProvedor = (p) => analisarProvedor(p.nome).nome
// rede lenta: não segura o skeleton para sempre
setTimeout(() => { if (props.midias.length && !artesProntas.value) { travarExibidos(); artesProntas.value = true; ui.inicioPronto = true } }, ESPERA_MAX * 3)


/*
 * Arrastar com o mouse (no celular o dedo já rola o trilho nativamente).
 * Durante o arrasto o "snap" fica desligado e o trilho segue o mouse; ao soltar, vai para
 * o cartão seguinte/anterior (ou para o mais próximo, se arrastou vários). O clique que
 * vem depois de um arrasto é ignorado, para não abrir o título sem querer.
 */
const LIMIAR_ARRASTO = 6   // px até contar como arrasto (abaixo disso é clique)
const LIMIAR_TROCA = 40    // px para passar ao próximo cartão
const arrastando = ref(false)
let arrasto = null // { x, scroll, inicio, moveu }
function aoPressionar(e) {
  if (e.pointerType !== 'mouse' || e.button !== 0 || !trilho.value) return
  arrasto = { x: e.clientX, scroll: trilho.value.scrollLeft, inicio: posicao.value, moveu: false }
}
function aoMover(e) {
  if (!arrasto || !trilho.value) return
  const dx = e.clientX - arrasto.x
  if (!arrasto.moveu) {
    if (Math.abs(dx) < LIMIAR_ARRASTO) return
    arrasto.moveu = true
    arrastando.value = true
    pausar('arrasto')
    trilho.value.setPointerCapture?.(e.pointerId)
  }
  // antes de dar a volta, não passa do 1º título para a esquerda
  const minimo = loopou.value ? 0 : (cartoes()[0]?.offsetLeft ?? 0) - (trilho.value.clientWidth - (cartoes()[0]?.offsetWidth ?? 0)) / 2
  trilho.value.scrollLeft = Math.max(minimo, arrasto.scroll - dx)
}
function aoSoltar(e) {
  if (!arrasto) return
  const { x, inicio, moveu } = arrasto
  arrasto = null
  if (!moveu) return
  trilho.value?.releasePointerCapture?.(e.pointerId)
  medir()
  const dx = e.clientX - x
  let alvo = posicao.value
  if (dx <= -LIMIAR_TROCA) alvo = Math.max(alvo, inicio + 1)
  else if (dx >= LIMIAR_TROCA) alvo = Math.min(alvo, inicio - 1)
  else alvo = inicio
  if (!loopou.value) alvo = Math.max(0, alvo)
  alvo = Math.min(alvo, cartoes().length - 1)
  arrastando.value = false
  irPara(alvo)
  retomar('arrasto')
  ignorarClique = true
  setTimeout(() => { ignorarClique = false }, 0)
}
let ignorarClique = false
function aoClicarCartao(e, k, m) {
  if (ignorarClique) return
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
 * Passa sozinho a cada INTERVALO. Pausa com o mouse em cima, com foco do teclado,
 * enquanto o dedo mexe (volta 8 s depois do último toque), fora da tela, com a aba
 * em segundo plano e para quem prefere menos movimento.
 */
const INTERVALO = 6000
const carrosselEl = ref(null)
const pausas = ref(new Set()) // motivos de pausa ativos: 'mouse', 'foco', 'toque', 'fora', 'aba'
const pausar = (motivo) => { pausas.value = new Set([...pausas.value, motivo]) }
const retomar = (motivo) => {
  const novas = new Set(pausas.value)
  novas.delete(motivo)
  pausas.value = novas
}
let autoTimer = null
let toqueTimer = null
const menosMovimento = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
function agendarAuto() {
  clearInterval(autoTimer)
  if (menosMovimento || n.value < 2 || props.carregando || pausas.value.size) return
  autoTimer = setInterval(proximo, INTERVALO)
}
watch([pausas, n, () => props.carregando], agendarAuto)
function aoTocar() {
  pausar('toque')
  clearTimeout(toqueTimer)
  toqueTimer = setTimeout(() => retomar('toque'), 8000)
}
const aoMudarAba = () => (document.hidden ? pausar('aba') : retomar('aba'))
let observador = null

onMounted(() => {
  window.addEventListener('resize', medir, { passive: true })
  document.addEventListener('visibilitychange', aoMudarAba)
  observador = new IntersectionObserver(([e]) => (e.isIntersecting ? retomar('fora') : pausar('fora')), { threshold: 0.4 })
  if (carrosselEl.value) observador.observe(carrosselEl.value)
  agendarAuto()
})
onBeforeUnmount(() => {
  window.removeEventListener('resize', medir)
  document.removeEventListener('visibilitychange', aoMudarAba)
  observador?.disconnect()
  clearTimeout(paradaTimer)
  clearTimeout(toqueTimer)
  clearInterval(autoTimer)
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
      @pointerdown="aoPressionar"
      @pointermove="aoMover"
      @pointerup="aoSoltar"
      @pointercancel="aoSoltar"
      @dragstart.prevent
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
            </span>
          </div>
        </template>
      </div>
      <article
        v-for="({ m, i }, k) in itens"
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
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
              <path d="m9 12 2 2 4-4" />
            </svg>
          </button>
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
        <span v-else-if="novidade(m) || ondePorChave[m.chave]?.lista.length" class="rodape-solto d-grid gap-sx">
          <span v-if="novidade(m)" class="selo">Novidade</span>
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
  border-radius: 22px; border: 1px solid rgba(244, 237, 224, 0.12); background: var(--ink-2); cursor: pointer;
  transform: scale(0.94); opacity: 0.75; transition: transform 0.3s ease, opacity 0.3s ease, box-shadow 0.3s ease;
}
.cartao:not(.esqueleto) { animation: surgir 0.35s ease-out both; }
.sem-entrada .cartao { animation: none; }
@keyframes surgir { from { opacity: 0; } }
.cartao.ativo { transform: none; opacity: 1; box-shadow: 0 24px 60px rgba(0, 0, 0, 0.55); }
.cartao.trocando { opacity: 0.45; pointer-events: none; }
/* "Já vi" ao lado do coração; marcado (já assistido), dourado como os outros botões ligados */
.ja-vi.on svg { stroke: var(--gold); }
.ja-vi:disabled { opacity: 0.5; cursor: default; }
/* onde assistir: logos pequenos embaixo das informações (os da pessoa primeiro) */
.onde { justify-content: center; }
.onde-logo { width: 24px; height: 24px; border-radius: 8px; object-fit: cover; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.45); }
.onde small { color: rgba(246, 239, 221, 0.8); font-family: var(--ui); font-size: 11px; font-weight: 700; }
.rodape-solto { position: absolute; left: 50%; bottom: 16px; z-index: 2; justify-items: center; transform: translateX(-50%); pointer-events: none; }
.onde-solta { border-radius: 999px; background: rgba(10, 8, 5, 0.72); backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px); }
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
  background: linear-gradient(0deg, rgba(10, 8, 5, 0.95) 0%, rgba(10, 8, 5, 0.7) 30%, rgba(10, 8, 5, 0.25) 65%, transparent 100%);
}
.titulo {
  font-family: var(--display); font-size: clamp(1.3rem, 5.6vw, 1.75rem); line-height: 1.08; color: var(--cream);
  display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
  text-shadow: 0 2px 14px rgba(0, 0, 0, 0.6);
}
.info { display: inline-flex; align-items: center; gap: 8px; color: rgba(246, 239, 221, 0.9); font-family: var(--ui); font-size: 13px; font-weight: 600; }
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
.selo {
  padding: 4px 8px; border-radius: 8px; background: rgba(244, 237, 224, 0.92); color: #14100b;
  font-family: var(--ui); font-size: 11px; font-weight: 800;
}
.cartao.espiao:first-child {
  /* ficam na margem esquerda do trilho: aparecem, mas a rolagem não chega neles; tocar leva ao título.
     O mais à esquerda é cortado pela borda do container, como o último da direita */
  margin-left: calc(-1 * var(--espioes, 1) * (var(--largura) + 16px));
}
.bolinhas { display: flex; justify-content: center; gap: 8px; margin-top: 4px; }
.bolinha { width: 7px; height: 7px; padding: 0; border: 0; border-radius: 999px; background: rgba(244, 237, 224, 0.25); cursor: pointer; transition: width 0.25s, background 0.25s; }
.bolinha.ativa { width: 20px; background: var(--gold); }
.esqueleto.cartao { cursor: default; }
@media (prefers-reduced-motion: reduce) { .cartao { transition: none; } }
</style>
