<script setup>
/*
 * Sugestões da Início no formato BANNER: um título por vez, numa cena larga na largura do
 * container, com o texto por cima. A outra forma é o CarrosselEscolhas (cartões de pôster);
 * quem escolhe é a pessoa, em Perfil → Aparência → "Sugestões para você".
 *
 * Os dois componentes têm o MESMO contrato com a Início (props, @ja-vi e o que é exposto),
 * então a HomeView só troca um pelo outro — nada mais muda lá.
 *
 * A cena é a versão sem texto (images.backdrops), que vem da mesma consulta já feita para o
 * pôster limpo do carrossel: nenhuma consulta a mais que o outro formato (extrasDoCarrossel,
 * em services/tmdb/relacionados.js). Sem cena sem texto, usa o backdrop padrão do título; sem
 * nenhum backdrop, o pôster aparece inteiro no meio, com uma cópia desfocada preenchendo os
 * lados — o banner nunca fica com buraco preto.
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { extrasDoCarrossel, imagem, imagemFundo, ondeAssistir, srcsetFundo } from '@/services/tmdb'
import { CATALOGO_GENEROS, useConfigStore } from '@/stores/config'
import { useHistoricoStore } from '@/stores/historico'
import { useUiStore } from '@/stores/ui'
import { analisarProvedor, resumoOndeAssistir } from '@/utils/provedores'
import BotaoLista from '@/components/BotaoLista.vue'
import BotaoQueroVer from '@/components/BotaoQueroVer.vue'

const props = defineProps({
  midias: { type: Array, default: () => [] },
  carregando: { type: Boolean, default: false },
  trocando: { type: String, default: null },
})
const emit = defineEmits(['ja-vi'])

const ui = useUiStore()
const config = useConfigStore()
const historico = useHistoricoStore()

const n = computed(() => props.midias.length)
const posicao = ref(0)
const atual = computed(() => props.midias[posicao.value] || null)
const chavesDe = () => props.midias.map((m) => m.chave).join()

const NOME_GENERO = new Map(CATALOGO_GENEROS.map((g) => [g.id, g.nome]))
const anoAtual = new Date().getFullYear()
const novidade = (m) => Number(m?.ano) >= anoAtual
const genero = (m) => m?.generos?.[0] || NOME_GENERO.get(m?.generoIds?.[0]) || ''
const infoDe = (m) => [m?.ano, m?.tipo === 'serie' ? 'Série' : 'Filme', genero(m)].filter(Boolean).join(' • ')

/* cena sem texto + classificação: a mesma consulta (em cache) que o carrossel já usa */
const extras = ref({}) // chave -> { fundo, classificacao }
watch(chavesDe, async () => {
  const faltam = props.midias.filter((m) => !(m.chave in extras.value))
  if (!faltam.length) return
  const vindos = await Promise.all(faltam.map((m) => extrasDoCarrossel(m.tipo, m.id).catch(() => ({}))))
  extras.value = { ...extras.value, ...Object.fromEntries(faltam.map((m, i) => [m.chave, vindos[i]])) }
}, { immediate: true })

const cenaDe = (m) => extras.value[m?.chave]?.fundo || m?.fundo || null
const semCena = (m) => !cenaDe(m) && Boolean(m?.poster)
const arteDe = (m) => cenaDe(m) || m?.poster || null
const classificacaoDe = (m) => extras.value[m?.chave]?.classificacao?.codigo || null

/* onde assistir do título à vista (consulta em cache, uma por título) */
const onde = ref({})
watch([atual, chavesDe], async () => {
  const m = atual.value
  if (!m || m.chave in onde.value) return
  const r = await ondeAssistir(m.tipo, m.id).catch(() => null)
  onde.value = { ...onde.value, [m.chave]: r }
}, { immediate: true })
const meus = computed(() => new Set(config.filtros.streamingAtivo ? config.filtros.streamingSelecionados || [] : []))
const ondeAtual = computed(() => resumoOndeAssistir(onde.value[atual.value?.chave], meus.value, { maxStreaming: 3, maxLoja: 2 }))
const nomeProvedor = (p) => analisarProvedor(p.nome).nome

/* ─── navegação ─────────────────────────────────────────── */
const irPara = (i) => { if (n.value) posicao.value = ((i % n.value) + n.value) % n.value }
const anterior = () => irPara(posicao.value - 1)
const proximo = () => irPara(posicao.value + 1)

/* sorteio novo volta para o primeiro; trocar um cartão ("Já vi") deixa onde está */
watch(chavesDe, (agora, antes) => {
  const a = (agora || '').split(',')
  const b = (antes || '').split(',')
  const umaTroca = antes !== undefined && a.length === b.length && a.filter((k, i) => k !== b[i]).length === 1
  if (!umaTroca) posicao.value = 0
})

function aoTeclar(e) {
  if (e.key === 'ArrowRight') { e.preventDefault(); proximo() }
  else if (e.key === 'ArrowLeft') { e.preventDefault(); anterior() }
}

/*
 * Passa sozinho, com as mesmas pausas do carrossel: mouse em cima, foco do teclado, dedo
 * na tela, aba em segundo plano e quem prefere menos movimento.
 */
const INTERVALO = 7000
const pausas = ref(new Set())
const pausar = (motivo) => { pausas.value = new Set([...pausas.value, motivo]) }
const retomar = (motivo) => {
  const novas = new Set(pausas.value)
  novas.delete(motivo)
  pausas.value = novas
}
const menosMovimento = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
let timer = null
let toqueTimer = null
function agendar() {
  clearInterval(timer)
  if (menosMovimento || n.value < 2 || props.carregando || pausas.value.size) return
  timer = setInterval(proximo, INTERVALO)
}
watch([pausas, n, () => props.carregando], agendar)
function aoTocar() {
  pausar('toque')
  clearTimeout(toqueTimer)
  toqueTimer = setTimeout(() => retomar('toque'), 8000)
}
const aoTrocarAba = () => (document.hidden ? pausar('aba') : retomar('aba'))
onMounted(() => {
  agendar()
  document.addEventListener('visibilitychange', aoTrocarAba)
})
onBeforeUnmount(() => {
  clearInterval(timer)
  clearTimeout(toqueTimer)
  document.removeEventListener('visibilitychange', aoTrocarAba)
})

/*
 * Abertura do app (AberturaApp.vue): a splash só sai quando a Início avisa que está pronta.
 * O carrossel faz isso quando as artes dele carregam; aqui é quando a primeira cena carrega,
 * com teto de tempo para rede ruim não segurar a splash.
 */
const ESPERA_MAX = 1200
let avisou = false
const avisarPronto = () => { if (!avisou) { avisou = true; ui.inicioPronto = true } }
watch([atual, extras], async () => {
  const m = atual.value
  if (avisou || !m) return
  const arte = arteDe(m)
  if (!arte) { avisarPronto(); return }
  await new Promise((pronto) => {
    const img = new Image()
    img.onload = img.onerror = () => pronto()
    img.src = semCena(m) ? imagem(m.poster, 'g') : imagemFundo(arte)
    setTimeout(pronto, ESPERA_MAX)
  })
  avisarPronto()
}, { immediate: true })
onMounted(() => setTimeout(avisarPronto, ESPERA_MAX * 3)) // rede lenta: a splash não fica presa

/* "Já vi": a Início pede a arte do título novo antes de trocar, para ele entrar pronto */
async function prepararArte(m) {
  if (!m) return
  const [extra, provedores] = await Promise.all([
    m.chave in extras.value ? extras.value[m.chave] : extrasDoCarrossel(m.tipo, m.id).catch(() => ({})),
    m.chave in onde.value ? onde.value[m.chave] : ondeAssistir(m.tipo, m.id).catch(() => null),
  ])
  extras.value = { ...extras.value, [m.chave]: extra }
  onde.value = { ...onde.value, [m.chave]: provedores }
  const arte = extra?.fundo || m.fundo
  if (arte) {
    await new Promise((pronto) => {
      const img = new Image()
      img.onload = img.onerror = () => pronto()
      img.src = imagemFundo(arte)
      setTimeout(pronto, ESPERA_MAX)
    })
  }
}

defineExpose({
  prepararArte,
  anterior,
  proximo,
  podeVoltar: computed(() => n.value > 1),
  podeAvancar: computed(() => n.value > 1),
})
</script>

<template>
  <div
    class="banner-palco"
    @mouseenter="pausar('mouse')"
    @mouseleave="retomar('mouse')"
    @focusin="pausar('foco')"
    @focusout="retomar('foco')"
    @touchstart.passive="aoTocar"
  >
    <div v-if="carregando || !atual" class="banner esqueleto" aria-hidden="true" />

    <div
      v-else
      class="banner radius-default overflow-hidden"
      :class="{ trocando: atual.chave === trocando }"
      role="group"
      tabindex="0"
      :aria-label="`Sugestão ${posicao + 1} de ${n}: ${atual.titulo}`"
      :aria-busy="atual.chave === trocando"
      @keydown="aoTeclar"
    >
      <!-- as artes ficam empilhadas: a que está à vista aparece por cima, com fade -->
      <div
        v-for="(m, i) in midias"
        :key="m.chave"
        class="arte"
        :class="{ visivel: i === posicao, 'sem-cena': semCena(m) }"
        aria-hidden="true"
      >
        <img v-if="semCena(m)" class="arte-desfoque" :src="imagem(m.poster, 'c')" alt="" />
        <img
          v-if="arteDe(m)"
          class="arte-img"
          :src="semCena(m) ? imagem(m.poster, 'g') : imagemFundo(arteDe(m))"
          :srcset="semCena(m) ? undefined : srcsetFundo(arteDe(m))"
          sizes="(max-width: 1100px) 100vw, 1072px"
          alt=""
          :loading="i === 0 ? 'eager' : 'lazy'"
        />
      </div>
      <div class="veu" aria-hidden="true" />

      <!-- a área clicável é só a arte: os botões em cima continuam clicáveis -->
      <button
        class="abrir"
        type="button"
        :aria-label="`Abrir ${atual.titulo}`"
        @click="ui.abrirDetalhes(atual)"
      />

      <div class="acoes-topo d-flex gap-sx">
        <BotaoQueroVer :midia="atual" />
        <button
          class="botao-redondo ja-vi"
          :class="{ on: historico.jaAssistiu(atual.chave) }"
          type="button"
          :disabled="Boolean(trocando)"
          :aria-label="`Já vi ${atual.titulo}: tirar das sugestões`"
          title="Já vi"
          @click.stop="emit('ja-vi', atual)"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
            <path d="m9 12 2 2 4-4" />
          </svg>
        </button>
        <BotaoLista :midia="atual" />
      </div>

      <div class="texto d-grid gap-sx p-default">
        <span v-if="novidade(atual)" class="selo radius-pilula">Novidade</span>
        <strong class="titulo">{{ atual.titulo }}</strong>
        <span class="info d-flex align-center gap-sx flex-wrap">
          <span v-if="classificacaoDe(atual)" class="classif" :class="`c-${classificacaoDe(atual)}`">{{ classificacaoDe(atual) }}</span>
          {{ infoDe(atual) }}
        </span>
        <p v-if="atual.sinopse" class="sinopse">{{ atual.sinopse }}</p>
        <span v-if="ondeAtual?.lista.length" class="onde d-flex align-center gap-sx">
          <img
            v-for="p in ondeAtual.lista"
            :key="p.id"
            class="onde-logo radius-sx"
            :src="imagem(p.logo, 'p')"
            :alt="nomeProvedor(p)"
            :title="nomeProvedor(p)"
            loading="lazy"
          />
        </span>
      </div>
    </div>

    <div v-if="n > 1" class="bolinhas d-flex justify-center align-center gap-sx m-t-sx" role="tablist" aria-label="Sugestões">
      <button
        v-for="(m, i) in midias"
        :key="m.chave"
        class="bolinha radius-pilula"
        :class="{ ativa: i === posicao }"
        type="button"
        role="tab"
        :aria-selected="i === posicao"
        :aria-label="m.titulo"
        @click="irPara(i)"
      />
    </div>
  </div>
</template>

<style scoped>
.banner-palco { position: relative; }
.banner {
  position: relative;
  width: 100%;
  /* desktop: panorâmico; o texto cabe ao lado da imagem. Telas menores vão ficando mais
     altas, senão sobra faixa de imagem e falta espaço para o título e a sinopse. */
  aspect-ratio: 21 / 9;
  background: var(--ink-2);
  isolation: isolate;
}
.banner.esqueleto { border-radius: 16px; }
.banner.trocando { opacity: 0.55; transition: opacity 0.2s; }

.arte {
  position: absolute;
  inset: 0;
  opacity: 0;
  transition: opacity 0.5s ease;
}
.arte.visivel { opacity: 1; }
.arte-img { width: 100%; height: 100%; object-fit: cover; display: block; }
/* sem cena: o pôster aparece inteiro no meio e uma cópia borrada preenche os lados */
.arte.sem-cena .arte-img { object-fit: contain; }
.arte-desfoque {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  filter: blur(32px) saturate(1.3);
  transform: scale(1.2);
  opacity: 0.6;
}
@media (prefers-reduced-motion: reduce) {
  .arte { transition: none; }
}

/* escuro embaixo e à esquerda, para o texto ler sobre qualquer cena */
.veu {
  position: absolute;
  inset: 0;
  background:
    linear-gradient(to top, rgba(10, 8, 5, 0.9) 0%, rgba(10, 8, 5, 0.45) 36%, rgba(10, 8, 5, 0) 64%),
    linear-gradient(to right, rgba(10, 8, 5, 0.72) 0%, rgba(10, 8, 5, 0) 52%);
}
.abrir {
  position: absolute;
  inset: 0;
  border: 0;
  background: none;
  cursor: pointer;
}
.abrir:focus-visible { outline: 2px solid var(--gold); outline-offset: -4px; }

.acoes-topo {
  position: absolute;
  top: 16px;
  right: 16px;
  z-index: 2;
}
.ja-vi.on svg { stroke: var(--gold); }

.texto {
  position: absolute;
  inset: auto 0 0 0;
  z-index: 1;
  max-width: 640px;
  pointer-events: none; /* o clique atravessa para .abrir; os links do texto não existem */
}
.selo {
  justify-self: start;
  padding: 4px 8px;
  background: var(--gold);
  color: var(--sobre-destaque);
  font-size: 12px;
  font-weight: 800;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}
.titulo {
  font-family: var(--display);
  font-size: clamp(24px, 3.4vw, 40px);
  line-height: 1.05;
  text-shadow: 0 2px 16px rgba(0, 0, 0, 0.6);
}
.info { color: var(--cream); font-size: 12px; font-weight: 700; letter-spacing: 0.06em; }
.classif {
  display: inline-grid;
  place-items: center;
  min-width: 24px;
  height: 24px;
  padding: 0 4px;
  border-radius: 4px;
  background: rgba(244, 237, 224, 0.16);
  font-size: 12px;
  font-weight: 800;
}
.classif.c-L { background: #2e7d4f; }
.classif.c-10, .classif.c-12 { background: #2f6fb0; }
.classif.c-14, .classif.c-16 { background: #c2731f; }
.classif.c-18 { background: #a33636; }
.sinopse {
  margin: 0;
  color: var(--muted);
  font-size: 14px;
  line-height: 1.45;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.onde-logo { width: 32px; height: 32px; object-fit: cover; }

.bolinha {
  width: 24px;
  height: 4px;
  border: 0;
  padding: 0;
  background: rgba(244, 237, 224, 0.22);
  cursor: pointer;
  transition: background 0.18s, width 0.18s;
}
.bolinha:hover { background: rgba(244, 237, 224, 0.4); }
.bolinha.ativa { width: 40px; background: var(--gold); }

@media (max-width: 900px) {
  .banner { aspect-ratio: 16 / 9; }
  .texto { max-width: none; }
  .sinopse { display: none; } /* numa tela estreita o título e o onde assistir dizem mais */
}
@media (max-width: 560px) {
  .banner { aspect-ratio: 4 / 3; }
  .acoes-topo { top: 8px; right: 8px; }
  .onde-logo { width: 24px; height: 24px; }
}
</style>
