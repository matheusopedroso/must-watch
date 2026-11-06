<script setup>
/*
 * A página de uma franquia ou coleção, no padrão da página do título (assets/components/_hero-banner.scss):
 * a cena de ponta a ponta, o nome, os números (quantos títulos, período, média das notas), o seu
 * progresso com o próximo a ver, a sinopse e, no computador, a ficha à direita. Embaixo, os títulos
 * com a moldura do status (numerados quando a ordem importa).
 *
 * Quem usa só busca os dados:
 *   views/FranquiaView.vue  a coleção do TMDB (/franquia/:id), automática
 *   views/ColecaoView.vue   a coleção montada pelo admin (/colecao/:slug), com séries também
 *
 *   <PaginaColecao tipo="franquia" :nome :sinopse :fundo :itens :carregando :erro numerada
 *     texto-ordem="Em ordem de lançamento" @tentar="carregar" />
 *   erro: 'nao-existe' | 'falha' (o aviso é o components/ErroCarregar.vue; @tentar refaz a consulta)
 *
 * O resto sai do aparelho: histórico, suas notas e o índice de títulos dublados. Os números:
 * utils/franquia.js. "Imagem": o cartão para postar (utils/cartaoColecao.js, o mesmo desenho do
 * cartão da lista), que só baixa no primeiro clique.
 */
import { computed, defineAsyncComponent, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useMediaQuery } from '@vueuse/core'
import IconeApp from '@/components/IconeApp.vue'
import AmbienteCena from '@/components/AmbienteCena.vue'
import ErroCarregar from '@/components/ErroCarregar.vue'
import BarraFlutuante from '@/components/BarraFlutuante.vue'
import AcaoIcone from '@/components/AcaoIcone.vue'
import HeroGaleria from '@/components/titulo/HeroGaleria.vue'
import CartaoFicha from '@/components/banner/CartaoFicha.vue'
import SinopseBanner from '@/components/banner/SinopseBanner.vue'
import ProgressoBanner from '@/components/banner/ProgressoBanner.vue'
import GradeMidias from '@/components/GradeMidias.vue'
import SeletorFormato from '@/components/SeletorFormato.vue'
import NotaEstrela from '@/components/NotaEstrela.vue'
import { imagem, imagemFundo, SIZES_CENA, srcsetBanner } from '@/services/tmdb/imagens'
import { useHistoricoStore } from '@/stores/historico'
import { useUiStore } from '@/stores/ui'
import { useStatusComMoldura } from '@/composables/useStatusComMoldura'
import { useObrasDubladas } from '@/composables/useObrasDubladas'
import { useCompartilhar } from '@/composables/useCompartilhar'
import { useCartaoColecao } from '@/composables/useCartaoLista'
import { useFormatoDaTela } from '@/composables/useFormatoDaTela'
import { useCenasDaLista } from '@/composables/useCenasDaLista'
import { resumoDaFranquia, textoDoPeriodo } from '@/utils/franquia'
import { rotuloDoTipo, unidadeDosTitulos } from '@/utils/colecoes'
import { plural } from '@/utils/midia'
import { nomeDeArquivo } from '@/utils/cartaoCompartilhar'
import { voltarOu } from '@/utils/navegacao'
import { seoColecao } from '@/utils/seo'
import { paramDaOrigem } from '@/utils/tierList'

const props = defineProps({
  tipo: { type: String, default: 'franquia' }, // 'franquia' | 'tema' (utils/colecoes.js)
  nome: { type: String, default: '' },
  sinopse: { type: String, default: '' },
  fundo: { type: String, default: null }, // a cena da capa (vem antes das cenas dos títulos)
  itens: { type: Array, default: () => [] },
  carregando: { type: Boolean, default: false },
  erro: { type: [String, Boolean], default: false }, // 'nao-existe' | 'falha' (utils/erroCarregar.js)
  numerada: { type: Boolean, default: false }, // a ordem importa: numera os cartões
  textoOrdem: { type: String, default: '' }, // "Em ordem de lançamento"
  rotuloMedia: { type: String, default: 'Média TMDB' },
  origem: { type: Object, default: null }, // { tipo: 'franquia' | 'colecao', id }: o "Rankear" (Tier List, utils/tierList.js)
})
const emit = defineEmits(['tentar'])

const router = useRouter()
const route = useRoute()
const ui = useUiStore()
const historico = useHistoricoStore()
const telaLarga = useMediaQuery('(min-width: 561px)')
const compartilharNativo = useCompartilhar()

const rotulo = computed(() => rotuloDoTipo(props.tipo))
const unidade = computed(() => unidadeDosTitulos(props.itens))
const franquia = computed(() => props.tipo === 'franquia')

/* os números: o que você viu, suas notas e o que tem dublagem no app (tudo do aparelho) */
const dubladas = useObrasDubladas()
dubladas.carregar()
const resumo = computed(() => {
  const vistos = new Set(props.itens.filter((f) => historico.jaAssistiu(f.chave)).map((f) => f.chave))
  const suasNotas = Object.fromEntries(historico.itens.filter((i) => i.notaUsuario).map((i) => [i.chave, i.notaUsuario]))
  return resumoDaFranquia(props.itens, { vistos, suasNotas, dublado: (f) => dubladas.tem(f) })
})
const periodo = computed(() => textoDoPeriodo(resumo.value.periodo))

/* a ficha à direita (computador): o mesmo cartão da página do título */
const linhas = computed(() => {
  const r = resumo.value
  const u = unidade.value
  return [
    { rotulo: u.rotulo, valor: r.emBreve ? `${r.lancados} · ${r.emBreve} em breve` : String(r.lancados) },
    { rotulo: 'Período', valor: periodo.value },
    { rotulo: props.rotuloMedia, valor: r.mediaTmdb ? `★ ${r.mediaTmdb.toFixed(1)}` : '' },
    { rotulo: 'Melhor avaliado', valor: r.melhor ? `${r.melhor.titulo} (★ ${r.melhor.nota.toFixed(1)})` : '' },
    { rotulo: 'Sua média', valor: r.suaMedia ? `★ ${r.suaMedia.toFixed(1)} em ${plural(r.avaliados, u.um, u.varios)}` : '' },
    { rotulo: 'Gêneros', valor: r.generos.join(', ') },
    { rotulo: 'Dublados no app', valor: r.dublados ? `${r.dublados} de ${r.total}` : '' },
  ].filter((l) => l.valor)
})
const rotuloFicha = computed(() => `Ficha da ${rotulo.value.toLowerCase()}`)

/* o progresso no banner (a mesma barra da série) e o "Próximo a ver" */
const proximoTexto = computed(() => resumo.value.proximo?.titulo || '')
function abrirProximo() {
  if (resumo.value.proximo) ui.abrirDetalhes(resumo.value.proximo)
}

/* as cenas: a da capa primeiro, depois as dos títulos (a galeria do celular) */
const cenas = computed(() => [...new Set([props.fundo, ...props.itens.map((f) => f.fundo)].filter(Boolean))].slice(0, 8))
const capa = computed(() => cenas.value[0] || null)

/*
 * os títulos embaixo (numerados quando a ordem importa). A moldura do status só no que tem a ver
 * com você (visto, vendo, guardado): "para assistir" em todos os outros contornaria a página inteira.
 */
const grade = computed(() => (props.numerada ? props.itens.map((f, i) => ({ ...f, posicao: i + 1 })) : props.itens))
/* Pôster | Cena (o mesmo seletor das listas e da Biblioteca), um só para todas as franquias e
   coleções; quem não veio com a cena guardada ganha a do TMDB (só no formato cena) */
const formato = useFormatoDaTela('colecao')
const gradeComCena = useCenasDaLista(() => grade.value, { formato: () => formato.value })
const statusDoTitulo = useStatusComMoldura(() => props.itens)
const subtitulo = computed(() => [
  props.textoOrdem,
  resumo.value.emBreve ? plural(resumo.value.emBreve, 'ainda não estreou', 'ainda não estrearam') : '',
].filter(Boolean).join(' · '))

watch([() => props.nome, resumo], () => {
  if (props.nome) {
    seoColecao({
      franquia: franquia.value, caminho: route.path, nome: props.nome, total: resumo.value.total, unidade: unidade.value.varios,
      periodo: periodo.value, sinopse: props.sinopse, imagem: capa.value, titulos: props.itens, numerada: props.numerada,
    })
  }
}, { immediate: true })

/* a imagem para postar: a cena, o nome, os números, o seu progresso e os primeiros pôsteres */
const ModalCartaoCompartilhar = defineAsyncComponent(() => import('@/components/ModalCartaoCompartilhar.vue'))
const cartao = useCartaoColecao(() => ({
  tipo: props.tipo, nome: props.nome, itens: props.itens, fundo: capa.value, numerada: props.numerada, resumo: resumo.value,
}))
const descricaoCartao = computed(() => `A ${rotulo.value.toLowerCase()}, quanto você já viu e os primeiros pôsteres — numa imagem para postar.`)

const voltar = () => voltarOu(router, '/')
// "Rankear": a Tier List desta franquia ou coleção (views/TierListView.vue)
const paramTierList = computed(() => paramDaOrigem(props.origem))
const rankear = () => router.push({ name: 'tier-list', params: { origem: paramTierList.value } })
// "Ver os títulos" da ficha: desce até a lista
const cabecalhoTitulos = ref(null)
const irParaOsTitulos = () => cabecalhoTitulos.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })
function compartilhar() {
  if (!props.nome) return
  compartilharNativo({ titulo: props.nome, texto: `${franquia.value ? 'A franquia' : 'A coleção'} ${props.nome} no Must Watch` })
}
</script>

<template>
  <div class="colecao-page">
    <!-- o tom da franquia na página inteira (a cena da capa, desfocada) -->
    <AmbienteCena :cena="capa" />
    <BarraFlutuante
      :titulo="nome"
      :titulo-fallback="rotulo"
      top="calc(var(--nav-stack-offset) + 14px)"
      margem-top="14px"
      tamanho-titulo="13px"
      transicao-top
      so-celular
      logo
      :compartilhar-desabilitado="carregando || Boolean(erro)"
      @voltar="voltar"
      @compartilhar="compartilhar"
    />

    <ErroCarregar v-if="erro" class="m-t-md" :tipo="erro" :o-que="tipo === 'franquia' ? 'a franquia' : 'a coleção'" @tentar="emit('tentar')" @voltar="voltar" />

    <div v-else-if="carregando" class="carregando d-grid gap-default" aria-busy="true" :aria-label="`Carregando a ${rotulo.toLowerCase()}`">
      <div class="esqueleto linha destaque radius-sx" />
      <div class="esqueleto linha radius-sx" />
      <div class="esqueleto linha radius-sx" />
    </div>

    <template v-else>
      <!-- o banner, igual ao da página do título (_hero-banner.scss): a cena de ponta a ponta no
           computador; no celular, as cenas dos títulos deslizando -->
      <section class="hero hero-topo hero-pagina hero-celular hero-banner hero-colecao">
        <!-- o borrão da capa, na hora; a nítida surge por cima quando chega (assets/components/_surgir.scss) -->
        <img v-if="capa" :key="`borrao${capa}`" class="hero-borrao borrao" :src="imagem(capa, 'c')" alt="" aria-hidden="true" />
        <img
          v-if="telaLarga && capa"
          :key="capa"
          v-surgir
          class="hero-cena"
          :src="imagemFundo(capa)"
          :srcset="srcsetBanner(capa)"
          :sizes="SIZES_CENA"
          alt=""
          fetchpriority="high"
          aria-hidden="true"
        />
        <HeroGaleria :cenas="cenas" :titulo="nome" :minimo="1" />
        <div class="hero-overlay" aria-hidden="true"></div>

        <div class="hero-inner">
          <div class="hero-info">
            <button v-if="telaLarga" class="banner-voltar" type="button" @click="voltar">
              <IconeApp nome="seta-esquerda" />Voltar
            </button>
            <span class="tipo-label">{{ rotulo }}</span>
            <h1 class="titulo-pagina" :class="{ 'titulo-longo': nome.length > 40 }">{{ nome }}</h1>
            <div class="hero-meta">
              <span>{{ plural(resumo.total, unidade.um, unidade.varios) }}</span>
              <span v-if="periodo">{{ periodo }}</span>
              <NotaEstrela v-if="resumo.mediaTmdb" class="media" :title="`Média das notas dos ${unidade.varios}`">{{ resumo.mediaTmdb.toFixed(1) }} de média</NotaEstrela>
            </div>
          </div>

          <div class="hero-extra">
            <!-- o seu progresso (a mesma barra da série) -->
            <ProgressoBanner
              v-if="resumo.vistos"
              :vistos="resumo.vistos"
              :total="resumo.lancados"
              :pct="resumo.pct"
              :pct-animado="resumo.pct"
              :dica="resumo.vistos >= resumo.lancados ? 'Você viu todos' : ''"
              :rotulo="`Seu progresso na ${rotulo.toLowerCase()}`"
              :unidade="unidade.varios"
            />
            <div class="linha-acoes">
              <AcaoIcone
                v-if="resumo.proximo"
                :rotulo="resumo.vistos ? 'Próximo' : 'Começar'"
                :titulo="`${resumo.vistos ? 'Próximo a ver' : 'Comece por'}: ${proximoTexto}`"
                @click="abrirProximo"
              ><IconeApp nome="assistir" /></AcaoIcone>
              <AcaoIcone v-if="paramTierList && itens.length > 1" rotulo="Rankear" titulo="Monte a sua Tier List" @click="rankear">
                <IconeApp nome="trofeu" />
              </AcaoIcone>
              <AcaoIcone v-if="cartao.pode.value" rotulo="Imagem" titulo="Imagem para postar" @click="cartao.abrir()">
                <IconeApp nome="imagem" />
              </AcaoIcone>
              <AcaoIcone rotulo="Compartilhar" class="so-computador" @click="compartilhar">
                <IconeApp nome="compartilhar" />
              </AcaoIcone>
            </div>
            <p v-if="resumo.proximo" class="banner-agenda">
              {{ resumo.vistos ? 'Próximo a ver' : 'Comece por' }}: <b>{{ proximoTexto }}</b>
            </p>
            <SinopseBanner :texto="sinopse" />
          </div>

          <CartaoFicha
            v-if="telaLarga && linhas.length"
            class="hero-ficha"
            :linhas="linhas"
            :rotulo="rotuloFicha"
            :rotulo-mais="`Ver ${unidade.cabecalho.toLowerCase()}`"
            @mais="irParaOsTitulos"
          />
        </div>
      </section>

      <div>
        <div class="conteudo">
          <!-- celular: a ficha vem aqui, antes dos títulos -->
          <CartaoFicha v-if="!telaLarga && linhas.length" class="m-b-md" :linhas="linhas" :rotulo="rotuloFicha" :com-mais="false" />
          <div ref="cabecalhoTitulos" class="d-flex flex-wrap align-end justify-between gap-default m-b-default">
            <div class="d-grid gap-sx">
              <h2 class="titulo-secao m-0">{{ unidade.cabecalho }}</h2>
              <p v-if="subtitulo" class="sub m-0">{{ subtitulo }}</p>
            </div>
            <SeletorFormato v-model="formato" />
          </div>
        </div>
        <!-- a grade já tem a largura do conteúdo (a mesma do Perfil e das listas) -->
        <GradeMidias
          :midias="gradeComCena"
          :formato-escolhido="formato"
          :status-de="statusDoTitulo"
          :mostrar-posicao="numerada"
          com-ocultos
          :min-colunas="4"
        />
      </div>
    </template>

    <ModalCartaoCompartilhar
      v-if="cartao.jaAbriu.value"
      :aberto="cartao.aberto.value"
      :dados="cartao.dados.value"
      :gerador="cartao.gerar"
      :nome-do-arquivo="nomeDeArquivo(tipo === 'franquia' ? 'franquia' : 'colecao', nome)"
      :descricao="descricaoCartao"
      @fechar="cartao.aberto.value = false"
    />
  </div>
</template>

<style scoped>
.colecao-page { min-height: 100vh; padding-bottom: 32px; }
.conteudo { width: min(var(--largura-conteudo), calc(100% - 2 * var(--margem-lateral))); margin: 0 auto; }
.carregando { width: min(1040px, calc(100% - 32px)); margin: 120px auto; }
.carregando .linha { height: 18px; }
.carregando .destaque { height: 42px; width: 60%; }

/* o véu: o mesmo da página do título */
.hero-overlay { position: absolute; inset: 0; z-index: -2; }
/* computador: a ficha à direita, como na página do título */
@media (min-width: 561px) {
  section.hero.hero-banner.hero-colecao .hero-inner { grid-template-columns: minmax(0, 1fr) 320px; column-gap: 48px; }
}
.hero-colecao .hero-info,
.hero-colecao .hero-extra { grid-column: 1; }
.hero-ficha { grid-column: 2; grid-row: 1 / span 2; align-self: end; }
.hero-info { max-width: 720px; padding-bottom: 4px; align-self: end; }
.hero-extra { max-width: 640px; align-self: start; }
.tipo-label {
  display: inline-flex; padding: 4px 8px; border-radius: 999px;
  color: var(--teal); border: 1px solid rgba(var(--teal-rgb), 0.36); background: rgba(var(--ink-rgb), 0.34);
  font-size: 0.6875rem; font-weight: 800; letter-spacing: 0.15em; text-transform: uppercase;
}
h1 { font-family: var(--display); font-size: clamp(2rem, 5vw, 4.2rem); line-height: 0.98; margin: 16px 0 8px; }
.hero-meta {
  display: flex; flex-wrap: wrap; align-items: center; gap: 8px 16px;
  color: rgba(var(--cream-rgb), 0.78); font-size: 0.75rem; letter-spacing: 0.08em; text-transform: uppercase;
}
.media { color: var(--gold); font-weight: 800; letter-spacing: 0; text-transform: none; }
.banner-agenda b { color: var(--cream); }
@media (max-width: 560px) {
  .linha-acoes .so-computador { display: none; } /* no celular o Compartilhar está na barra do topo */
}

.sub { color: var(--muted); font-size: 0.75rem; }
</style>
