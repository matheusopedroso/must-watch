<script setup>
/*
 * Sugestões da Início no formato BANNER: um título por vez, numa cena larga com o texto por cima.
 * Com `tela-cheia` (o padrão da Início: as Sugestões fixas no topo), a cena vai de ponta a ponta
 * da tela e sobe por baixo do menu; o texto alinha com o container do conteúdo (--largura-conteudo).
 * Limpo, de cima para baixo: o rótulo, o nome (ou a logo), UMA linha de dados (classificação, ano,
 * tipo, gênero, a nota ★ e os logos de onde assistir), a sinopse e, por último, as ações. Os
 * controles são os tracinhos finos embaixo à direita e, no computador, as setas dos lados deles,
 * que só aparecem com o mouse no banner (o dedo, o arrasto, o teclado e o tracinho também passam).
 * Os títulos ficam empilhados e trocam por fade; o dedo, o mouse e o touchpad passam um por gesto
 * (composables/useGestoSlides.js). A outra forma é o CarrosselEscolhas (cartões de pôster);
 * quem escolhe é a pessoa, em Perfil → Aparência → "Sugestões para você".
 *
 * Os dois componentes têm o MESMO contrato com a Início (props, @ja-vi e o que é exposto),
 * então a HomeView só troca um pelo outro — nada mais muda lá.
 *
 * A cena é a versão sem texto (images.backdrops), que vem da mesma consulta já feita para o
 * pôster limpo do carrossel: nenhuma consulta a mais que o outro formato (extrasDoCarrossel,
 * em services/tmdb/relacionados.js). Sem cena sem texto, usa o backdrop padrão do título; sem
 * nenhum backdrop, o pôster aparece inteiro no meio, com uma cópia desfocada preenchendo os
 * lados — o banner nunca fica com buraco preto. Na tela cheia, a mesma cena (pequena) vira a cor
 * ambiente da Início (AmbienteCena.vue).
 *
 * Celular (tela cheia, em pé): a cena larga, ampliada para cobrir a altura, mostrava só o meio
 * dela (~30%). Lá entra o pôster SEM TEXTO, que já tem o formato da tela — o mesmo do carrossel e
 * da mesma consulta, então não custa nada a mais. O <picture> deixa o navegador baixar só um dos
 * dois (MEDIA_CELULAR). Título sem pôster sem texto: fica a cena.
 */
import IconeApp from '@/components/IconeApp.vue'
import AmbienteCena from '@/components/AmbienteCena.vue'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { imagem, imagemFundo, srcsetBanner, srcsetFundo, srcsetPosterBanner } from '@/services/tmdb/imagens'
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
import { usePassarSozinho } from '@/composables/usePassarSozinho'
import { useGestoSlides } from '@/composables/useGestoSlides'
import { INTERVALO_SUGESTOES } from '@/utils/aparencia'
import { useRotuloDublagem } from '@/composables/useRedublagens'
import SeloClassificacao from '@/components/SeloClassificacao.vue'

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
// a linha de dados do banner: "2019 · Filme · Animação" e a nota do TMDB (com votos o bastante, como nos cartões)
const dadosDe = (m) => infoDe(m).replaceAll(' • ', ' · ')
const notaDe = (m) => (m?.nota && m.votos >= 20 ? m.nota.toFixed(1) : null)

/* cena sem texto + classificação: a mesma consulta (em cache) que o carrossel já usa */
/*
 * A arte de cada título só entra quando a consulta dele volta (tentou): antes, entrava a provisória
 * (a cena da lista; no celular, a cena no lugar do pôster) e, quando a consulta voltava, a certa —
 * as duas baixadas, a provisória à toa (a original, de centenas de KB, por título). Guardadas no
 * aparelho na semana (as mesmas do carrossel): voltando à Início, já estão aqui. Rede lenta: depois
 * de ESPERA_MAX, entra a que tiver.
 */
const { extras, tentou, carregarExtras, garantirExtra, definirExtra } = useArtesDasEscolhas({ noAparelho: true })
const esperouDemais = ref(false)
let relogioArte = 0
watch(chavesDe, () => {
  carregarExtras(props.midias)
  clearTimeout(relogioArte)
  esperouDemais.value = false
  relogioArte = setTimeout(() => { esperouDemais.value = true }, ESPERA_MAX)
}, { immediate: true })
onBeforeUnmount(() => clearTimeout(relogioArte))
const artePronta = (m) => tentou(m) || esperouDemais.value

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
/* o pôster sem texto do celular (só na tela cheia: o banner de 4:3 é largo) */
const MEDIA_CELULAR = '(max-width: 560px)'
const posterCelularDe = (m) => (props.telaCheia ? extras.value[m?.chave]?.poster || null : null)
const ehCelular = () => typeof window !== 'undefined' && window.matchMedia?.(MEDIA_CELULAR).matches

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
 * Troca por fade: os títulos ficam empilhados e só o da `posicao` aparece. As setas, as bolinhas,
 * o teclado, o "passar sozinho" e o gesto (dedo, mouse e touchpad: composables/useGestoSlides.js)
 * mudam a posição; do último volta ao primeiro (e vice-versa) sem nada atravessar a tela.
 */
function irPara(i) {
  if (!n.value) return
  posicao.value = ((i % n.value) + n.value) % n.value
}
const anterior = () => irPara(posicao.value - 1)
const proximo = () => irPara(posicao.value + 1)

/* sorteio novo volta para o primeiro; trocar um cartão ("Já vi") deixa onde está */
watch(chavesDe, (agora, antes) => {
  if (umaTroca(agora, antes)) return
  posicao.value = 0
  carregadas.value = new Set()
  marcarCarregadas()
})

function aoTeclar(e) {
  if (e.key === 'ArrowRight') { e.preventDefault(); proximo() }
  else if (e.key === 'ArrowLeft') { e.preventDefault(); anterior() }
}

/* setas, Home e End nas bolinhas: trocam o slide e o foco vai junto (a aba nova) */
const bolinhasRef = ref(null)
function teclaNasBolinhas(e) {
  const destinos = { ArrowRight: posicao.value + 1, ArrowLeft: posicao.value - 1, Home: 0, End: n.value - 1 }
  if (!(e.key in destinos)) return
  e.preventDefault()
  e.stopPropagation()
  irPara(destinos[e.key])
  nextTick(() => bolinhasRef.value?.querySelectorAll('[role="tab"]')?.[posicao.value]?.focus())
}

const gesto = useGestoSlides({
  aoPassar: (direcao) => irPara(posicao.value + direcao),
  aoComecar: () => pausar('arrasto'),
  aoTerminar: () => retomar('arrasto'),
})
function abrir(m) {
  if (gesto.cliqueLiberado()) ui.abrirDetalhes(m)
}

/*
 * Empilhadas, todas as cenas estão "na tela": sem isto o navegador baixaria as 8 de uma vez.
 * Só a atual e as vizinhas ganham a imagem; as outras entram conforme a pessoa passa (e ficam).
 * As vizinhas só depois que a primeira chegou (pronta): na abertura, a imagem à vista não divide
 * a rede com as duas do lado (cada uma, a original da cena).
 */
const pronta = ref(false)
const carregadas = ref(new Set())
function marcarCarregadas() {
  if (!n.value) return
  const novas = new Set(carregadas.value)
  const lugares = pronta.value ? [posicao.value - 1, posicao.value, posicao.value + 1] : [posicao.value]
  for (const i of lugares) novas.add(((i % n.value) + n.value) % n.value)
  if (novas.size !== carregadas.value.size) carregadas.value = novas
}
watch([posicao, n, pronta], marcarCarregadas, { immediate: true })
const carregada = (i) => carregadas.value.has(i) && artePronta(props.midias[i])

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
const avisarPronto = () => { if (!pronta.value) { pronta.value = true; ui.inicioPronto = true } }
watch([atual, extras, esperouDemais], async () => {
  const m = atual.value
  // tela cheia: o navegador escolhe o tamanho pelo srcset; quem avisa é o load da 1ª cena (@load),
  // senão a mesma cena seria baixada duas vezes (a de 1280 aqui e a do srcset lá)
  if (pronta.value || !m || !artePronta(m) || (props.telaCheia && cenaDe(m))) return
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
  // no celular a arte é o pôster sem texto (quando tem); senão, a cena
  if (props.telaCheia && extra?.poster && ehCelular()) {
    await baixarImagem(imagem(extra.poster, 'g'), ESPERA_MAX)
    return
  }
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
    <!-- tela cheia: a cena do título da vez tinge a Início inteira e troca junto com ele -->
    <AmbienteCena v-if="telaCheia" :cena="carregando ? null : cenaDe(atual)" />
    <div v-if="carregando || !atual" class="banner esqueleto" aria-hidden="true" />

    <!-- um slide por título, empilhados: só o atual aparece (fade); gesto, setas e bolinhas trocam -->
    <div
      v-else
      class="slides"
      :class="{ arrastando: gesto.arrastando.value }"
      role="region"
      aria-roledescription="carrossel"
      aria-label="Sugestões para você"
      tabindex="0"
      v-on="gesto.eventos"
      @keydown="aoTeclar"
    >
      <div
        v-for="(m, i) in midias"
        :key="m.chave"
        class="banner overflow-hidden"
        :class="{ ativo: i === posicao, trocando: m.chave === trocando, 'radius-default': !telaCheia }"
        role="group"
        aria-roledescription="slide"
        :aria-label="`${m.emCartaz ? 'Lançamento nos cinemas' : 'Sugestão'} ${i + 1} de ${n}: ${m.titulo}`"
        :aria-busy="m.chave === trocando"
        :inert="i !== posicao"
      >
        <div class="arte" :class="{ 'sem-cena': semCena(m), 'com-poster-celular': posterCelularDe(m) }" aria-hidden="true">
          <img v-if="semCena(m) && carregada(i)" class="arte-desfoque" :src="imagem(m.poster, 'c')" alt="" :loading="i === 0 ? 'eager' : 'lazy'" />
          <!-- celular: o pôster sem texto; o resto: a cena (o navegador baixa só um) -->
          <picture v-if="arteDe(m) && carregada(i)">
            <source v-if="posterCelularDe(m)" :media="MEDIA_CELULAR" :srcset="srcsetPosterBanner(posterCelularDe(m))" sizes="100vw" />
            <img
              class="arte-img"
              :src="semCena(m) ? imagem(m.poster, 'g') : imagemFundo(arteDe(m))"
              :srcset="semCena(m) ? undefined : telaCheia ? srcsetBanner(arteDe(m)) : srcsetFundo(arteDe(m))"
              :sizes="telaCheia ? SIZES_TELA_CHEIA : '(max-width: 1680px) 100vw, 1552px'"
              alt=""
              :loading="i === 0 ? 'eager' : 'lazy'"
              :fetchpriority="telaCheia && i === 0 ? 'high' : undefined"
              @load="i === 0 && avisarPronto()"
            />
          </picture>
        </div>
        <div class="veu" aria-hidden="true" />

        <!-- a área clicável é só a arte: os botões em cima continuam clicáveis -->
        <button class="abrir" type="button" :aria-label="`Abrir ${m.titulo}`" @click="abrir(m)" />

        <div class="texto d-grid gap-sx p-md">
          <!-- o h1 da Início fica na SugestoesDaInicio (só para leitor de tela); aqui é o rótulo à vista -->
          <span v-if="telaCheia" class="rotulo-banner" aria-hidden="true">{{ m.emCartaz ? 'Lançamento' : 'Sugestões para você' }}</span>
          <!-- os maiores lançamentos nos cinemas abrem o banner (utils/lancamentos.js) -->
          <span v-if="m.emCartaz" class="selo radius-pilula">Nos cinemas</span>
          <span v-else-if="novidade(m)" class="selo radius-pilula">Novidade</span>
          <strong class="titulo" :class="{ 'com-logo': logoDe(m) }">
            <img v-if="logoDe(m)" class="logo-banner" :src="imagem(logoDe(m), 'g')" :alt="m.titulo" @error="logoFalhou(m)" />
            <template v-else>{{ m.titulo }}</template>
          </strong>
          <!-- uma linha só de dados: classificação, ano · tipo · gênero, a nota, a dublagem e onde assistir -->
          <span class="info d-flex align-center gap-sx flex-wrap">
            <SeloClassificacao v-if="classificacaoDe(m)" :codigo="classificacaoDe(m)" />
            <span>{{ dadosDe(m) }}<template v-if="notaDe(m)"> · <span class="nota">★ {{ notaDe(m) }}</span></template></span>
            <!-- "Dublado" (foco na dublagem) ou "2 dublagens" (para todos): o mesmo selo dos cartões -->
            <span v-if="dublagemDe(m)" class="dublagem d-inline-flex align-center"><IconeApp nome="microfone" />{{ dublagemDe(m) }}</span>
            <img
              v-for="p in ondeDe(m)?.lista || []"
              :key="p.id"
              class="logo-servico pequeno"
              :src="imagem(p.logo, 'p')"
              :alt="nomeProvedor(p)"
              :title="nomeProvedor(p)"
              loading="lazy"
            />
          </span>
          <p v-if="m.sinopse" class="sinopse">{{ m.sinopse }}</p>
          <!-- as ações por último, numa linha (o texto não recebe clique; elas sim) -->
          <div class="acoes d-flex align-center gap-sx m-t-sx">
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
        </div>
      </div>
    </div>

    <!-- embaixo do banner; na tela cheia, dentro da cena, embaixo à direita: os tracinhos e, no
         computador, as setas dos lados deles, que só aparecem com o mouse no banner (no toque, não existem) -->
    <div v-if="n > 1" class="controles d-flex align-center gap-default" :class="{ 'justify-center m-t-sx': !telaCheia }">
    <button v-if="telaCheia" class="botao-redondo seta-lado" type="button" aria-label="Sugestão anterior" @click="anterior"><IconeApp nome="seta-esquerda" /></button>
    <!-- abas no padrão do teclado: só a atual entra no Tab; as setas andam entre elas (e trocam o slide) -->
    <div v-if="n > 1" ref="bolinhasRef" class="bolinhas d-flex align-center gap-sx" role="tablist" aria-label="Sugestões" @keydown="teclaNasBolinhas">
      <button
        v-for="(m, i) in midias"
        :key="m.chave"
        class="bolinha radius-pilula"
        :class="{ ativa: i === posicao }"
        type="button"
        role="tab"
        :tabindex="i === posicao ? 0 : -1"
        :aria-selected="i === posicao"
        :aria-label="m.titulo"
        @click="irPara(i)"
      />
    </div>
    <button v-if="telaCheia" class="botao-redondo seta-lado" type="button" aria-label="Próxima sugestão" @click="proximo"><IconeApp nome="seta-direita" /></button>
    </div>
  </div>
</template>

<style scoped>
.banner-palco { position: relative; }
/* slides empilhados na mesma célula da grade: só o .ativo aparece, os outros somem (fade) */
.slides {
  display: grid;
  border-radius: var(--raio);
  touch-action: pan-y; /* dedo na vertical rola a página; na horizontal, passa o título */
}
.slides > .banner { grid-area: 1 / 1; transition: opacity 0.7s ease; }
.slides > .banner:not(.ativo) { opacity: 0; }
.slides > .banner.ativo { z-index: 1; }
.slides:focus-visible { outline: 2px solid var(--gold); outline-offset: 4px; }
@media (hover: hover) and (pointer: fine) { .slides { cursor: grab; } }
/* puxando com o mouse: nada é selecionado */
.slides.arrastando { cursor: grabbing; user-select: none; }
.slides.arrastando .abrir { cursor: grabbing; }
.banner {
  position: relative;
  width: 100%;
  /* desktop: panorâmico; o texto cabe ao lado da imagem. Telas menores vão ficando mais
     altas, senão sobra faixa de imagem e falta espaço para o título e a sinopse. */
  aspect-ratio: 21 / 9;
  background: var(--ink-2);
  isolation: isolate;
}
.banner.esqueleto { border-radius: var(--raio); }
.banner.trocando { opacity: 0.55; transition: opacity 0.2s; }
.banner .arte-img { -webkit-user-drag: none; }

.arte {
  position: absolute;
  inset: 0;
}
.arte picture { display: contents; }
.arte-img { width: 100%; height: 100%; object-fit: cover; display: block; transition: filter 0.8s ease; }
/* passar o mouse: a cena clareia e ganha um pouco de cor, devagar (sem zoom) */
@media (hover: hover) and (pointer: fine) {
  .slides:not(.arrastando) .banner:hover .arte-img { filter: brightness(1.08) saturate(1.08); }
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
  .slides > .banner { transition: none; }
}

/* escuro embaixo e à esquerda, para o texto ler sobre qualquer cena */
.veu {
  position: absolute;
  inset: 0;
  background:
    linear-gradient(to top, rgba(var(--veu-rgb), 0.9) 0%, rgba(var(--veu-rgb), 0.45) 36%, rgba(var(--veu-rgb), 0) 64%),
    linear-gradient(to right, rgba(var(--veu-rgb), 0.72) 0%, rgba(var(--veu-rgb), 0) 52%);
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
.acoes .botao-redondo {
  width: 44px;
  height: 44px;
  /* borda fina e fundo mais escuro: sobre arte clara, o círculo sumia e sobrava só o ícone */
  border: 1px solid rgba(var(--cream-rgb), 0.16);
  background: rgba(var(--ink-rgb), 0.72);
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.4);
}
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
  font-size: 0.75rem;
  font-weight: 800;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}
.titulo {
  font-family: var(--display);
  font-size: clamp(1.5rem, 3.4vw, 2.5rem);
  line-height: 1.05;
  text-shadow: 0 2px 16px rgba(0, 0, 0, 0.6);
}
.info { color: rgba(var(--cream-rgb), 0.86); font-size: 0.875rem; font-weight: 500; text-shadow: 0 1px 8px rgba(0, 0, 0, 0.5); }
.info .nota { color: var(--cream); font-weight: 700; }
/* a dublagem é mais um dado da linha (dourado, sem a pílula em caixa alta, que gritava no meio dela) */
.dublagem { gap: 4px; color: var(--gold); font-weight: 700; }
.dublagem svg { width: 14px; height: 14px; }
.sinopse {
  margin: 0;
  color: var(--muted);
  font-size: 0.875rem;
  line-height: 1.45;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

/*
 * Os tracinhos: o botão é transparente e tem 24 px de altura (o alvo de toque); o traço fino de 2 px
 * é o ::before, no meio. O atual é mais comprido e claro. O anel do teclado contorna o traço.
 */
.bolinha {
  position: relative;
  width: 16px;
  height: 24px;
  border: 0;
  padding: 0;
  background: none;
  cursor: pointer;
  transition: width 0.18s;
}
.bolinha::before {
  content: '';
  position: absolute;
  inset: 11px 0;
  border-radius: var(--raio-pilula);
  background: rgba(var(--cream-rgb), 0.28);
  transition: background 0.18s;
}
.bolinha:hover::before { background: rgba(var(--cream-rgb), 0.4); }
.bolinha.ativa { width: 32px; }
.bolinha.ativa::before { background: var(--cream); }
.bolinha:focus-visible { outline: none !important; }
.bolinha:focus-visible::before { outline: 2px solid var(--gold); outline-offset: 2px; }

/* ─── tela cheia: o banner do topo da Início ─────────────────────────────── */
/* de ponta a ponta da tela (o body corta o que passa: overflow-x: clip); texto e controles
   alinham com o container do conteúdo da Início (--largura-conteudo) */
.tela-cheia {
  --banner-margem: max(var(--margem-lateral), calc((100vw - var(--largura-conteudo)) / 2));
  width: 100vw;
  margin-left: calc(50% - 50vw);
}
.tela-cheia .slides,
.tela-cheia .banner.esqueleto { border-radius: 0; }
.tela-cheia .banner {
  aspect-ratio: auto;
  height: clamp(480px, 82vh, 760px);
  background: transparent;
}
.tela-cheia .banner.esqueleto { background: linear-gradient(to bottom, var(--ink-2) 40%, transparent); }
/*
 * Passagem para o resto da Início: a cena (e o véu) somem aos poucos na parte de baixo, mostrando
 * o fundo de verdade da página (a cor da cena e o grão do App.vue) — pintar até a cor --ink deixava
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
    linear-gradient(to top, rgba(var(--ink-rgb), 0.7) 0%, rgba(var(--ink-rgb), 0.4) 30%, rgba(var(--ink-rgb), 0) 60%),
    linear-gradient(to bottom, rgba(var(--ink-rgb), 0.6) 0%, rgba(var(--ink-rgb), 0) 24%),
    linear-gradient(to right, rgba(var(--ink-rgb), 0.8) 0%, rgba(var(--ink-rgb), 0) 60%);
}
/* embaixo, o espaço do banner + o pedaço em que a primeira faixa da Início entra (--subida-banner, HomeView.vue) */
.tela-cheia .texto { max-width: none; padding: 0 var(--banner-margem) calc(64px + var(--subida-banner, 0px)); }
.tela-cheia .texto > * { max-width: 640px; }
.rotulo-banner { color: var(--gold); font-size: 0.75rem; font-weight: 800; letter-spacing: 0.14em; text-transform: uppercase; }
.tela-cheia .titulo { font-size: clamp(2rem, 5.2vw, 4rem); }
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
.tela-cheia .sinopse { -webkit-line-clamp: 3; font-size: 1rem; color: rgba(var(--cream-rgb), 0.82); }
/* bolinhas: embaixo à direita, na altura do fim do texto (o padding de baixo do .texto) */
.tela-cheia .controles {
  position: absolute;
  inset: auto var(--banner-margem) calc(64px + var(--subida-banner, 0px)) auto;
  z-index: 2;
}

/* setas: dos lados dos tracinhos (.controles); com mouse, só com ele no banner ou o foco do teclado nelas */
.seta-lado {
  flex: 0 0 auto;
  width: 40px;
  height: 40px;
  border: 1px solid rgba(var(--cream-rgb), 0.14);
}
.seta-lado :deep(svg), .seta-lado > svg { width: 18px; height: 18px; }
@media (hover: hover) and (pointer: fine) {
  .tela-cheia .seta-lado { opacity: 0; pointer-events: none; transition: opacity 0.25s ease; }
  .tela-cheia:hover .seta-lado,
  .tela-cheia .seta-lado:focus-visible { opacity: 1; pointer-events: auto; }
}
/* no toque não há "em cima": as setas não existem (o dedo passa os títulos) */
@media (hover: none), (pointer: coarse) {
  .seta-lado { display: none; }
}
@media (prefers-reduced-motion: reduce) { .tela-cheia .seta-lado { transition: none; } }

@media (max-width: 900px) {
  .banner { aspect-ratio: 16 / 9; }
  .texto { max-width: none; }
  .sinopse { display: none; } /* numa tela estreita o título e o onde assistir dizem mais */
}
@media (max-width: 900px) {
  .tela-cheia .banner { height: 72vh; min-height: 440px; }
  /* tela estreita: o texto vai quase até a borda — as bolinhas ficam abaixo dele, não ao lado */
  .tela-cheia .texto { padding-bottom: calc(80px + var(--subida-banner, 0px)); }
  .tela-cheia .controles { bottom: calc(40px + var(--subida-banner, 0px)); }
  .tela-cheia .sinopse { display: -webkit-box; -webkit-line-clamp: 2; font-size: 0.875rem; }
}
@media (max-width: 560px) {
  .banner { aspect-ratio: 4 / 3; }
  /* celular: o dedo passa os títulos (sem setas) */
  .tela-cheia .banner { height: 76vh; height: 76svh; min-height: 440px; max-height: 680px; }
  /* o pôster sem texto cobre a tela em pé (mesmo o título sem cena, que ficaria no meio, borrado dos lados) */
  .tela-cheia .arte.com-poster-celular .arte-img { object-fit: cover; object-position: center top; }
  .tela-cheia .arte.com-poster-celular .arte-desfoque { display: none; }
  .logo-banner { max-width: min(100%, 280px); max-height: 80px; }
  .acoes .botao-redondo { width: 36px; height: 36px; }
  .acoes .botao-redondo :deep(svg),
  .acoes .botao-redondo > svg { width: 17px; height: 17px; }
  /* as bolinhas no meio, embaixo do texto (no canto direito ficavam soltas na tela estreita) */
  .tela-cheia .controles { left: 0; right: 0; display: flex; justify-content: center; }
}
</style>
