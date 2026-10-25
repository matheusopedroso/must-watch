<script setup>
/*
 * Página de pessoa: a mesma tela serve /ator/:id e /diretor/:id (o papel muda o rótulo, a aba
 * que abre primeiro e a ordem das abas). Quem carrega é usePessoa; as ações de admin,
 * useAdminPessoa; as regras (mesclar TMDB + complemento, situação, abas), utils/pessoa.js.
 *
 * Duas seções, na mesma ordem da página do título (Detalhes | Elenco): Detalhes (biografia, ficha
 * e destaques — components/pessoa/AbaDetalhesPessoa.vue) e Trabalhos (as categorias em pílulas:
 * Atuação, Atores dublados…).
 */
import { computed, defineAsyncComponent, ref, watch, watchEffect } from 'vue'
import { seoNaoEncontrado, seoPessoa } from '@/utils/seo'
import { useRoute, useRouter } from 'vue-router'
import { useUiStore } from '@/stores/ui'
import { imagem } from '@/services/tmdb/imagens'
import { fotoOk, marcarFotoQuebrada } from '@/utils/fotosQuebradas'
import { resumoSerie } from '@/services/tmdb/series'
import { usePessoa } from '@/composables/usePessoa'
import { useContaStore } from '@/stores/conta'
import { lembrarNomeLatino } from '@/services/nomesLatinos'
import { nomeForaDoLatim } from '@/utils/nomeLatino'
import { useAdminPessoa } from '@/composables/useAdminPessoa'
import { useDublagemDaPessoa } from '@/composables/useDublagemDaPessoa'
import { useAbaNaUrl } from '@/composables/useAbaNaUrl'
import { useCompartilhar } from '@/composables/useCompartilhar'
import { useCartaoDublador } from '@/composables/useCartaoDublador'
import { useCreditosFicha } from '@/composables/useCreditosFicha'
import { ABAS_PESSOA, ROTULO_SITUACAO, SECOES_PESSOA, abasDaPessoa, dadosDaPessoa, linkImdbDaPessoa, opcoesMaisDaPessoa, rotulosDeCreditos, situacaoDaPessoa } from '@/utils/pessoa'
import { voltarOu } from '@/utils/navegacao'
import { origemFoto } from '@/utils/origemFoto'
import { descricaoDublador } from '@/utils/gerarDescricao'
import { nomeDeArquivo } from '@/utils/cartaoCompartilhar'
import IconeApp from '@/components/IconeApp.vue'
import BiografiaPessoa from '@/components/pessoa/BiografiaPessoa.vue'
import CartaoFicha from '@/components/banner/CartaoFicha.vue'
import { fichaDaPessoa } from '@/utils/detalhesPessoa'
import { useMediaQuery } from '@vueuse/core'
import VozPrincipal from '@/components/pessoa/VozPrincipal.vue'
import EstadoVazio from '@/components/EstadoVazio.vue'
import ModalSolicitarRemocao from '@/components/ModalSolicitarRemocao.vue'
import ModalEpisodiosPessoa from '@/components/ModalEpisodiosPessoa.vue'
import ModalTransferirDublagens from '@/components/ModalTransferirDublagens.vue'
import ModalComplementoPessoa from '@/components/ModalComplementoPessoa.vue'
import CreditoDublagem from '@/components/CreditoDublagem.vue'
import BarraFlutuante from '@/components/BarraFlutuante.vue'
import ModalAcoes from '@/components/ModalAcoes.vue'
import Abas from '@/components/Abas.vue'
import AbaVozes from '@/components/pessoa/AbaVozes.vue'
import AbaTitulosDublados from '@/components/pessoa/AbaTitulosDublados.vue'
import AbaCreditos from '@/components/pessoa/AbaCreditos.vue'
import AbaDetalhesPessoa from '@/components/pessoa/AbaDetalhesPessoa.vue'
import ModalVozObras from '@/components/pessoa/ModalVozObras.vue'
import ModalTituloDublado from '@/components/pessoa/ModalTituloDublado.vue'
import BotaoSeguirDublador from '@/components/pessoa/BotaoSeguirDublador.vue'
import AcaoIcone from '@/components/AcaoIcone.vue'

const props = defineProps({
  papel: { type: String, default: 'ator' }, // ator | diretor
})
const ehDiretor = props.papel === 'diretor'
const ROTULO_PAPEL = ehDiretor ? 'Diretor' : 'Ator'

const route = useRoute()
const router = useRouter()
const ui = useUiStore()

/* modais da pessoa: fecham ao trocar de pessoa */
const vozAberta = ref(null)        // obras de um dublador/ator
const tituloAberto = ref(null)     // atores dublados numa obra
function fecharModais() {
  vozAberta.value = null
  tituloAberto.value = null
}

// página aberta a quem chega pelo link: seguir pede conta no beta, então só aparece para quem tem
const conta = useContaStore()
const dados = usePessoa(props.papel, { aoTrocar: fecharModais })
const { id, semTmdb, pessoa, pessoaBase, complemento, erro, dublagens, perfilDublador, dubladoresDoAtor } = dados

/*
 * SEO (utils/seo.js): "Fulano: personagens dublados e trabalhos" e "Voz brasileira de Zoro (One
 * Piece)…" quando a pessoa dubla; ator só do TMDB: "filmes, séries e dubladores no Brasil".
 * Pessoa que não existe: noindex.
 */
watchEffect(() => {
  if (pessoa.value?.nome) seoPessoa(pessoa.value, props.papel, dublagens.value)
  else if (erro.value) seoNaoEncontrado('Pessoa não encontrada')
})

// aba na URL (?aba=dublados): voltar para a página reabre a mesma aba.
// Padrão: atuação (direção, para diretor); para pessoa só do app (sem TMDB), atores dublados.
// Se a pessoa não tem essa categoria (ex.: só dirige dublagens), abre a primeira que ela tem.
const abaPreferida = () => (semTmdb.value ? 'dublados' : ehDiretor ? 'direcao' : 'atuacao')
const abaPessoa = useAbaNaUrl({
  validas: ABAS_PESSOA,
  padrao: () => {
    const existentes = abasPessoa.value.map((a) => a.id)
    return !existentes.length || existentes.includes(abaPreferida()) ? abaPreferida() : existentes[0]
  },
})

const {
  ehAdmin, desativada, menuAdmin, ocupadoAdmin, opcoesAdmin, escolherAdmin,
  completando, salvarComplemento, transferindo, transferirDublagens,
} = useAdminPessoa(dados, { abaPessoa })

/* ── situação, dublador ─────────────────────────────────────────────────────── */

const ehDublador = computed(() => dublagens.value.length > 0 || Boolean(perfilDublador.value))
const situacao = computed(() => situacaoDaPessoa(pessoa.value, complemento.value, perfilDublador.value))
const falecido = computed(() => situacao.value === 'falecido')
const podeApoiarDublador = computed(() => Boolean(perfilDublador.value?.urlApoio) && !falecido.value)
// legenda com a origem da foto exibida (TMDB, Dublagem Wiki ou o site do link)
const creditoFoto = computed(() => origemFoto(pessoa.value?.foto, pessoa.value?.origemFoto))
// biografia montada com os trabalhos cadastrados (botão "Gerar" no modal; só admin abre)
const biografiaGerada = computed(() => descricaoDublador(pessoa.value?.nome, dublagens.value))
// as colunas do topo: Nascimento (com a idade), Local de nascimento e em quantas obras dublou
const dadosPessoa = computed(() => dadosDaPessoa(pessoa.value))
/*
 * A ficha (área, carreira, cinema e TV, na dublagem): no computador, no cartão à direita do topo
 * (o mesmo da página do título, banner/CartaoFicha.vue); no celular e no tablet, na aba Detalhes.
 */
const fichaAoLado = useMediaQuery('(min-width: 761px)')
const fichaPessoa = computed(() => (pessoa.value ? fichaDaPessoa({
  pessoa: pessoa.value, creditos: pessoa.value.creditos, dublagens: dublagens.value,
  direcaoDublagem: creditosFicha.direcao.value, traducao: creditosFicha.traducao.value,
}) : []))
/*
 * Nome em outro alfabeto (朝倉あき): o título mostra o latino do TMDB ("Aki Asakura") e o original
 * logo abaixo; o elenco dos títulos passa a usar o mesmo nome sem consultar de novo.
 */
const nomeExibido = computed(() => {
  const p = pessoa.value
  return p?.nomeLatino && nomeForaDoLatim(p.nome) ? p.nomeLatino : p?.nome || ''
})
const nomeOriginal = computed(() => (pessoa.value && nomeExibido.value !== pessoa.value.nome ? pessoa.value.nome : ''))
watch(() => pessoa.value?.nomeLatino, (nome) => { if (nome && pessoa.value?.id) lembrarNomeLatino(pessoa.value.id, nome) })

/* "Mais": o que não precisa ficar à vista (hoje, o IMDb) */
const vendoMais = ref(false)
const opcoesMais = computed(() => opcoesMaisDaPessoa(pessoa.value, { podeGerarImagem: cartao.pode.value }))
function escolherMais(id) {
  vendoMais.value = false
  if (id === 'imagem') cartao.abrir()
  if (id === 'imdb') window.open(linkImdbDaPessoa(pessoa.value), '_blank', 'noopener')
}

/* ── abas ───────────────────────────────────────────────────────────────────── */

// dublagem: grupos por dublador, por ator dublado e por obra (as abas e modais usam)
const { vozes: vozesDoAtor, atoresDublados, titulos: titulosDublados } = useDublagemDaPessoa(dubladoresDoAtor, dublagens)

/* a imagem para postar (só de quem dubla): o modal e o desenho só baixam no primeiro clique */
const ModalCartaoCompartilhar = defineAsyncComponent(() => import('@/components/ModalCartaoCompartilhar.vue'))
const cartao = useCartaoDublador({ pessoa, dublagens, titulos: titulosDublados, atoresDublados })
const rotulosCreditos = rotulosDeCreditos(ehDiretor)
// direção e tradução das dublagens (fichas das obras), pelo nome: indices/creditosFicha
const creditosFicha = useCreditosFicha(() => pessoa.value?.nome)
const ROTULO_FICHA = { dirDublagem: 'Direção de dublagem', traducao: 'Tradução' }
const obrasDaFicha = computed(() => (abaPessoa.value === 'dirDublagem' ? creditosFicha.direcao.value : creditosFicha.traducao.value))
const creditosPessoa = computed(() => pessoa.value?.creditos || {})
const abasPessoa = computed(() => abasDaPessoa({
  rotulos: rotulosCreditos,
  creditos: creditosPessoa.value,
  dublados: atoresDublados.value.length,
  titulos: titulosDublados.value.length,
  vozes: vozesDoAtor.value.length,
  dirDublagem: creditosFicha.direcao.value.length,
  traducao: creditosFicha.traducao.value.length,
}))
const rotuloCreditoAtual = computed(() => rotulosCreditos[abaPessoa.value] || 'Filmografia')
const ehAbaCredito = computed(() => Object.hasOwn(rotulosCreditos, abaPessoa.value))

/*
 * Detalhes | Trabalhos na URL (?secao=trabalhos; Detalhes é o padrão e não aparece). As
 * categorias seguem em ?aba= — e um link antigo só com ela (?aba=dublados) abre em Trabalhos.
 * Sem nenhum trabalho, só Detalhes — e sem a cápsula.
 */
const temTrabalhos = computed(() => abasPessoa.value.length > 0)
const secao = useAbaNaUrl({
  validas: SECOES_PESSOA,
  padrao: () => (temTrabalhos.value && route.query.aba ? 'trabalhos' : 'detalhes'),
  parametro: 'secao',
})
const secoes = [{ id: 'detalhes', rotulo: 'Detalhes' }, { id: 'trabalhos', rotulo: 'Trabalhos' }]
const ancoraSecoes = ref(null)
// "Mais detalhes" do cartão da ficha: a aba Detalhes, rolando até ela
function abrirDetalhes() {
  secao.value = 'detalhes'
  ancoraSecoes.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

/* "Ver todos" da aba Detalhes: Trabalhos já na categoria, numa troca de URL só (duas trocas
   seguidas leriam a URL antiga e uma desfaria a outra) */
function verTrabalhos(aba) {
  const query = { ...route.query, aba, secao: 'trabalhos' }
  router.replace({ query, hash: route.hash })
  ancoraSecoes.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

/* ── navegação e ações de visitante ─────────────────────────────────────────── */

function abrirObra(obra) {
  vozAberta.value = null
  tituloAberto.value = null
  ui.abrirDetalhes(obra)
}
function abrirPessoa(pessoaId) {
  if (!pessoaId) return
  vozAberta.value = null
  tituloAberto.value = null
  router.push({ name: 'ator', params: { id: pessoaId } })
}
// volta se veio de outra tela do app; chegou por link de fora, vai para '/busca' (utils/navegacao.js)
const voltar = () => voltarOu(router, conta.acesso ? '/busca' : '/dubladores') // visitante: a Busca é do beta

// a folha nativa do celular ou, sem ela, copiar o link (utils/compartilharLink.js)
const compartilharNativo = useCompartilhar()
function compartilhar() {
  if (pessoa.value) compartilharNativo({ titulo: pessoa.value.nome, texto: `Veja ${pessoa.value.nome} no Must Watch` })
}

// pedido de remoção/correção (qualquer visitante)
const pedindoRemocao = ref(false)
function aoEnviarRemocao() {
  pedindoRemocao.value = false
  ui.avisar('Pedido enviado ✓ Será analisado em breve.')
}

/* ── episódios da pessoa numa série (modal separado por temporada) ──────────── */

const modalEpisodios = ref(null)   // { serieId, titulo, temporadas, personagem }
const abrindoEpisodios = ref(null) // chave da série enquanto busca as temporadas
async function abrirEpisodios(obra) {
  if (!obra?.id || abrindoEpisodios.value) return
  abrindoEpisodios.value = obra.chave
  try {
    const serie = await resumoSerie(obra.id)
    modalEpisodios.value = {
      serieId: Number(obra.id),
      titulo: obra.titulo,
      temporadas: serie?.seasons || [],
      personagem: obra.personagem || null,
    }
  } catch {
    ui.avisar('Não deu para carregar as temporadas desta série')
  } finally {
    abrindoEpisodios.value = null
  }
}
</script>

<template>
  <div class="detalhes-page ator-page">
    <BarraFlutuante
      :titulo="nomeExibido"
      :titulo-fallback="ROTULO_PAPEL"
      so-celular
      :compartilhar-desabilitado="!pessoa"
      @voltar="voltar"
      @compartilhar="compartilhar"
    />

    <EstadoVazio
      v-if="erro"
      class="detalhe-erro"
      :titulo="`Não foi possível carregar o ${ROTULO_PAPEL.toLowerCase()}`"
      texto="Verifique sua conexão e tente novamente.">
      <button class="btn contorno radius-md smaller" type="button" @click="voltar">Voltar</button>
    </EstadoVazio>

    <template v-else-if="pessoa">
      <!-- o fundo: a arte do app (manchas de luz nas cores dele, public/banners/pessoa.webp, ~10 KB),
           a mesma para todas as pessoas, de ponta a ponta e sumindo no fundo da página como os outros
           banners. A foto desfocada de antes deixava o topo de cada pessoa cinza e borrado. -->
      <section class="hero hero-topo hero-pessoa">
        <img class="hero-arte" src="/banners/pessoa.webp" alt="" aria-hidden="true" fetchpriority="high" />
        <div class="hero-overlay" aria-hidden="true"></div>

        <div class="hero-inner">
          <div class="poster-wrap">
            <img v-if="fotoOk(pessoa.foto)" class="poster" :class="{ 'is-falecido': situacao === 'falecido' }" :src="imagem(pessoa.foto, 'g')" :alt="`Foto de ${pessoa.nome}`" @error="marcarFotoQuebrada(pessoa.foto)" />
            <div v-else class="poster vazio">sem foto</div>
            <!-- no computador fica embaixo da foto sem contar na altura: as informações ao lado
                 alinham com o pé da FOTO, não com o pé desta legenda -->
            <div class="rodape-foto">
              <p v-if="creditoFoto" class="credito-foto">
                Foto: <a class="alvo-toque-texto" :href="creditoFoto.url" target="_blank" rel="noopener">{{ creditoFoto.nome }}</a><template v-if="pessoa.creditoFoto"> · {{ pessoa.creditoFoto }}</template>
              </p>
            </div>
          </div>

          <div class="hero-info">
            <!-- computador: o voltar fica aqui (a barra flutuante é só do celular) -->
            <button class="banner-voltar so-computador-largo" type="button" @click="voltar">
              <IconeApp nome="seta-esquerda" />Voltar
            </button>
            <div class="etiquetas">
              <span class="tipo-label">{{ semTmdb ? 'Dublador' : ehDublador ? `${ROTULO_PAPEL} · Dublador` : ROTULO_PAPEL }}</span>
              <span class="situacao-label" :class="situacao">{{ ROTULO_SITUACAO[situacao] }}</span>
              <span v-if="complemento?.starTalent" class="star-label" title="Celebridade convidada para dublar, não é dublador de carreira">★ Star talent</span>
              <span v-if="ehAdmin && desativada" class="desativada-label" title="Não aparece nas buscas de dublador">Desativado</span>
              <!-- admin: o id; as ações de admin ficam no "Editar" da linha de ações -->
              <small v-if="ehAdmin" class="id-admin" :title="semTmdb ? 'Sem página no TMDB (id do app)' : 'Id da pessoa no TMDB'">
                {{ semTmdb ? 'sem TMDB' : `#${pessoa.id}` }}
              </small>
            </div>
            <h1 class="titulo-pagina" :class="{ 'titulo-longo': nomeExibido.length > 40 }">{{ nomeExibido }}</h1>
            <p v-if="nomeOriginal" class="nome-original txt-color-muted">{{ nomeOriginal }}</p>

            <!-- nascimento (com a idade) e local numa linha discreta, logo abaixo do nome -->
            <!-- os dados em colunas com rótulo, como no Muvy -->
            <dl v-if="dadosPessoa.length" class="dados-pessoa d-flex flex-wrap m-0">
              <div v-for="d in dadosPessoa" :key="d.rotulo" class="d-grid gap-sx">
                <dt>{{ d.rotulo }}</dt>
                <dd class="m-0">{{ d.valor }}</dd>
              </div>
            </dl>
            <!-- a biografia: quatro linhas e "Mostrar mais" (antes ficava na aba Detalhes) -->
            <BiografiaPessoa :pessoa="pessoa" />
            <!-- ator dublado no app: a voz que mais o dublou (com link para o dublador) -->
            <VozPrincipal :vozes="vozesDoAtor" :total-obras="dubladoresDoAtor.length" />

            <!-- ações como na página do título: ícone redondo + rótulo, e o resto no "Mais" -->
            <div class="hero-actions linha-acoes">
              <!-- seguir: título novo com essa voz vira aviso (o id é o do índice de dubladores) -->
              <BotaoSeguirDublador v-if="ehDublador && conta.acesso" :pessoa="{ id: String(id), nome: pessoa.nome, foto: pessoa.foto || null }" />
              <AcaoIcone v-if="podeApoiarDublador" rotulo="Apoiar" :href="perfilDublador.urlApoio" titulo="Apoiar o trabalho do dublador">
                <IconeApp nome="apoiar" />
              </AcaoIcone>
              <!-- no celular, compartilhar já está na barra do topo -->
              <AcaoIcone class="so-computador" rotulo="Compartilhar" @click="compartilhar"><IconeApp nome="compartilhar" /></AcaoIcone>
              <AcaoIcone rotulo="Reportar" titulo="Solicitar remoção ou correção" @click="pedindoRemocao = true">
                <IconeApp nome="reportar" />
              </AcaoIcone>
              <!-- admin: completar, sincronizar, desativar… (o menu de admin) -->
              <AcaoIcone v-if="ehAdmin" rotulo="Editar" titulo="Ações de admin" :carregando="ocupadoAdmin" @click="menuAdmin = true">
                <IconeApp nome="editar" />
              </AcaoIcone>
              <AcaoIcone v-if="opcoesMais.length" rotulo="Mais" titulo="Gerar imagem, ver no IMDb…" @click="vendoMais = true">
                <IconeApp nome="mais-vertical-fino" />
              </AcaoIcone>
            </div>
          </div>

          <!-- computador: a ficha no cartão à direita (no celular e no tablet, na aba Detalhes) -->
          <CartaoFicha v-if="fichaAoLado" class="ficha-pessoa" :linhas="fichaPessoa" rotulo="Ficha" @mais="abrirDetalhes" />
        </div>
      </section>

      <main class="conteudo">
        <div ref="ancoraSecoes" class="ancora-abas" aria-hidden="true"></div>
        <Abas
          v-if="temTrabalhos"
          v-model="secao"
          :abas="secoes"
          variante="capsula"
          rotulo="Seções da pessoa"
          class="abas-secao-pessoa"
        />

        <AbaDetalhesPessoa
          v-if="secao === 'detalhes'"
          :key="`detalhes-${id}`"
          :pessoa="pessoa"
          :eh-diretor="ehDiretor"
          :dublagens="dublagens"
          :titulos="titulosDublados"
          :atores-dublados="atoresDublados"
          :vozes="vozesDoAtor"
          :direcao-dublagem="creditosFicha.direcao.value"
          :traducao="creditosFicha.traducao.value"
          :links="complemento?.links || {}"
          :sem-ficha="fichaAoLado"
          @abrir-voz="vozAberta = $event"
          @ver-trabalhos="verTrabalhos"
        />

        <template v-else>
          <Abas
            v-if="abasPessoa.length > 1"
            v-model="abaPessoa"
            :abas="abasPessoa"
            rotulo="Categorias de trabalho"
            esquerda
            class="abas-pessoa"
          />

          <!-- cada tipo de aba é um componente (components/pessoa); :key="id" recomeça a busca ao trocar de pessoa -->
          <AbaVozes
            v-if="abaPessoa === 'dubladores'"
            :key="`vozes-${id}`"
            :grupos="vozesDoAtor"
            rotulo="Dubladores"
            singular="dublador"
            plural="dubladores"
            placeholder="Buscar por dublador, título ou personagem"
            vazio="Nenhum dublador encontrado para essa busca."
            @abrir="vozAberta = $event"
          />

          <AbaVozes
            v-if="abaPessoa === 'dublados'"
            :key="`dublados-${id}`"
            :grupos="atoresDublados"
            rotulo="Atores dublados"
            singular="ator"
            plural="atores"
            placeholder="Buscar por ator, título ou personagem"
            vazio="Nenhum ator encontrado para essa busca."
            @abrir="vozAberta = $event"
          >
            <template #acoes>
              <button
                v-if="ehAdmin"
                class="transferir-dublagens"
                type="button"
                title="Passar estas dublagens para outra pessoa (ex.: homônimo errado)"
                @click="transferindo = true"
              >
                <IconeApp nome="trocar" />
                Transferir
              </button>
            </template>
          </AbaVozes>

          <AbaTitulosDublados
            v-if="abaPessoa === 'titulos'"
            :key="`titulos-${id}`"
            :titulos="titulosDublados"
            :nome-pessoa="pessoa?.nome || ''"
            @abrir="tituloAberto = $event"
          />

          <CreditoDublagem v-if="['dubladores', 'dublados', 'titulos'].includes(abaPessoa)" />

          <AbaCreditos
            v-if="ehAbaCredito"
            :key="`creditos-${id}`"
            :aba="abaPessoa"
            :rotulo="rotuloCreditoAtual"
            :obras="creditosPessoa[abaPessoa] || []"
            :tem-adulto-oculto="Boolean(pessoa.obras?.some((obra) => obra.adulto))"
            @episodios="abrirEpisodios"
          />

          <!-- direção e tradução das dublagens: o mesmo cartão de crédito, com "Delart · 2011" -->
          <AbaCreditos
            v-if="ROTULO_FICHA[abaPessoa]"
            :key="`ficha-${id}-${abaPessoa}`"
            :aba="abaPessoa"
            :rotulo="ROTULO_FICHA[abaPessoa]"
            :obras="obrasDaFicha"
          />
        </template>
      </main>
      <ModalAcoes
        :aberto="menuAdmin"
        :titulo="pessoa.nome"
        :subtitulo="semTmdb ? 'Pessoa do app (sem TMDB)' : `TMDB #${pessoa.id}`"
        :opcoes="opcoesAdmin"
        @escolher="escolherAdmin"
        @fechar="menuAdmin = false"
      />
      <ModalAcoes
        :aberto="vendoMais"
        :titulo="pessoa.nome"
        subtitulo="Mais ações"
        :opcoes="opcoesMais"
        @escolher="escolherMais"
        @fechar="vendoMais = false"
      />
      <ModalCartaoCompartilhar
        v-if="cartao.jaAbriu.value"
        :aberto="cartao.aberto.value"
        :dados="cartao.dados.value"
        :gerador="cartao.gerar"
        :nome-do-arquivo="nomeDeArquivo('must-watch', pessoa.nome)"
        descricao="A voz, os números da carreira e os títulos que você já viu com ela — numa imagem para postar."
        @fechar="cartao.aberto.value = false"
      />
    </template>

    <div v-else class="carregando">
      <div class="esqueleto linha destaque"></div>
      <div class="esqueleto linha"></div>
      <div class="esqueleto linha curta"></div>
      <div class="esqueleto linha"></div>
    </div>
    <ModalSolicitarRemocao
      :aberto="pedindoRemocao"
      :pessoa="pessoa ? { id, nome: pessoa.nome } : null"
      @enviado="aoEnviarRemocao"
      @fechar="pedindoRemocao = false"
    />

    <ModalComplementoPessoa
      :aberto="completando"
      :pessoa-tmdb="pessoaBase"
      :complemento="complemento"
      :sem-tmdb="semTmdb"
      :nome-atual="pessoa?.nome || ''"
      :eh-dublador="ehDublador"
      :perfil="perfilDublador"
      :texto-gerado="biografiaGerada"
      :pessoa-id="id"
      @salvar="salvarComplemento"
      @fechar="completando = false"
    />

    <ModalTransferirDublagens
      :aberto="transferindo"
      :origem="pessoa ? { id: semTmdb ? null : pessoa.id, local: semTmdb ? id.value : null, nome: pessoa.nome, foto: pessoa.foto } : null"
      :obras="dublagens"
      @confirmar="transferirDublagens"
      @fechar="transferindo = false"
    />

    <ModalVozObras
      :voz="vozAberta"
      :nome-pessoa="pessoa?.nome || ''"
      @abrir-obra="abrirObra"
      @abrir-pessoa="abrirPessoa"
      @fechar="vozAberta = null"
    />

    <ModalTituloDublado
      :titulo="tituloAberto"
      :nome-pessoa="pessoa?.nome || ''"
      @abrir-obra="abrirObra"
      @abrir-pessoa="abrirPessoa"
      @fechar="tituloAberto = null"
    />

    <ModalEpisodiosPessoa
      :aberto="Boolean(modalEpisodios)"
      :serie-id="modalEpisodios?.serieId ?? null"
      :temporadas="modalEpisodios?.temporadas ?? []"
      :titulo-serie="modalEpisodios?.titulo ?? ''"
      :pessoa="modalEpisodios && pessoa ? { id: pessoa.id, nome: pessoa.nome, personagem: modalEpisodios.personagem } : null"
      @fechar="modalEpisodios = null"
    />
  </div>

</template>

<style scoped lang="scss">
.ancora-abas { scroll-margin-top: calc(var(--nav-stack-offset) + 72px); }
@media (min-width: 761px) {
  .rodape-foto { position: absolute; top: 100%; left: 0; right: 0; }
}
.credito-foto {
  margin: 8px 0 0; color: var(--muted); font-family: var(--ui); font-size: 11px; text-align: center;
}
.credito-foto a { color: inherit; text-decoration: underline; text-underline-offset: 2px; }
.credito-foto a:hover { color: var(--gold); }
/* "Compartilhar" na linha só no computador: no celular ele está na barra do topo */
@media (max-width: 560px) {
  .hero-actions .so-computador { display: none; }
}

/* ── os dados em colunas com rótulo ── */
.dados-pessoa { gap: 16px 40px; margin-bottom: 16px; }
.dados-pessoa dt { color: var(--muted); font-family: var(--ui); font-size: 11px; font-weight: 800; letter-spacing: 0.12em; text-transform: uppercase; }
.dados-pessoa dd { color: var(--cream); font-family: var(--ui); font-size: 14px; font-weight: 700; }
@media (max-width: 560px) { .dados-pessoa { gap: 16px 24px; } }

/* o voltar do topo a partir do tablet (no celular, a barra flutuante) */
.so-computador-largo { display: none; }

/*
 * O topo no computador: na largura da Início (como as telas de título), a foto e as informações
 * alinhadas em cima, logo abaixo do menu (sem a barra flutuante, que agora é só do celular).
 * Os seletores dobrados vencem o paginas/_pessoa.scss (.ator-page .hero…).
 */
@media (min-width: 561px) {
  .so-computador-largo { display: flex; }
}
@media (min-width: 761px) {
  .hero.hero-pessoa { min-height: 0; padding: 24px 0 56px; }
  .hero.hero-pessoa .hero-inner {
    width: min(var(--largura-conteudo), calc(100% - 2 * var(--margem-lateral)));
    grid-template-columns: 260px minmax(0, 1fr) 320px;
    align-items: start;
    gap: 48px;
  }
  .hero.hero-pessoa .poster { width: 260px; }
  .hero.hero-pessoa .hero-info { max-width: 880px; padding-top: 8px; }
  .ficha-pessoa { align-self: start; margin-top: 8px; }
}
/* o conteúdo embaixo, na mesma largura do topo */
.ator-page .conteudo { width: min(var(--largura-conteudo), calc(100% - 2 * var(--margem-lateral))); }

/* ── o banner: a arte do app no fundo (o resto do topo segue o paginas/_pessoa.scss) ── */
.hero-pessoa .hero-arte {
  position: absolute;
  inset: 0;
  z-index: -2;
  width: 100%;
  height: 100%;
  object-fit: cover;
  -webkit-mask-image: linear-gradient(to bottom, #000 0%, #000 52%, rgba(0, 0, 0, 0.55) 78%, transparent 100%);
  mask-image: linear-gradient(to bottom, #000 0%, #000 52%, rgba(0, 0, 0, 0.55) 78%, transparent 100%);
}
/* o véu: só escurece o topo (o menu) e some embaixo junto com a arte, sem a faixa chapada */
.hero-pessoa .hero-overlay {
  background: linear-gradient(to bottom, rgba(20, 16, 10, 0.45) 0%, rgba(20, 16, 10, 0) 30%, rgba(20, 16, 10, 0.25) 100%);
  -webkit-mask-image: linear-gradient(to bottom, #000 0%, #000 52%, rgba(0, 0, 0, 0.55) 78%, transparent 100%);
  mask-image: linear-gradient(to bottom, #000 0%, #000 52%, rgba(0, 0, 0, 0.55) 78%, transparent 100%);
}
</style>
