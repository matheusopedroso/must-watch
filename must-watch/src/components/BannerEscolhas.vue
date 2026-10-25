<script setup>
/*
 * Sugestões da Início no formato BANNER: um título por vez, numa cena larga com o texto por cima.
 * Com `tela-cheia` (o padrão da Início: as Sugestões fixas no topo), a cena vai de ponta a ponta
 * da tela e sobe por baixo do menu; o texto alinha com o container do conteúdo (--largura-conteudo). Os controles
 * são as bolinhas, sempre à vista embaixo à direita (na altura do fim do texto), e as setas nas
 * laterais, que só aparecem com o mouse em cima ou o foco do teclado (no toque, não existem). Os títulos ficam lado a lado num trilho com scroll-snap:
 * o dedo arrasta nativamente, o touchpad rola para o lado e o mouse arrasta
 * (composables/useArrastarSlides.js, o mesmo do carrossel). A outra forma é o CarrosselEscolhas (cartões de pôster);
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
import IconeApp from '@/components/IconeApp.vue'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { imagem, imagemFundo, srcsetBanner, srcsetFundo } from '@/services/tmdb/imagens'
import { CATALOGO_GENEROS } from '@/stores/config'
import { useHistoricoStore } from '@/stores/historico'
import { useConfigStore } from '@/stores/config'
import { usaLogoNoTitulo } from '@/utils/aparencia'
import { useUiStore } from '@/stores/ui'
import { useOndeDasEscolhas } from '@/composables/useOndeDasEscolhas'
import { useArtesDasEscolhas } from '@/composables/useArtesDasEscolhas'
import { ESPERA_MAX, criarTextos, umaTroca } from '@/utils/escolhas'
import { baixarImagem } from '@/utils/baixarImagem'
import BotaoLista from '@/components/BotaoLista.vue'
import BotaoQueroVer from '@/components/BotaoQueroVer.vue'
import MarcaDublagem from '@/components/MarcaDublagem.vue'
import { useDublagemParaAdmin } from '@/composables/useObrasDubladas'
import { usePassarSozinho, useMenosMovimento } from '@/composables/usePassarSozinho'
import { useArrastarSlides } from '@/composables/useArrastarSlides'
import { alvoDoArrasto } from '@/utils/arrasto'
import { INTERVALO_SUGESTOES } from '@/utils/aparencia'
import { useRotuloDublagem } from '@/composables/useRedublagens'

const props = defineProps({
  midias: { type: Array, default: () => [] },
  carregando: { type: Boolean, default: false },
  trocando: { type: String, default: null },
  telaCheia: { type: Boolean, default: false },
})
const emit = defineEmits(['ja-vi'])

const dublagemDe = useRotuloDublagem()
const ui = useUiStore()
const historico = useHistoricoStore()

const n = computed(() => props.midias.length)
const posicao = ref(0)
const atual = computed(() => props.midias[posicao.value] || null)
const chavesDe = () => props.midias.map((m) => m.chave).join()

// textos do cartão, iguais aos do carrossel (utils/escolhas.js)
const { infoDe, ehNovidade: novidade } = criarTextos(CATALOGO_GENEROS)

/* cena sem texto + classificação: a mesma consulta (em cache) que o carrossel já usa */
const { extras, carregarExtras, garantirExtra, definirExtra } = useArtesDasEscolhas()
watch(chavesDe, () => carregarExtras(props.midias), { immediate: true })

const cenaDe = (m) => extras.value[m?.chave]?.fundo || m?.fundo || null

/*
 * Logo no lugar do nome (só na tela cheia; Perfil → Aparência → "Nome do título"): a primeira das
 * logos do título que aparece no fundo escuro, medida como na página do título
 * (services/logoTitulo.js, veredito guardado no aparelho). Mede o título à vista e os vizinhos;
 * sem logo legível, ou se a imagem falhar, fica o nome em texto.
 */
const config = useConfigStore()
const logos = ref({}) // chave -> caminho | null (já medido)
const logoDe = (m) => (props.telaCheia && usaLogoNoTitulo(config.aparencia) ? logos.value[m?.chave] || null : null)
async function medirLogos(lista) {
  const faltam = lista.filter((m) => m && !(m.chave in logos.value) && extras.value[m.chave])
  if (!faltam.length) return
  for (const m of faltam) logos.value = { ...logos.value, [m.chave]: null } // não mede duas vezes
  const { primeiraLogoLegivel } = await import('@/services/logoTitulo')
  for (const m of faltam) {
    const candidatas = extras.value[m.chave]?.logos || []
    const caminho = candidatas.length ? await primeiraLogoLegivel(candidatas).catch(() => null) : null
    if (caminho) logos.value = { ...logos.value, [m.chave]: caminho }
  }
}
const logoFalhou = (m) => { logos.value = { ...logos.value, [m.chave]: null } }
const semCena = (m) => !cenaDe(m) && Boolean(m?.poster)
const arteDe = (m) => cenaDe(m) || m?.poster || null
const classificacaoDe = (m) => extras.value[m?.chave]?.classificacao?.codigo || null

/*
 * Onde assistir do título à vista e dos dois vizinhos (consulta em cache, uma por título):
 * arrastando, o vizinho aparece antes de virar o atual, e já chega com os logos.
 */
const { carregarOnde, garantirOnde, ondeDe, nomeProvedor } = useOndeDasEscolhas()
const vizinhos = () => (n.value ? [...new Set([posicao.value - 1, posicao.value, posicao.value + 1])]
  .map((i) => props.midias[((i % n.value) + n.value) % n.value]) : [])
watch([posicao, chavesDe], () => carregarOnde(vizinhos()), { immediate: true })
watch([posicao, chavesDe, extras], () => {
  if (props.telaCheia && usaLogoNoTitulo(config.aparencia)) medirLogos(vizinhos())
}, { immediate: true })

/* ─── navegação ─────────────────────────────────────────── */
/*
 * A posição sai do trilho (quem está mais perto da borda esquerda), não o contrário: assim o
 * dedo, o touchpad, o mouse, as setas e as bolinhas usam a mesma régua.
 */
const trilho = ref(null)
const slides = () => [...(trilho.value?.children || [])]
let medindo = false
function medir() {
  medindo = false
  const el = trilho.value
  if (!el) return
  let melhor = 0
  let menor = Infinity
  slides().forEach((item, i) => {
    const d = Math.abs(item.offsetLeft - el.scrollLeft)
    if (d < menor) { menor = d; melhor = i }
  })
  posicao.value = melhor
}
const aoRolar = () => { if (!medindo) { medindo = true; requestAnimationFrame(medir) } }

/*
 * Dar a volta (do último para o 1º e vice-versa) não atravessa a fila toda rolando: o trilho
 * some rápido, salta sem animação e volta. Com "reduzir movimento", só salta.
 */
const menosMovimento = useMenosMovimento()
const virando = ref(false)
const ROLAGEM = { suave: 'smooth', salto: 'auto' }
let viradaTimer = null
function rolarAte(i, jeito = ROLAGEM.suave) {
  const el = trilho.value
  const item = slides()[i]
  if (el && item) el.scrollTo({ left: item.offsetLeft, behavior: jeito })
}
function irPara(i) {
  if (!n.value) return
  const alvo = ((i % n.value) + n.value) % n.value
  const deuVolta = Math.abs(alvo - posicao.value) > 1 && (i < 0 || i >= n.value)
  if (!deuVolta) { rolarAte(alvo); return }
  if (menosMovimento.value) { rolarAte(alvo, ROLAGEM.salto); return }
  virando.value = true
  clearTimeout(viradaTimer)
  viradaTimer = setTimeout(() => {
    rolarAte(alvo, ROLAGEM.salto)
    virando.value = false
  }, 200)
}
const anterior = () => irPara(posicao.value - 1)
const proximo = () => irPara(posicao.value + 1)

/* sorteio novo volta para o primeiro; trocar um cartão ("Já vi") deixa onde está */
watch(chavesDe, async (agora, antes) => {
  if (umaTroca(agora, antes)) return
  posicao.value = 0
  await nextTick()
  if (trilho.value) trilho.value.scrollLeft = 0
})

function aoTeclar(e) {
  if (e.key === 'ArrowRight') { e.preventDefault(); proximo() }
  else if (e.key === 'ArrowLeft') { e.preventDefault(); anterior() }
}

/* mouse: arrastar o trilho, como no carrossel (o dedo já rola sozinho) */
const arrasto = useArrastarSlides(trilho, {
  posicao: () => posicao.value,
  aoComecar: () => pausar('arrasto'),
  aoSoltar({ dx, inicio }) {
    medir()
    rolarAte(Math.min(Math.max(alvoDoArrasto({ dx, inicio, perto: posicao.value }), 0), n.value - 1))
    retomar('arrasto')
  },
  /* touchpad: um título por gesto, parando nas pontas como o dedo e o mouse */
  aoRodar: (direcao) => rolarAte(Math.min(Math.max(posicao.value + direcao, 0), n.value - 1)),
})
function abrir(m) {
  if (arrasto.cliqueLiberado()) ui.abrirDetalhes(m)
}
onBeforeUnmount(() => clearTimeout(viradaTimer))

/*
 * Passa sozinho, com o interruptor e as pausas do carrossel — a regra inteira está em
 * composables/usePassarSozinho.js, uma só para os dois formatos. O `alvo` é o palco: assim o
 * banner também para quando sai da tela, o que antes só o carrossel fazia.
 */
const palco = ref(null)
const { pausar, retomar, aoTocar } = usePassarSozinho(proximo, {
  intervalo: INTERVALO_SUGESTOES.banner,
  total: () => n.value,
  carregando: () => props.carregando,
  alvo: palco,
})

/*
 * Abertura do app (AberturaApp.vue): a splash só sai quando a Início avisa que está pronta.
 * O carrossel faz isso quando as artes dele carregam; aqui é quando a primeira cena carrega,
 * com teto de tempo para rede ruim não segurar a splash.
 */
let avisou = false
const avisarPronto = () => { if (!avisou) { avisou = true; ui.inicioPronto = true } }
watch([atual, extras], async () => {
  const m = atual.value
  // tela cheia: o navegador escolhe o tamanho pelo srcset; quem avisa é o load da 1ª cena (@load),
  // senão a mesma cena seria baixada duas vezes (a de 1280 aqui e a do srcset lá)
  if (avisou || !m || (props.telaCheia && cenaDe(m))) return
  const arte = arteDe(m)
  if (!arte) { avisarPronto(); return }
  await baixarImagem(semCena(m) ? imagem(m.poster, 'g') : imagemFundo(arte), ESPERA_MAX)
  avisarPronto()
}, { immediate: true })
onMounted(() => setTimeout(avisarPronto, ESPERA_MAX * 3)) // rede lenta: a splash não fica presa

/* "Já vi": a Início pede a arte do título novo antes de trocar, para ele entrar pronto */
async function prepararArte(m) {
  if (!m) return
  const [extra] = await Promise.all([garantirExtra(m), garantirOnde(m)])
  definirExtra(m.chave, extra)
  const arte = extra?.fundo || m.fundo
  if (arte) await baixarImagem(imagemFundo(arte), ESPERA_MAX)
}

defineExpose({
  prepararArte,
  anterior,
  proximo,
  podeVoltar: computed(() => n.value > 1),
  podeAvancar: computed(() => n.value > 1),
})

/*
 * Largura que a cena OCUPA na tela cheia (object-fit: cover numa área mais alta que 16:9): no
 * celular a cena cobre 76% da altura, ~135vh de largura — bem mais que a tela. Sem isto o
 * navegador pegaria a de 1280 e ampliaria (a imagem ficava borrada).
 */
const SIZES_TELA_CHEIA = '(max-width: 900px) 135vh, max(100vw, 146vh)'

const temDublagemAdmin = useDublagemParaAdmin() // admin: "D" nos títulos com dublagem cadastrada
</script>

<template>
  <div
    ref="palco"
    class="banner-palco"
    :class="{ 'tela-cheia': telaCheia }"
    @mouseenter="pausar('mouse')"
    @mouseleave="retomar('mouse')"
    @focusin="pausar('foco')"
    @focusout="retomar('foco')"
    @touchstart.passive="aoTocar"
  >
    <div v-if="carregando || !atual" class="banner esqueleto" aria-hidden="true" />

    <!-- um slide por título, lado a lado: o trilho rola (dedo, touchpad, mouse, setas) -->
    <div
      v-else
      ref="trilho"
      class="trilho d-flex gap-default"
      :class="{ arrastando: arrasto.arrastando.value, virando }"
      role="region"
      aria-roledescription="carrossel"
      aria-label="Sugestões para você"
      tabindex="0"
      v-on="arrasto.eventos"
      @scroll.passive="aoRolar"
      @keydown="aoTeclar"
    >
      <div
        v-for="(m, i) in midias"
        :key="m.chave"
        class="banner overflow-hidden"
        :class="{ trocando: m.chave === trocando, 'radius-default': !telaCheia }"
        role="group"
        aria-roledescription="slide"
        :aria-label="`Sugestão ${i + 1} de ${n}: ${m.titulo}`"
        :aria-busy="m.chave === trocando"
        :inert="i !== posicao"
      >
        <div class="arte" :class="{ 'sem-cena': semCena(m) }" aria-hidden="true">
          <img v-if="semCena(m)" class="arte-desfoque" :src="imagem(m.poster, 'c')" alt="" :loading="i === 0 ? 'eager' : 'lazy'" />
          <img
            v-if="arteDe(m)"
            class="arte-img"
            :src="semCena(m) ? imagem(m.poster, 'g') : imagemFundo(arteDe(m))"
            :srcset="semCena(m) ? undefined : telaCheia ? srcsetBanner(arteDe(m)) : srcsetFundo(arteDe(m))"
            :sizes="telaCheia ? SIZES_TELA_CHEIA : '(max-width: 1680px) 100vw, 1552px'"
            alt=""
            :loading="i === 0 ? 'eager' : 'lazy'"
            :fetchpriority="telaCheia && i === 0 ? 'high' : undefined"
            @load="i === 0 && avisarPronto()"
          />
        </div>
        <div class="veu" aria-hidden="true" />

        <!-- a área clicável é só a arte: os botões em cima continuam clicáveis -->
        <button class="abrir" type="button" :aria-label="`Abrir ${m.titulo}`" @click="abrir(m)" />

        <div class="texto d-grid gap-sx p-md">
          <!-- as ações ficam junto do texto, acima do rótulo (o texto não recebe clique; elas sim) -->
          <div class="acoes d-flex align-center gap-sx m-b-sx">
            <BotaoQueroVer :midia="m" />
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
            <BotaoLista :midia="m" />
            <MarcaDublagem v-if="temDublagemAdmin(m)" />
          </div>
          <!-- o h1 da Início fica na SugestoesDaInicio (só para leitor de tela); aqui é o rótulo à vista -->
          <span v-if="telaCheia" class="rotulo-banner" aria-hidden="true">Sugestões para você</span>
          <span v-if="novidade(m)" class="selo radius-pilula">Novidade</span>
          <strong class="titulo" :class="{ 'com-logo': logoDe(m) }">
            <img v-if="logoDe(m)" class="logo-banner" :src="imagem(logoDe(m), 'g')" :alt="m.titulo" @error="logoFalhou(m)" />
            <template v-else>{{ m.titulo }}</template>
          </strong>
          <span class="info d-flex align-center gap-sx flex-wrap">
            <span v-if="classificacaoDe(m)" class="classif" :class="`c-${classificacaoDe(m)}`">{{ classificacaoDe(m) }}</span>
            {{ infoDe(m) }}
            <!-- "Dublado" (foco na dublagem) ou "2 dublagens" (para todos): o mesmo selo dos cartões -->
            <span v-if="dublagemDe(m)" class="dublagem d-inline-flex align-center gap-sx radius-pilula"><IconeApp nome="microfone" />{{ dublagemDe(m) }}</span>
          </span>
          <p v-if="m.sinopse" class="sinopse">{{ m.sinopse }}</p>
          <span v-if="ondeDe(m)?.lista.length" class="onde d-flex align-center gap-sx">
            <img
              v-for="p in ondeDe(m).lista"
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
    </div>

    <!-- embaixo do banner; na tela cheia, dentro da cena, embaixo à direita -->
    <div v-if="n > 1 || telaCheia" class="controles d-flex align-center gap-default" :class="{ 'justify-center m-t-sx': !telaCheia }">
    <div v-if="n > 1" class="bolinhas d-flex align-center gap-sx" role="tablist" aria-label="Sugestões">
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
    <!-- tela cheia: setas nas laterais, no meio da altura -->
    <template v-if="telaCheia && n > 1">
      <button class="botao-redondo seta-lado esquerda" type="button" aria-label="Sugestão anterior" @click="anterior"><IconeApp nome="seta-esquerda" /></button>
      <button class="botao-redondo seta-lado direita" type="button" aria-label="Próxima sugestão" @click="proximo"><IconeApp nome="seta-direita" /></button>
    </template>
  </div>
</template>

<style scoped>
.banner-palco { position: relative; }
/* trilho: um slide por vez, preso pelo snap; a barra de rolagem fica escondida */
.trilho {
  overflow-x: auto;
  scroll-snap-type: x mandatory;
  overscroll-behavior-x: contain; /* puxar além do último não vira "voltar página" */
  scrollbar-width: none;
  border-radius: 16px;
  transition: opacity 0.2s ease;
}
.trilho::-webkit-scrollbar { display: none; }
.trilho:focus-visible { outline: 2px solid var(--gold); outline-offset: 4px; }
@media (hover: hover) and (pointer: fine) { .trilho { cursor: grab; } }
/* arrastando com o mouse: segue o ponteiro (sem snap) e nada é selecionado */
.trilho.arrastando { scroll-snap-type: none; cursor: grabbing; user-select: none; }
.trilho.arrastando .abrir { cursor: grabbing; }
/* dando a volta (último → 1º): some rápido, salta e volta */
.trilho.virando { opacity: 0; }
.banner {
  position: relative;
  flex: 0 0 100%;
  scroll-snap-align: start;
  scroll-snap-stop: always; /* um puxão rápido passa um título, não vários */
  width: 100%;
  /* desktop: panorâmico; o texto cabe ao lado da imagem. Telas menores vão ficando mais
     altas, senão sobra faixa de imagem e falta espaço para o título e a sinopse. */
  aspect-ratio: 21 / 9;
  background: var(--ink-2);
  isolation: isolate;
}
.banner.esqueleto { border-radius: 16px; }
.banner.trocando { opacity: 0.55; transition: opacity 0.2s; }
.banner .arte-img { -webkit-user-drag: none; }

.arte {
  position: absolute;
  inset: 0;
}
.arte-img { width: 100%; height: 100%; object-fit: cover; display: block; transition: filter 0.8s ease; }
/* passar o mouse: a cena clareia e ganha um pouco de cor, devagar (sem zoom) */
@media (hover: hover) and (pointer: fine) {
  .trilho:not(.arrastando) .banner:hover .arte-img { filter: brightness(1.08) saturate(1.08); }
}
@media (prefers-reduced-motion: reduce) { .arte-img { transition: none; } }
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
  .trilho { transition: none; }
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

.acoes { justify-self: start; pointer-events: auto; }
/* no banner, os botões redondos crescem: 44px no computador, 36px no celular */
.acoes .botao-redondo { width: 44px; height: 44px; box-shadow: 0 4px 14px rgba(0, 0, 0, 0.4); }
.acoes .botao-redondo :deep(svg),
.acoes .botao-redondo > svg { width: 20px; height: 20px; }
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
.dublagem {
  padding: 4px 8px; border: 1px solid rgba(var(--gold-rgb), 0.55); background: rgba(20, 16, 10, 0.55); color: var(--gold);
  font-size: 11px; font-weight: 800; letter-spacing: 0.06em; text-transform: uppercase;
}
.dublagem svg { width: 14px; height: 14px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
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

/* ─── tela cheia: o banner do topo da Início ─────────────────────────────── */
/* de ponta a ponta da tela (o body corta o que passa: overflow-x: clip); texto e controles
   alinham com o container do conteúdo da Início (--largura-conteudo) */
.tela-cheia {
  --banner-margem: max(var(--margem-lateral), calc((100vw - var(--largura-conteudo)) / 2));
  width: 100vw;
  margin-left: calc(50% - 50vw);
}
.tela-cheia .trilho,
.tela-cheia .banner.esqueleto { border-radius: 0; }
.tela-cheia .banner {
  aspect-ratio: auto;
  height: clamp(480px, 82vh, 760px);
  background: transparent;
}
.tela-cheia .banner.esqueleto { background: linear-gradient(to bottom, var(--ink-2) 40%, transparent); }
/*
 * Passagem para o resto da Início: a cena (e o véu) somem aos poucos na parte de baixo, mostrando
 * o fundo de verdade da página (feixe de luz e grão do App.vue) — pintar até a cor --ink deixava
 * uma linha, porque o fundo da página não é uma cor lisa. O texto e os botões não entram na máscara.
 */
.tela-cheia .arte,
.tela-cheia .veu {
  -webkit-mask-image: linear-gradient(to bottom, #000 0%, #000 52%, rgba(0, 0, 0, 0.55) 78%, transparent 100%);
  mask-image: linear-gradient(to bottom, #000 0%, #000 52%, rgba(0, 0, 0, 0.55) 78%, transparent 100%);
}
/* em cima, escurece para o menu ler; à esquerda e embaixo, para o texto */
.tela-cheia .veu {
  background:
    linear-gradient(to top, rgba(20, 16, 10, 0.7) 0%, rgba(20, 16, 10, 0.4) 30%, rgba(20, 16, 10, 0) 60%),
    linear-gradient(to bottom, rgba(20, 16, 10, 0.6) 0%, rgba(20, 16, 10, 0) 24%),
    linear-gradient(to right, rgba(20, 16, 10, 0.8) 0%, rgba(20, 16, 10, 0) 60%);
}
.tela-cheia .texto { max-width: none; padding: 0 var(--banner-margem) 64px; }
.tela-cheia .texto > * { max-width: 640px; }
.rotulo-banner { color: var(--gold); font-size: 12px; font-weight: 800; letter-spacing: 0.14em; text-transform: uppercase; }
.tela-cheia .titulo { font-size: clamp(32px, 5.2vw, 64px); }
/* logo no lugar do nome: alinhada à esquerda e embaixo, do tamanho de um título de duas linhas */
.titulo.com-logo { line-height: 0; }
.logo-banner {
  display: block;
  max-width: min(100%, 440px);
  max-height: 128px;
  object-fit: contain;
  object-position: left bottom;
  filter: drop-shadow(0 2px 16px rgba(0, 0, 0, 0.5));
  animation: surgir-logo 0.35s ease both;
}
@keyframes surgir-logo { from { opacity: 0; } }
@media (prefers-reduced-motion: reduce) { .logo-banner { animation: none; } }
.tela-cheia .sinopse { -webkit-line-clamp: 3; font-size: 16px; color: rgba(244, 237, 224, 0.82); }
/* bolinhas: embaixo à direita, na altura do fim do texto (o padding de baixo do .texto) */
.tela-cheia .controles {
  position: absolute;
  inset: auto var(--banner-margem) 64px auto;
  z-index: 2;
}
/* setas: nas laterais da tela, no meio da altura */
.seta-lado {
  position: absolute;
  top: 50%;
  z-index: 2;
  width: 48px;
  height: 48px;
  translate: 0 -50%;
  border: 1px solid rgba(244, 237, 224, 0.14);
}
.seta-lado.esquerda { left: 16px; }
.seta-lado.direita { right: 16px; }
.seta-lado :deep(svg), .seta-lado > svg { width: 20px; height: 20px; }
/* com mouse: as setas só aparecem com ele em cima (ou com o foco do teclado nelas) */
@media (hover: hover) and (pointer: fine) {
  .tela-cheia .seta-lado {
    opacity: 0;
    pointer-events: none;
    transition: opacity 0.25s ease;
  }
  .tela-cheia:hover .seta-lado,
  .tela-cheia .seta-lado:focus-visible {
    opacity: 1;
    pointer-events: auto;
  }
}
/* no toque não há "em cima": as setas somem (o dedo passa os títulos) */
@media (hover: none), (pointer: coarse) {
  .seta-lado { display: none; }
}

@media (max-width: 900px) {
  .banner { aspect-ratio: 16 / 9; }
  .texto { max-width: none; }
  .sinopse { display: none; } /* numa tela estreita o título e o onde assistir dizem mais */
}
@media (max-width: 900px) {
  .tela-cheia .banner { height: 72vh; min-height: 440px; }
  /* tela estreita: o texto vai quase até a borda — as bolinhas ficam abaixo dele, não ao lado */
  .tela-cheia .texto { padding-bottom: 80px; }
  .tela-cheia .controles { bottom: 40px; }
  .tela-cheia .sinopse { display: -webkit-box; -webkit-line-clamp: 2; font-size: 14px; }
}
@media (max-width: 560px) {
  .banner { aspect-ratio: 4 / 3; }
  /* celular: o dedo passa os títulos (sem setas) */
  .tela-cheia .banner { height: 76vh; height: 76svh; min-height: 440px; max-height: 680px; }
  .logo-banner { max-width: min(100%, 280px); max-height: 80px; }
  .acoes .botao-redondo { width: 36px; height: 36px; }
  .acoes .botao-redondo :deep(svg),
  .acoes .botao-redondo > svg { width: 17px; height: 17px; }
  .onde-logo { width: 24px; height: 24px; }
}
</style>
