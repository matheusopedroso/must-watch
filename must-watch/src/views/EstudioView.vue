<script setup>
/*
 * Página do estúdio de dublagem, no padrão da página do dublador:
 *   /estudio/:id            o topo (dados e ficha) e as faixas "Títulos dublados" e "Dubladores",
 *                           cada uma com "Ver tudo";
 *   /estudio/:id/:aba       o "Ver tudo" (rota estudio-tudo): o topo das telas (TopoPagina) com as
 *                           abas à direita e a grade completa — títulos por década, ou dubladores.
 * Quem carrega é useEstudio (o mesmo nas duas); admin, useAdminEstudio; o modal de dubladores de um
 * título, useDubladoresDaObra; as fotos, useFotosDubladores; as regras, utils/estudio.js.
 */
import EstadoVazio from '@/components/EstadoVazio.vue'
import '@/assets/paginas/pessoaPagina.scss' // o CSS das páginas de pessoa (fora do CSS da primeira abertura)
import '@/assets/components/_voz-modal.scss' // só nas telas que usam (fora do CSS da primeira abertura)
import { computed, ref, watch, watchEffect } from 'vue'
import { seoEstudio } from '@/utils/seo'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { useMediaQuery } from '@vueuse/core'
import { imagem } from '@/services/tmdb/imagens'
import { useUiStore } from '@/stores/ui'
import { useContaStore } from '@/stores/conta'
import { useEstudio } from '@/composables/useEstudio'
import { useAdminEstudio } from '@/composables/useAdminEstudio'
import { useDubladoresDaObra } from '@/composables/useDubladoresDaObra'
import { useFotosDubladores } from '@/composables/useFotosDubladores'
import { useListaPesquisavel } from '@/composables/useListaPesquisavel'
import { useCompartilhar } from '@/composables/useCompartilhar'
import {
  ABAS_ESTUDIO, ROTULO_SITUACAO_ESTUDIO as ROTULO_SITUACAO, abasDoEstudio, fichaDoEstudio, partirFicha, resumoDoEstudio, separarDatas, gruposPorDecada, linkDoSite,
  obrasDoDublador, porAnoDecrescente, resumoDecadas as decadasDe, situacaoDoEstudio,
} from '@/utils/estudio'
import { voltarOu } from '@/utils/navegacao'
import { descricaoEstudio } from '@/utils/gerarDescricao'
import { idDaPessoa } from '@/utils/pessoaLocal'
import IconeApp from '@/components/IconeApp.vue'
import ErroCarregar from '@/components/ErroCarregar.vue'
import Abas from '@/components/Abas.vue'
import BuscaLista from '@/components/BuscaLista.vue'
import BarraFlutuante from '@/components/BarraFlutuante.vue'
import BotaoCarregarMais from '@/components/BotaoCarregarMais.vue'
import CabecalhoPainel from '@/components/CabecalhoPainel.vue'
import RetratoVoz from '@/components/pessoa/RetratoVoz.vue'
import { cardsDosMarcantes, rotaPersonagem } from '@/utils/personagensDaObra'
import FaixaObrasPessoa from '@/components/pessoa/FaixaObrasPessoa.vue'
import CabecalhoSecao from '@/components/CabecalhoSecao.vue'
import TrilhoComSetas from '@/components/TrilhoComSetas.vue'
import TopoPagina from '@/components/TopoPagina.vue'
import BotaoVoltar from '@/components/BotaoVoltar.vue'
import { plural } from '@/utils/midia'
import FiltroTipo from '@/components/FiltroTipo.vue'
import FotoPessoa from '@/components/FotoPessoa.vue'
import ModalBiografia from '@/components/ModalBiografia.vue'
import AcaoIcone from '@/components/AcaoIcone.vue'
import CartaoFicha from '@/components/banner/CartaoFicha.vue'
import SinopseBanner from '@/components/banner/SinopseBanner.vue'
import ModalAcoes from '@/components/ModalAcoes.vue'
import CreditoDublagem from '@/components/CreditoDublagem.vue'
import ModalBase from '@/components/ModalBase.vue'
import ModalTransferirEstudio from '@/components/ModalTransferirEstudio.vue'
import ModalEditarEstudio from '@/components/ModalEditarEstudio.vue'
import ModalDubladoresEstudio from '@/components/ModalDubladoresEstudio.vue'
import EsqueletoPessoa from '@/components/pessoa/EsqueletoPessoa.vue'
import { numero } from '@/utils/numeros'

const router = useRouter()
const ui = useUiStore()
const conta = useContaStore()

const dados = useEstudio()
const { id, estudo, obras, dubladores, equipe, marcantes, erro, carregando, tituloPorChave, tentarDeNovo } = dados
const {
  ehAdmin, desativado, alternandoDesativado, menuAdmin, opcoesAdmin, escolherAdmin,
  editando, salvandoEdicao, salvarEdicao, transferindo, salvandoTransferencia, transferirDublagens,
} = useAdminEstudio(dados)

/* "Editar estúdio" pelo "⋮" da lista (/estudios): chega com ?editar=1 e abre a edição assim que o
   estúdio carregar (o ?editar sai do endereço) */
const route = useRoute()
watch([() => route.query.editar, estudo, ehAdmin], ([editar, atual, admin]) => {
  if (!editar || !atual || !admin) return
  editando.value = true
  const { editar: _fora, ...resto } = route.query
  router.replace({ query: resto })
}, { immediate: true })

// SEO (utils/seo.js): "Delart: estúdio de dublagem, títulos e dubladores" e os dados estruturados
// (slug que não existe: o servidor já responde 404 com noindex — functions/previaLink.js)
watchEffect(() => {
  // já carregado (com ou sem títulos): menos de 3 títulos vira noindex, como no HTML do servidor
  if (estudo.value?.nome && !carregando.value && !erro.value) seoEstudio({ id: id.value, nome: estudo.value.nome, titulos: obras.value.length, dubladores: dubladores.value.length })
  // falhou ao carregar: as tags do servidor ficam (functions/previaLink.js). Endereço que não existe
  // já vem do servidor com 404 e noindex; um erro passageiro aqui (rede, o robô do Google) não tira a página da busca
})

const situacao = computed(() => situacaoDoEstudio(estudo.value))
const linkSite = computed(() => linkDoSite(estudo.value?.site))
const descricaoGerada = computed(() => descricaoEstudio(estudo.value?.nome, obras.value, dubladores.value))

/* ── página e "Ver tudo" ──────────────────────────────────── */

// página ou "Ver tudo" (mesmo padrão da pessoa: TrabalhosPessoaView)
const verTudo = computed(() => route.name === 'estudio-tudo')
const abaEstudio = computed({
  get: () => (ABAS_ESTUDIO.includes(String(route.params.aba)) ? String(route.params.aba) : 'titulos'),
  set: (aba) => router.replace({ name: 'estudio-tudo', params: { id: id.value, aba } }),
})
const abasEstudio = computed(() => abasDoEstudio(obras.value.length, dubladores.value.length))
const abaAtual = computed(() => abasEstudio.value.find((a) => a.id === abaEstudio.value) || null)
const ROTULOS_ABA = { titulos: 'Títulos dublados', dubladores: 'Dubladores' }
const rotuloAba = computed(() => ROTULOS_ABA[abaEstudio.value] || ROTULOS_ABA.titulos)
const verTudoDe = (aba) => router.push({ name: 'estudio-tudo', params: { id: id.value, aba } })
const paginaDoEstudio = computed(() => ({ name: 'estudio', params: { id: id.value } }))

// as faixas da página: os títulos do mais novo ao mais antigo e os dubladores com mais títulos
const LIMITE_FAIXA = 20
const titulosDaFaixa = computed(() => porAnoDecrescente(obras.value))
const infoDoTitulo = (o) => (o.totalDubladores ? plural(o.totalDubladores, 'dublador', 'dubladores') : o.ano || '')
const dubladoresDaFaixa = computed(() => dubladores.value.slice(0, LIMITE_FAIXA))

// a cara da casa: os 12 personagens com foto que mais voltam ali, escolhidos no servidor
// (utils/personagensDaObra.js → marcantesDoEstudio); a faixa só com 3+ (sem "Ver tudo")
const personagensDaFaixa = computed(() => cardsDosMarcantes(marcantes.value, tituloPorChave.value))
const abrirPersonagem = (p) => { const r = rotaPersonagem(p.obra, p.nomeNaObra); if (r) router.push(r) }

/* ── títulos: linha do tempo, mais recentes primeiro, por década ────────────── */

const tipoTitulos = ref('todos')
const filtroTitulosUtil = computed(() => obras.value.some((o) => o.tipo === 'filme') && obras.value.some((o) => o.tipo === 'serie'))
const listaTitulos = useListaPesquisavel(computed(() => porAnoDecrescente(obras.value)), {
  textoDe: (o) => [o.titulo, o.ano],
  filtro: (o) => tipoTitulos.value === 'todos' || o.tipo === tipoTitulos.value,
  porPagina: 48, // 8 linhas da grade de 6
})
watch(tipoTitulos, () => listaTitulos.voltarAoInicio())
const decadasVisiveis = computed(() => gruposPorDecada(listaTitulos.visiveis.value, listaTitulos.filtrados.value))
const resumoDecadas = computed(() => decadasDe(listaTitulos.filtrados.value))

/* dubladores de um título (modal ao tocar no card) */
const { obraAberta, dubladoresObra, carregandoDubladores, abrirObra, fonteDaObra } = useDubladoresDaObra()

/* ── dubladores que trabalharam no estúdio (do mesmo índice, sem leitura extra) ── */

const titulosDoDublador = (d) => d.obras.map((c) => tituloPorChave.value.get(c)?.titulo).filter(Boolean)
const listaDubladores = useListaPesquisavel(dubladores, {
  textoDe: (d) => [d.nome, ...titulosDoDublador(d)],
  porPagina: 48,
})
// o principal título do dublador no estúdio, embaixo do retrato
const primeiroTitulo = (d) => titulosDoDublador(d)[0] || ''
// as fotos: as da grade do "Ver tudo" e as da faixa da página
const { fotoDe } = useFotosDubladores(computed(() => (verTudo.value ? listaDubladores.visiveis.value : dubladoresDaFaixa.value)))

// trocar de estúdio recomeça buscas e filtro
watch(id, () => {
  tipoTitulos.value = 'todos'
  listaTitulos.limpar()
  listaDubladores.limpar()
})

function abrirDublador(d) {
  const pessoaId = idDaPessoa(d)
  if (pessoaId) router.push({ name: 'ator', params: { id: pessoaId } })
}
function abrirDubladorDaObra(dublador) {
  obraAberta.value = null
  abrirDublador(dublador)
}

/* obras do dublador neste estúdio (modal ao tocar no card) */
const dubladorAberto = ref(null)
const obrasDoDubladorAberto = computed(() => obrasDoDublador(dubladorAberto.value, tituloPorChave.value))
function abrirObraDoDublador(obra) {
  dubladorAberto.value = null
  ui.abrirDetalhes(obra)
}
function abrirPerfilDoDublador() {
  const d = dubladorAberto.value
  dubladorAberto.value = null
  abrirDublador(d)
}

/* ── descrição ("Ler mais"), voltar, compartilhar ───────────────────────────── */

const descricaoAberta = ref(false)
function abrirDescricao() {
  if (estudo.value?.descricao || fichaDoModal.value.length) descricaoAberta.value = true
}

/* ── o banner no padrão da pessoa: dados em colunas e a ficha à direita (só no computador) ── */
const fichaAoLado = useMediaQuery('(min-width: 761px)')
// as datas da wiki chegam coladas: uma por linha aqui (utils/estudio.js → separarDatas)
const emLinha = (texto) => separarDatas(texto)
  .split(/\s*\n+\s*/).filter(Boolean).join(' · ')
const dadosEstudio = computed(() => [
  estudo.value?.fundacao && { rotulo: 'Fundação', valor: emLinha(estudo.value.fundacao) },
  estudo.value?.encerramento && { rotulo: 'Encerramento', valor: emLinha(estudo.value.encerramento) },
  estudo.value?.localizacao && { rotulo: 'Local', valor: emLinha(estudo.value.localizacao) },
  // renomeado ou juntado: os nomes antigos (services/firebase/estudios.js → nomesAntigos)
  estudo.value?.nomesAntigos?.length && { rotulo: estudo.value.nomesAntigos.length > 1 ? 'Nomes anteriores' : 'Nome anterior', valor: estudo.value.nomesAntigos.join(', ') },
].filter(Boolean))
// a ficha no padrão da do dublador (utils/estudio.js → fichaDoEstudio), só com o que a página já leu
const fichaEstudio = computed(() => fichaDoEstudio({
  situacao: situacao.value, estudo: estudo.value, obras: obras.value, dubladores: dubladores.value,
  equipe: equipe.value,
}))
// o cartão com as mesmas 5 linhas do dublador; o resto vai para o "Mais detalhes"
const fichaPartida = computed(() => partirFicha(fichaEstudio.value))
// o modal leva o que não coube no cartão (computador) ou a ficha inteira (celular, sem cartão)
const fichaDoModal = computed(() => (fichaAoLado.value ? fichaPartida.value.resto : fichaEstudio.value))
const resumoCelular = computed(() => resumoDoEstudio({ obras: obras.value, dubladores: dubladores.value }))
// "Auge" abre os títulos por década (o gráfico do "Ver tudo")
const acaoDaFicha = (acao) => { if (acao === 'decadas') verTudoDe('titulos') }

// volta se veio de outra tela do app; chegou por link de fora, vai para '/busca' (utils/navegacao.js)
const voltar = () => voltarOu(router, conta.acesso ? '/busca' : '/estudios') // visitante: a Busca é do beta

// a folha nativa do celular ou, sem ela, copiar o link (utils/compartilharLink.js)
const compartilharNativo = useCompartilhar()
function compartilhar() {
  if (estudo.value) compartilharNativo({ titulo: estudo.value.nome, texto: `Veja ${estudo.value.nome} no Must Watch` })
}
</script>

<template>
  <div class="detalhes-page ator-page estudio-page">
    <BarraFlutuante
      v-if="!verTudo"
      :titulo="estudo?.nome"
      titulo-fallback="Estúdio"
      so-celular
      :compartilhar-desabilitado="!estudo"
      @voltar="voltar"
      @compartilhar="compartilhar"
    />

    <ErroCarregar v-if="erro" class="detalhe-erro" :tipo="erro" o-que="o estúdio" @tentar="tentarDeNovo" @voltar="voltar" />

    <template v-else-if="estudo">
      <template v-if="!verTudo">
      <!-- o banner no padrão da página da pessoa (paginas/_pessoa.scss → .hero-pessoa): a arte do
           app no fundo, o logo no lugar da foto, as informações e a ficha à direita -->
      <section class="hero hero-topo hero-pessoa">
        <img class="hero-arte" src="/banners/pessoa.webp" alt="" aria-hidden="true" fetchpriority="high" />
        <div class="hero-overlay" aria-hidden="true"></div>

        <div class="hero-inner">
          <div class="poster-wrap">
            <div class="poster poster-estudio" :class="{ 'is-encerrado': situacao === 'encerrado' }">
              <img v-if="estudo.logo" :src="estudo.logo" :alt="`Logo de ${estudo.nome}`" referrerpolicy="no-referrer" />
              <svg v-else viewBox="0 0 64 64" aria-hidden="true">
                <path d="M10 58h44" />
                <path d="M14 58V25l18-13 18 13v33" />
                <path d="M9 25h46" />
                <path d="M20 58V39h24v19" />
                <path d="M22 31h4M30 31h4M38 31h4" />
                <path d="M25 39v19M39 39v19" />
              </svg>
            </div>
          </div>

          <div class="hero-info">
            <!-- computador: o voltar fica aqui (a barra flutuante é só do celular) -->
            <button class="banner-voltar so-computador-largo" type="button" @click="voltar">
              <IconeApp nome="seta-esquerda" />Voltar
            </button>
            <div class="etiquetas">
              <RouterLink class="tipo-label tipo-link" :to="{ name: 'estudios' }" title="Ver todos os estúdios">Estúdio de dublagem</RouterLink>
              <span class="situacao-label" :class="situacao === 'encerrado' ? 'falecido' : 'ativo'">{{ ROTULO_SITUACAO[situacao] }}</span>
              <span v-if="ehAdmin && desativado" class="desativada-label" title="Não aparece no seletor de estúdios">Desativado</span>
              <small v-if="ehAdmin" class="id-admin" title="Id do estúdio">{{ estudo.id }}</small>
            </div>

            <h1 class="titulo-pagina" :class="{ 'titulo-longo': (estudo.nome || '').length > 40 }">{{ estudo.nome }}</h1>

            <!-- os dados em colunas com rótulo, como na pessoa -->
            <dl v-if="dadosEstudio.length" class="dados-pessoa d-flex flex-wrap m-0 p-default radius-sx w-fit-content overflow-hidden">
              <div v-for="d in dadosEstudio" :key="d.rotulo" class="d-grid gap-sx">
                <dt>{{ d.rotulo }}</dt>
                <dd class="m-0">{{ d.valor }}</dd>
              </div>
            </dl>
            <!-- no celular, a ficha em uma linha; tocar abre o "Sobre o estúdio" com ela inteira -->
            <button v-if="!fichaAoLado && resumoCelular" type="button" class="resumo-celular d-flex align-center gap-sx m-b-default p-0" @click="descricaoAberta = true">
              <span>{{ resumoCelular }}</span>
              <IconeApp nome="seta-direita" aria-hidden="true" />
            </button>

            <!-- a descrição: três linhas e "Mostrar mais" (o mesmo dos banners) -->
            <SinopseBanner v-if="estudo.descricao" :texto="estudo.descricao" />

            <!-- ações só com o ícone (o nome vai na dica), como na pessoa e no título -->
            <div class="hero-actions linha-acoes so-icones">
              <AcaoIcone v-if="linkSite" rotulo="Site oficial" :href="linkSite" titulo="Site oficial do estúdio"><IconeApp nome="externo" /></AcaoIcone>
              <AcaoIcone v-if="estudo.fonte?.url" rotulo="Dublagem Wiki" :href="estudo.fonte.url" titulo="Ver na Dublagem Wiki"><IconeApp nome="wiki" /></AcaoIcone>
              <!-- no celular, compartilhar já está na barra do topo -->
              <AcaoIcone class="so-computador" rotulo="Compartilhar" @click="compartilhar"><IconeApp nome="compartilhar" /></AcaoIcone>
              <AcaoIcone v-if="ehAdmin" rotulo="Editar" titulo="Ações de admin" :carregando="alternandoDesativado" @click="menuAdmin = true"><IconeApp nome="editar" /></AcaoIcone>
            </div>
          </div>

          <!-- computador: a ficha no cartão à direita; "Mais detalhes" abre a descrição inteira -->
          <CartaoFicha v-if="fichaAoLado" class="ficha-pessoa" :linhas="fichaPartida.cartao" rotulo="Ficha do estúdio" :com-mais="Boolean(estudo.descricao || fichaPartida.resto.length)" @mais="abrirDescricao" @acao="acaoDaFicha" />
        </div>
      </section>

      <!-- as faixas, como na página do dublador: cada uma com "Ver tudo" (a grade completa) -->
      <div class="conteudo">
        <FaixaObrasPessoa
          v-if="titulosDaFaixa.length"
          id="estudio-titulos"
          titulo="Títulos dublados"
          icone="tela"
          :obras="titulosDaFaixa"
          :info="infoDoTitulo"
          :total="obras.length"
          @ver-tudo="verTudoDe('titulos')"
        />
        <EstadoVazio v-else compacto texto="Nenhum título cadastrado para este estúdio ainda." />

        <!-- os personagens mais marcantes dublados aqui, com o rosto; tocar abre a página do personagem -->
        <section v-if="personagensDaFaixa.length >= 3" class="bloco-pessoa" aria-labelledby="estudio-personagens-titulo">
          <CabecalhoSecao id="estudio-personagens" titulo="Personagens marcantes" :setas="false">
            <template #icone><span class="cabecalho-secao-icone" aria-hidden="true"><IconeApp nome="pessoa" /></span></template>
          </CabecalhoSecao>
          <TrilhoComSetas como-faixa rotulo="Personagens dublados no estúdio">
            <RetratoVoz
              v-for="p in personagensDaFaixa"
              :key="p.chave"
              :title="`${p.nome} em ${p.obra.titulo}${p.outras ? ` e mais ${p.outras}` : ''}`"
              :nome="p.nome"
              :foto="p.imagem"
              :selo="''"
              :resumo="p.outras ? `${p.obra.titulo} +${p.outras}` : p.obra.titulo"
              @click="abrirPersonagem(p)"
            />
          </TrilhoComSetas>
        </section>

        <section v-if="dubladoresDaFaixa.length" class="bloco-pessoa" aria-labelledby="estudio-dubladores-titulo">
          <CabecalhoSecao id="estudio-dubladores" titulo="Dubladores" :setas="false">
            <template #icone><span class="cabecalho-secao-icone" aria-hidden="true"><IconeApp nome="microfone" /></span></template>
            <template #acao>
              <button class="cabecalho-secao-link" type="button" @click="verTudoDe('dubladores')">Ver tudo ({{ numero(dubladores.length) }})</button>
            </template>
          </CabecalhoSecao>
          <!-- o retrato com quantos títulos no estúdio; tocar abre os títulos dele aqui (modal) -->
          <TrilhoComSetas como-faixa rotulo="Dubladores do estúdio">
            <RetratoVoz
              v-for="d in dubladoresDaFaixa"
              :key="d.id || d.local"
              :nome="d.nome"
              :foto="fotoDe(d) || ''"
              :total="d.obras.length"
              :resumo="primeiroTitulo(d)"
              :title="`Ver os títulos de ${d.nome} no estúdio`"
              @click="dubladorAberto = d"
            />
          </TrilhoComSetas>
        </section>

        <CreditoDublagem :url="estudo.fonte?.url || ''" />
      </div>
      </template>

      <!-- "Ver tudo": o topo das telas com as abas à direita e a grade completa -->
      <template v-else>
      <TopoPagina :titulo="rotuloAba" :resumo="abaAtual ? `${estudo.nome} · ${plural(abaAtual.total, 'item', 'itens')}` : estudo.nome">
        <template #voltar><BotaoVoltar :para="paginaDoEstudio" :rotulo="estudo.nome" /></template>
        <template v-if="abasEstudio.length > 1" #direita>
          <Abas v-model="abaEstudio" :abas="abasEstudio" rotulo="Seções do estúdio" direita />
        </template>
      </TopoPagina>

      <div class="conteudo">

        <!-- Títulos dublados no estúdio (dubladores no modal) -->
        <section v-if="abaEstudio === 'titulos'" class="painel filmografia-painel">
          <CabecalhoPainel rotulo="Títulos dublados" :total="listaTitulos.filtrados.value.length" singular="título" plural="títulos">
            <button
              v-if="ehAdmin && obras.length"
              class="transferir-dublagens"
              type="button"
              title="Passar estas dublagens para outro estúdio (duplicado, nome errado)"
              @click="transferindo = true"
            >
              <IconeApp nome="trocar" />
              Transferir
            </button>
            <FiltroTipo v-if="filtroTitulosUtil" v-model="tipoTitulos" />
          </CabecalhoPainel>

          <BuscaLista v-model="listaTitulos.busca.value" :aproximado="listaTitulos.aproximado.value" placeholder="Buscar por título ou ano" rotulo="Buscar nos títulos" />

          <!-- trajetória do estúdio: títulos por década -->
          <div v-if="resumoDecadas.length > 1 && !listaTitulos.busca.value" class="decadas d-flex align-end gap-sx p-bl-sx p-i-default m-b-default radius-default overflow-x-auto" aria-label="Títulos por década">
            <div v-for="d in resumoDecadas" :key="d.decada" class="decada-col" :title="`${d.total} ${d.total === 1 ? 'título' : 'títulos'} nos anos ${d.decada}`">
              <span class="decada-barra"><span :style="{ height: `${Math.max(d.pct, 6)}%` }" /></span>
              <small>{{ d.rotulo }}</small>
            </div>
          </div>

          <template v-for="g in decadasVisiveis" :key="g.decada ?? 'sem'">
            <h3 class="decada-titulo m-t-default m-b-sx">{{ g.rotulo }} <span class="m-l-sx">{{ g.total }}</span></h3>
            <!-- o pôster com quantos dubladores no canto; tocar abre os dubladores (modal) -->
            <div class="grade-trabalhos">
              <RetratoVoz
                v-for="t in g.itens"
                :key="t.chave"
                formato="poster"
                :nome="t.titulo"
                :foto="t.poster || ''"
                :selo="`${t.totalDubladores} ${t.totalDubladores === 1 ? 'dublador' : 'dubladores'}`"
                :resumo="[t.ano, t.tipo === 'serie' ? 'Série' : 'Filme'].filter(Boolean).join(' · ')"
                :title="`Ver os dubladores de ${t.titulo}`"
                @click="abrirObra(t)"
              />
            </div>
          </template>
          <p v-if="!listaTitulos.visiveis.value.length" class="vazio">
            {{ obras.length ? `Nenhum título encontrado${listaTitulos.busca.value ? ' para essa busca' : ' para este filtro'}.` : 'Nenhum título cadastrado para este estúdio ainda.' }}
          </p>

          <BotaoCarregarMais v-if="listaTitulos.restantes.value > 0" :restantes="listaTitulos.restantes.value" :automatico="true" @carregar="listaTitulos.carregarMais()" />
        </section>

        <!-- Dubladores que trabalharam no estúdio -->
        <section v-if="abaEstudio === 'dubladores'" class="painel filmografia-painel">
          <CabecalhoPainel rotulo="Dubladores" :total="listaDubladores.filtrados.value.length" singular="dublador" plural="dubladores" />

          <BuscaLista v-model="listaDubladores.busca.value" :aproximado="listaDubladores.aproximado.value" placeholder="Buscar por dublador ou título" rotulo="Buscar nos dubladores" />

          <!-- o retrato em pé com quantos títulos no estúdio; tocar abre os títulos dele aqui (modal) -->
          <div v-if="listaDubladores.visiveis.value.length" class="grade-trabalhos">
            <RetratoVoz
              v-for="d in listaDubladores.visiveis.value"
              :key="d.id || d.local"
              :nome="d.nome"
              :foto="fotoDe(d) || ''"
              :total="d.obras.length"
              :resumo="primeiroTitulo(d)"
              :title="`Ver os títulos de ${d.nome} no estúdio`"
              @click="dubladorAberto = d"
            />
          </div>
          <EstadoVazio v-else compacto texto="Nenhum dublador encontrado para essa busca." />

          <BotaoCarregarMais v-if="listaDubladores.restantes.value > 0" :restantes="listaDubladores.restantes.value" :automatico="true" @carregar="listaDubladores.carregarMais()" />
        </section>

        <CreditoDublagem :url="estudo.fonte?.url || ''" />
      </div>
      </template>

      <ModalAcoes
        :aberto="menuAdmin"
        :titulo="estudo.nome"
        :subtitulo="`Estúdio · ${estudo.id}`"
        :opcoes="opcoesAdmin"
        @escolher="escolherAdmin"
        @fechar="menuAdmin = false"
      />
      <ModalBiografia :aberto="descricaoAberta" rotulo="Sobre o estúdio" :titulo="estudo.nome" :texto="estudo.descricao" @fechar="descricaoAberta = false">
        <!-- o resto da ficha (o que não coube nas 5 linhas do cartão) -->
        <dl v-if="fichaDoModal.length" class="ficha-tecnica">
          <div v-for="l in fichaDoModal" :key="l.rotulo">
            <dt>{{ l.rotulo }}</dt>
            <dd>{{ l.valor }}</dd>
          </div>
        </dl>
      </ModalBiografia>
    </template>

    <EsqueletoPessoa v-else-if="carregando" quadrado />

    <ModalEditarEstudio
      :aberto="editando"
      :estudo="estudo"
      :salvando="salvandoEdicao"
      :texto-gerado="descricaoGerada"
      @fechar="editando = false"
      @salvar="salvarEdicao"
    />

    <ModalBase :aberto="Boolean(dubladorAberto)" :camada="250" rotulo="Títulos do dublador" @fechar="dubladorAberto = null">
      <template v-if="dubladorAberto">
        <div class="voz-modal-topo">
          <FotoPessoa :foto="fotoDe(dubladorAberto)" :pessoa-id="idDaPessoa(dubladorAberto)" :alt="dubladorAberto.nome" :tamanho="64" />
          <div>
            <h2 class="voz-modal-nome">{{ dubladorAberto.nome }}</h2>
            <p class="voz-modal-sub">
              {{ obrasDoDubladorAberto.length }} {{ obrasDoDubladorAberto.length === 1 ? 'título' : 'títulos' }} na {{ estudo?.nome }}
            </p>
          </div>
        </div>

        <div class="voz-modal-lista">
          <button
            v-for="o in obrasDoDubladorAberto"
            :key="o.chave"
            class="voz-modal-item"
            type="button"
            @click="abrirObraDoDublador(o)"
          >
            <img v-if="o.poster" :src="imagem(o.poster, 'm')" :alt="`Pôster de ${o.titulo}`" loading="lazy" />
            <div v-else class="voz-modal-sem-poster" aria-hidden="true"></div>
            <div class="voz-modal-info">
              <strong>{{ o.titulo }}</strong>
              <span>{{ [o.ano, o.tipo === 'serie' ? 'Série' : 'Filme'].filter(Boolean).join(' · ') }}</span>
              <span v-if="o.papeis.length" class="voz-modal-extra">{{ o.papeis.join(' · ') }}</span>
            </div>
            <IconeApp nome="seta-direita" class="voz-modal-seta" />
          </button>
        </div>

        <button
          v-if="idDaPessoa(dubladorAberto)"
          class="btn-principal voz-modal-perfil w-full"
          type="button"
          @click="abrirPerfilDoDublador"
        >Ver página de {{ dubladorAberto.nome }}</button>
      </template>
    </ModalBase>

    <ModalTransferirEstudio
      :aberto="transferindo"
      :origem="estudo"
      :obras="obras"
      :salvando="salvandoTransferencia"
      @confirmar="transferirDublagens"
      @fechar="transferindo = false"
    />

    <ModalDubladoresEstudio
      :aberto="Boolean(obraAberta)"
      :obra="obraAberta"
      :lista="dubladoresObra"
      :carregando="carregandoDubladores"
      :fonte="fonteDaObra()"
      @abrir="abrirDubladorDaObra"
      @fechar="obraAberta = null"
    />
  </div>
</template>

<style scoped lang="scss">

/* só do Estúdio */

.estudio-page .desativada-label { padding: 4px 8px; border-radius: 999px; border: 1px solid rgba(var(--erro-rgb), .5); color: var(--erro); font-family: var(--ui); font-size: 0.75rem; font-weight: 800; letter-spacing: .1em; text-transform: uppercase; }
.estudio-page .poster-estudio {
  display: grid;
  place-items: center;
  color: var(--gold);
  background:
    radial-gradient(circle at 50% 30%, rgba(var(--gold-rgb),0.16), transparent 55%),
    var(--ink-2);
}
.estudio-page .poster-estudio { overflow: hidden; }
.estudio-page .tipo-link { text-decoration: none; }
.estudio-page .tipo-link:hover { color: var(--gold); border-color: var(--gold); }
.estudio-page .poster-estudio img { width: 82%; height: 82%; object-fit: contain; }
.estudio-page .poster-estudio.is-encerrado img { filter: grayscale(100%); }
/* o logo num quadro quadrado (a foto da pessoa é 2:3; logo em pé sobrava fundo) */
.estudio-page .hero-pessoa .poster-estudio { aspect-ratio: 1; }
.resumo-celular {
  border: 0; background: none; color: var(--cream); cursor: pointer;
  font-family: var(--ui); font-size: 0.875rem; font-weight: 700; text-align: left;
}
.resumo-celular :deep(svg) { width: 16px; height: 16px; flex: none; color: var(--muted); }
/* "Compartilhar" na linha só no computador: no celular ele está na barra do topo */
@media (max-width: 560px) {
  .hero-actions .so-computador { display: none; }
}
.estudio-page .poster-estudio svg {
  width: 76px;
  height: 76px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.35;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.decadas { height: 88px; background: rgba(var(--cream-rgb), 0.03); }
.decada-col { flex: 1 0 34px; display: grid; justify-items: center; gap: 4px; height: 100%; grid-template-rows: 1fr auto; }
.decada-barra { display: flex; align-items: flex-end; width: 100%; max-width: 28px; height: 100%; }
.decada-barra span { width: 100%; border-radius: 6px 6px 2px 2px; background: linear-gradient(180deg, var(--gold), rgba(var(--gold-rgb), 0.45)); }
.decada-col small { color: var(--muted); font-size: 0.75rem; font-weight: 700; }
.decada-titulo { font-family: var(--display); font-size: 0.9375rem; font-weight: 700; }
.decada-titulo span { color: var(--muted); font-family: var(--ui); font-size: 0.75rem; }
</style>
