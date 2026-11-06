<script setup>
import { computed, ref } from 'vue'
import { useIntersectionObserver } from '@vueuse/core'
import { useSegurarParaAcoes } from '@/composables/useSegurarParaAcoes'
import BotaoQueroVer from './BotaoQueroVer.vue'
import IconeApp from './IconeApp.vue'
import NotaEstrela from './NotaEstrela.vue'
import BotaoLista from './BotaoLista.vue'
import BotaoVisto from './BotaoVisto.vue'
import MarcaDublagem from './MarcaDublagem.vue'
import { imagem, imagemFundo, srcsetCena, srcsetPoster } from '@/services/tmdb/imagens'
import { useUiStore } from '@/stores/ui'
import { useConfigStore } from '@/stores/config'
import { useHistoricoStore } from '@/stores/historico'
import { useListasStore } from '@/stores/listas'
import { mostraNoCartao } from '@/utils/aparencia'
import { useMarcaDublagemAdmin, useSeloDublado } from '@/composables/useObrasDubladas'
import { useSeloRedublagem } from '@/composables/useRedublagens'

const props = defineProps({
  midia: { type: Object, required: true },
  /*
   * "o pôster já diz o nome", então o cartão dispensa o título embaixo. Vale só para PÔSTER:
   * uma cena é um quadro do filme, sem nome nenhum escrito nela — nas faixas em cena o nome
   * volta mesmo com `soPoster`, senão a faixa vira adivinhação.
   */
  soPoster: { type: Boolean, default: false },
  /*
   * Quanto da tela este cartão ocupa, para o navegador escolher a versão da imagem. O padrão
   * é o dos trilhos de detalhe (210 px fixos, 150 no celular — TrilhoComSetas.vue); a grade
   * manda o seu, que muda com o tamanho escolhido em Aparência (GradeMidias.vue).
   */
  sizes: { type: String, default: '(max-width: 560px) 150px, 210px' },
  /*
   * O formato da FAIXA/GRADE inteira ('poster' | 'cena'), decidido por quem contém os cartões
   * (useFaixaCartoes.js). Sem ele, o cartão decide sozinho — e aí basta um título sem cena
   * para a linha ficar com a altura de um pôster e os deitados sobrarem com um buraco embaixo.
   */
  formato: { type: String, default: null },
  /*
   * Numa lista sua (views/ListaDetalheView.vue): no canto de baixo, no lugar do botão de listas,
   * um × que tira o título desta lista (emite `remover`; quem chama oferece o "Desfazer").
   */
  removivel: { type: Boolean, default: false },
  // a posição na lista numerada (importada com "1.", "2."… ou a coluna Position do IMDb): "#1" antes do nome
  posicao: { type: Number, default: null },
  /*
   * O status para quem olha (utils/statusTitulo.js → { id, fracao }): a moldura colorida em volta
   * do pôster — inteira, ou preenchida no sentido do relógio até onde a série foi (fracao). Só nas
   * telas que mandam (GradeMidias statusDe).
   */
  status: { type: Object, default: null },
  // a sua nota (1–5): no Perfil → Filmes / Séries, vai no selo no lugar da do IMDb
  minhaNota: { type: Number, default: null },
  // numa lista sua: o título sai do catálogo em breve → { texto: 'Até sexta', info: 'Netflix' }
  saida: { type: Object, default: null },
  // sem o coração (Quero ver): as faixas do Perfil, que são do que você já viu ou está vendo
  semQueroVer: { type: Boolean, default: false },
})
const emit = defineEmits(['remover'])
const ui = useUiStore()
const config = useConfigStore()

/*
 * Formato do cartão (Perfil → Aparência): pôster 2:3 ou cena 16:9.
 * Quem manda é a faixa, pela prop `formato`; sem ela (cartão solto), decide sozinho.
 * Numa faixa de cena, o título que não tem cena mostra o pôster INTEIRO dentro do quadro
 * 16:9 (sem cortar), como na faixa da Início — o quadro continua do tamanho dos outros.
 */
const emCena = computed(() => (props.formato
  ? props.formato === 'cena'
  : config.aparencia?.cartao === 'cena' && Boolean(props.midia.fundo)))
const semCena = computed(() => emCena.value && !props.midia.fundo)
const arte = computed(() => (emCena.value ? (props.midia.fundo || props.midia.poster) : props.midia.poster))

// Só define o src quando o cartão realmente chega à viewport.
// Isso evita que dezenas de pôsteres abaixo da dobra sejam baixados durante a abertura da tela.
const cartao = ref(null)
const imagemCarregada = ref(false)

useIntersectionObserver(
  cartao,
  ([entrada]) => {
    if (!entrada?.isIntersecting) return
    imagemCarregada.value = true
  },
  { rootMargin: '0px' },
)

/*
 * Cartão limpo: as ações (Quero ver, lista, visto e o "D") não ficam o tempo todo em cima do pôster.
 * No computador, aparecem ao passar o mouse (ou com o teclado). No celular, só o Quero ver fica à
 * vista; segurar o cartão mostra o resto (composables/useSegurarParaAcoes.js). A nota, o microfone
 * de dublado, a moldura do status e o × das listas ficam. Estilo: assets/components/_acoes-cartao.scss.
 */
const { aberta, engolirClique } = useSegurarParaAcoes(cartao, { ativo: () => mostra('acoes') })
function abrir() {
  if (engolirClique()) return
  ui.abrirDetalhes(props.midia)
}

/* o que aparece no cartão: Perfil → Aparência (utils/aparencia.js) */
const mostra = (campo) => mostraNoCartao(config.aparencia, campo)

/*
 * O coração (Quero ver) não faz sentido no que você já viu: some. Se o título ainda está no Quero
 * ver (marcado antes de ver), o coração fica, para dar para tirar.
 */
const historico = useHistoricoStore()
const listas = useListasStore()
const mostraQueroVer = computed(() => mostra('acoes') && !props.semQueroVer
  && (!historico.jaAssistiu(props.midia.chave) || listas.estaEmQueroVer(props.midia.chave)))

// nota só aparece com votos suficientes para significar alguma coisa
const nota = computed(() => (mostra('nota') && props.midia.nota && props.midia.votos >= 20
  ? props.midia.nota.toFixed(1)
  : null))
// foco na dublagem: "Dublado" nos títulos com voz cadastrada no app (composables/useObrasDubladas.js)
// admin: o "D" ao lado do Visto em todo título com dublagem cadastrada (no lugar do selo, se houver)
const marcaAdmin = useMarcaDublagemAdmin(() => props.midia)
const selo = useSeloDublado(() => props.midia)
// mais de uma dublagem (para todos): também ganha o microfone; o número só na dica
const redublagem = useSeloRedublagem(() => props.midia)
const dublado = computed(() => Boolean(selo.value || redublagem.value) && !marcaAdmin.value)
const temSelo = computed(() => Boolean(props.saida) || Boolean(props.minhaNota) || Boolean(nota.value) || dublado.value || (mostra('tipo') && props.midia.tipo === 'serie'))

/* o nome embaixo: sempre, menos quando o pôster já o mostra (ver `soPoster`) */
const mostraNome = computed(() => !props.soPoster || emCena.value)
</script>

<template>
  <article ref="cartao" v-pre-carregar="midia" class="cartao cartao-vivo pressionavel" :class="{ 'tem-acoes': mostra('acoes'), 'acoes-abertas': aberta }" :aria-label="mostraNome ? undefined : midia.titulo" @click="abrir">
    <div class="poster-wrap capa-viva">
      <img v-surgir
        v-if="arte"
        draggable="false"
        class="poster"
        :class="{ cena: emCena, 'sem-cena': semCena }"
        :src="imagemCarregada ? (emCena && !semCena ? imagemFundo(arte) : imagem(arte, 'c')) : undefined"
        :srcset="imagemCarregada ? (emCena && !semCena ? srcsetCena(arte) : srcsetPoster(arte)) : undefined"
        :sizes="sizes"
        :alt="emCena && !semCena ? `Cena de ${midia.titulo}` : `Pôster de ${midia.titulo}`"
        loading="lazy"
      />
      <div v-else class="poster vazio">sem pôster</div>

      <template v-if="mostra('acoes')">
        <BotaoQueroVer v-if="mostraQueroVer" :midia="midia" class="canto-sup acao-cartao" />
        <BotaoLista v-if="!removivel" :midia="midia" class="canto-inf acao-cartao extra" />
      </template>
      <button
        v-if="removivel" class="botao-redondo remover canto-inf" type="button"
        :aria-label="`Tirar ${midia.titulo} desta lista`" title="Tirar desta lista" @click.stop="emit('remover', midia)"
      >
        <IconeApp nome="fechar" />
      </button>
      <div v-if="mostra('acoes') || marcaAdmin" class="canto-inf-esq acao-cartao extra d-flex gap-sx">
        <BotaoVisto v-if="mostra('acoes')" :midia="midia" />
        <MarcaDublagem v-if="marcaAdmin" />
      </div>
      <span
        v-if="status"
        class="moldura-status"
        :style="{ '--cor-status': `var(--status-${status.id})`, '--fracao': status.fracao ?? 1 }"
        aria-hidden="true"
      />
      <div v-if="temSelo" class="selos">
        <span v-if="saida" class="selo saindo" :title="`Sai do catálogo: ${saida.info}`">{{ saida.texto }}</span>
        <span v-if="mostra('tipo') && midia.tipo === 'serie'" class="selo serie">Série</span>
        <NotaEstrela v-if="minhaNota" class="selo nota sua" :title="`Sua nota: ${minhaNota}`">{{ minhaNota }}</NotaEstrela>
        <NotaEstrela v-else-if="nota" class="selo nota">{{ nota }}</NotaEstrela>
        <!-- dublado: só o ícone (com redublagem também — a quantidade fica na dica, não no pôster);
             o admin já vê o "D" embaixo, então o ícone some para ele -->
        <span
          v-if="dublado" class="selo dublado d-flex align-center" role="img"
          :title="redublagem ? `Dublado no app · ${redublagem} dublagens brasileiras` : 'Dublado no app'"
          :aria-label="redublagem ? `Dublado, ${redublagem} dublagens` : 'Dublado'"
        ><IconeApp nome="microfone" /></span>
      </div>
    </div>
    <template v-if="mostraNome">
      <h3 class="titulo nome-vivo"><span v-if="posicao" class="posicao">#{{ posicao }}</span>{{ midia.titulo }}</h3>
      <!-- legenda: um dado da tela junto do ano (ex.: a duração na ordem "Mais curtos" das listas) -->
      <p v-if="(midia.ano || midia.legenda) && mostra('ano') && !soPoster" class="ano">{{ [midia.ano, midia.legenda].filter(Boolean).join(' · ') }}</p>
    </template>
    <slot name="extra" />
  </article>
</template>

<style scoped>
.cartao {
  /* contêiner: o cartão sabe a própria largura (as grades e trilhos dão a largura pela coluna) */
  container: cartao / inline-size;
  cursor: pointer;
  min-width: 0;
  animation: subir 0.35s ease both;
}
/*
 * cartão estreito (celular: trilhos com 2,4 por linha, grades de 3): no pôster só a nota e a marca
 * de dublado, uma embaixo da outra — em linha, com o "Série", elas cresciam para a esquerda e
 * passavam por cima do coração (Quero ver). O "Série" volta nos cartões maiores.
 */
@container cartao (max-width: 159px) {
  .selos { flex-direction: column; align-items: flex-end; }
  .selo.saindo { background: rgba(var(--perigo-rgb), 0.92); color: var(--cream); }
.selo.serie { display: none; }
}
/* a moldura do status (.moldura-status) e as ações que somem (.acao-cartao): assets/components/_acoes-cartao.scss */
.poster-wrap {
  position: relative;
    overflow: hidden;
    border-radius: var(--raio-sx);
}
.poster {
  display: block;
  width: 100%;
  aspect-ratio: 2 / 3;
border-radius: var(--raio-sx);
  object-fit: cover;
  background: var(--ink-2);
  box-shadow: 0 14px 34px rgba(0, 0, 0, 0.55),
    0 0 0 1px rgba(var(--cream-rgb), 0.07);
}
.poster.cena { aspect-ratio: 16 / 9; }

/* faixa de cena, título sem cena: o pôster inteiro dentro do quadro, sem cortar nem esticar */
.poster.sem-cena { object-fit: contain; background: var(--ink-2); }
.poster.vazio {
  display: grid;
  place-items: center;
  color: var(--muted);
font-size: 0.75rem;
}
/* passar o mouse: assets/components/_cartao-vivo.scss */
/* "Decide por mim": o escolhido pulsa antes de abrir */
.cartao.destaque .poster {
  animation: pulsar 0.45s ease;
}
@keyframes pulsar {
  50% {
    transform: scale(1.06);
    box-shadow: 0 0 0 3px var(--gold),
      0 18px 40px rgba(var(--gold-rgb), 0.35);
  }
}
.posicao { margin-right: 8px; color: var(--gold); font-variant-numeric: tabular-nums; }
.canto-sup {
  position: absolute;
top: 8px;
left: 8px;
}
.canto-inf-esq {
  position: absolute;
bottom: 8px;
left: 8px;
}
.canto-inf {
  position: absolute;
bottom: 8px;
right: 8px;
}
.selos {
  position: absolute;
top: 8px;
right: 8px;
  display: flex;
gap: 8px;
}
.selo {
  background: rgba(var(--ink-rgb), 0.7);
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
font-size: 0.75rem;
  font-weight: 700;
padding: 4px 8px;
border-radius: var(--raio-sx);
  line-height: 1.4;
}
.selo.nota {
  color: var(--gold);
}
.selo.dublado {
  color: var(--gold);
  border: 1px solid rgba(var(--gold-rgb), 0.45);
}
.selo.dublado svg {
  width: 16px;
  height: 16px;
}
.selo.saindo { background: rgba(var(--perigo-rgb), 0.92); color: var(--cream); }
.selo.serie {
  color: var(--teal);
  border: 1px solid rgba(var(--teal-rgb), 0.45);
}
/*
 * o nome embaixo da capa: o MESMO das faixas da Início (FaixaTitulos.vue) — rente à borda, no
 * máximo duas linhas e com o lugar das duas reservado (a fileira termina na mesma altura, com nome
 * curto ou comprido). Antes era recuado 4px e em 16px, e cada linha da grade acabava num lugar.
 */
.titulo {
  display: -webkit-box;
  min-height: calc(2 * 1.3em);
  margin: 8px 0 0;
  overflow: hidden;
  font-family: var(--ui);
  font-size: 0.875rem;
  font-weight: 700;
  line-height: 1.3;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}
.ano {
  margin: 4px 0 0;
  color: var(--muted);
  font-size: 0.75rem;
  line-height: 1.25;
  letter-spacing: 0.06em;
}
</style>
