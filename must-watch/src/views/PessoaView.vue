<script setup>
/*
 * Página de pessoa: a mesma tela serve /ator/:id e /diretor/:id (o papel muda o rótulo, a aba
 * que abre primeiro e a ordem das abas). Quem carrega é usePessoa; as ações de admin,
 * useAdminPessoa; as regras (mesclar TMDB + complemento, situação, abas), utils/pessoa.js.
 *
 * Sem abas, numa rolagem só (como o Perfil): o topo (foto, dados, biografia, ações e a ficha ao lado)
 * e o conteúdo (components/pessoa/ConteudoPessoa.vue): faixas com limite e "Ver tudo (N)", que leva
 * à lista completa de cada categoria, com rolagem infinita (views/TrabalhosPessoaView.vue). Os
 * endereços antigos das abas (?secao=trabalhos&aba=…) abrem essa lista.
 */
import { useRankingPopular } from '@/composables/useRankingPopular'
import '@/assets/paginas/pessoaPagina.scss' // o CSS das páginas de pessoa (fora do CSS da primeira abertura)
import { computed, defineAsyncComponent, ref, watch, watchEffect } from 'vue'
import { seoPessoa } from '@/utils/seo'
import { useRoute, useRouter } from 'vue-router'
import { useUiStore } from '@/stores/ui'
import { imagem, srcsetFoto } from '@/services/tmdb/imagens'
import { fotoOk, aoFalharFoto } from '@/utils/fotosQuebradas'
import { usePessoa } from '@/composables/usePessoa'
import { useContaStore } from '@/stores/conta'
import { lembrarNomeLatino } from '@/services/nomesLatinos'
import { nomeForaDoLatim } from '@/utils/nomeLatino'
import { useAdminPessoa } from '@/composables/useAdminPessoa'
import { useDublagemDaPessoa } from '@/composables/useDublagemDaPessoa'
import { personagensDoDublador } from '@/utils/personagensDaObra'
import { comVozOriginal } from '@/utils/vozOriginal'
import { useCompartilhar } from '@/composables/useCompartilhar'
import { useCartaoDublador } from '@/composables/useCartaoDublador'
import { useCreditosFicha } from '@/composables/useCreditosFicha'
import { ROTULO_SITUACAO, abasDaPessoa, dadosDaPessoa, linkImdbDaPessoa, opcoesMaisDaPessoa, rotulosDeCreditos, situacaoDaPessoa } from '@/utils/pessoa'
import { voltarOu } from '@/utils/navegacao'
import { origemFoto } from '@/utils/origemFoto'
import { descricaoDublador } from '@/utils/gerarDescricao'
import { nomeDeArquivo } from '@/utils/cartaoCompartilhar'
import IconeApp from '@/components/IconeApp.vue'
import BiografiaPessoa from '@/components/pessoa/BiografiaPessoa.vue'
import CartaoFicha from '@/components/banner/CartaoFicha.vue'
import { fichaDaPessoa, tituloMaisRecente } from '@/utils/detalhesPessoa'
import { useMediaQuery } from '@vueuse/core'
import VozPrincipal from '@/components/pessoa/VozPrincipal.vue'
import ErroCarregar from '@/components/ErroCarregar.vue'
import EsqueletoPessoa from '@/components/pessoa/EsqueletoPessoa.vue'
import ModalSolicitarRemocao from '@/components/ModalSolicitarRemocao.vue'
import ModalTransferirDublagens from '@/components/ModalTransferirDublagens.vue'
import ModalComplementoPessoa from '@/components/ModalComplementoPessoa.vue'
import BarraFlutuante from '@/components/BarraFlutuante.vue'
import ModalAcoes from '@/components/ModalAcoes.vue'
import ConteudoPessoa from '@/components/pessoa/ConteudoPessoa.vue'
import { useDublagensStore } from '@/stores/dublagens'
import { destaquesValidos } from '@/utils/personagensDaObra'
import ModaisTrabalhos from '@/components/pessoa/ModaisTrabalhos.vue'
import CreditoDublagem from '@/components/CreditoDublagem.vue'
import BotaoSeguirDublador from '@/components/pessoa/BotaoSeguirDublador.vue'
import AcaoIcone from '@/components/AcaoIcone.vue'
import { useRecentesStore } from '@/stores/recentes'

const props = defineProps({
  papel: { type: String, default: 'ator' }, // ator | diretor
})
const ehDiretor = props.papel === 'diretor'
const ROTULO_PAPEL = ehDiretor ? 'Diretor' : 'Ator'

const route = useRoute()
const router = useRouter()
const ui = useUiStore()

/* os modais dos trabalhos (obras de uma voz, atores num título, episódios): fecham ao trocar de pessoa */
const modais = ref(null)
const fecharModais = () => modais.value?.fechar()

// página aberta a quem chega pelo link: seguir pede conta no beta, então só aparece para quem tem
const conta = useContaStore()
const dados = usePessoa(props.papel, { aoTrocar: fecharModais })
const { id, semTmdb, pessoa, pessoaBase, complemento, erro, dublagens, perfilDublador, dubladoresDoAtor, vozesAdicionais, carregandoDublagem, tentarDeNovo } = dados

/*
 * SEO (utils/seo.js): "Fulano, voz de Goku e Bob Esponja" e "Voz brasileira de Zoro (One
 * Piece)…" quando a pessoa dubla; ator do TMDB dublado no app: "Quem dubla Fulano no Brasil?".
 * Falha ao carregar: nada muda (as tags do servidor valem).
 */
watchEffect(() => {
  if (pessoa.value?.nome) seoPessoa(pessoa.value, props.papel, dublagens.value, dubladoresDoAtor.value || [])
  // falhou ao carregar: as tags do servidor ficam (functions/previaLink.js). Endereço que não existe
  // já vem do servidor com 404 e noindex; um erro passageiro aqui (rede, o robô do Google) não tira a página da busca
})

/*
 * Os endereços das abas antigas (?secao=trabalhos, ?aba=dublados — links compartilhados, avisos)
 * abrem a lista completa daquela categoria na tela "Ver tudo".
 */
const rotaTrabalhos = (categoria = '') => ({ name: ehDiretor ? 'trabalhos-diretor' : 'trabalhos-ator', params: { id: id.value, categoria } })
if (typeof route.query.aba === 'string' || route.query.secao === 'trabalhos') {
  router.replace(rotaTrabalhos(typeof route.query.aba === 'string' ? route.query.aba : ''))
}

const {
  ehAdmin, desativada, menuAdmin, ocupadoAdmin, opcoesAdmin, escolherAdmin,
  completando, salvarComplemento, transferindo, transferirDublagens,
} = useAdminPessoa(dados)

/* ── situação, dublador ─────────────────────────────────────────────────────── */

const ehDublador = computed(() => dublagens.value.length > 0 || Boolean(perfilDublador.value))
const situacao = computed(() => situacaoDaPessoa(pessoa.value, complemento.value, perfilDublador.value))
// "Abertos por último" na Busca (stores/recentes.js): quando a pessoa carrega, e de novo ao saber que dubla
const recentes = useRecentesStore()
watch(() => [pessoa.value?.id, pessoa.value?.nome, pessoa.value?.foto, ehDublador.value], () => {
  const p = pessoa.value
  if (p?.id && p.nome) recentes.lembrarPessoa({ id: p.id, nome: p.nome, foto: p.foto, papel: props.papel, rotulo: ehDublador.value ? 'Dublador' : ROTULO_PAPEL })
})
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
  pessoa: pessoa.value, creditos: pessoa.value.creditos, dublagens: dublagens.value, titulos: titulosDublados.value, totalTitulos: titulosDublados.value.length,
  direcaoDublagem: creditosFicha.direcao.value, traducao: creditosFicha.traducao.value,
  perfilDublagem: perfilDublagem.value, buscarPerfil: buscarPerfil.value, vozOficial: perfilDublador.value?.vozOficial || [],
}) : []))
/*
 * Nome em outro alfabeto (朝倉あき): o título mostra o latino do TMDB ("Aki Asakura") e o original
 * logo abaixo; o elenco dos títulos passa a usar o mesmo nome sem consultar de novo.
 */
const nomeExibido = computed(() => {
  const p = pessoa.value
  return p?.nomeLatino && nomeForaDoLatim(p.nome) ? p.nomeLatino : p?.nome || ''
})
const apelido = computed(() => {
  const a = String(complemento.value?.apelido || '').trim()
  return a && a !== nomeExibido.value ? a : ''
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
const { vozes: vozesDoAtor, atoresDublados, titulos: titulosDublados } = useDublagemDaPessoa(dubladoresDoAtor, dublagens, vozesAdicionais)
// os personagens que ele dublou: a faixa "Personagens" e a aba no "Ver tudo" (sem leitura: vêm dos títulos)
// na ordem dos títulos mais populares (o ranking chega depois: até lá, a ordem de antes)
const rankingPopular = useRankingPopular()
// "Ordenar" os personagens (só admin): baixa no primeiro uso
const ModalOrdenarPersonagens = defineAsyncComponent(() => import('@/components/pessoa/ModalOrdenarPersonagens.vue'))
// "Trocar imagem" de um personagem (admin, a partir do Ordenar)
const ModalImagemPersonagem = defineAsyncComponent(() => import('@/components/pessoa/ModalImagemPersonagem.vue'))
const trocandoImagem = ref(null) // o personagem (null = fechado)
async function imagemTrocada({ chave, imagem }) {
  trocandoImagem.value = null
  // o modal de ordenar segue aberto: o card dele já mostra a imagem nova
  if (ordenando.value) ordenando.value = ordenando.value.map((p) => (p.chave === chave ? { ...p, imagem } : p))
  useUiStore().avisar('Imagem do personagem trocada ✓')
  await dados.recarregarDublagem(String(id.value)) // a página relê o índice do dublador (com a imagem nova)
}
/* "Ordenar" (admin): os personagens em destaque, gravados no cadastro do dublador */
const ordenando = ref(null) // a lista de personagens aberta no modal (null = fechado)
const salvandoOrdem = ref(false)
async function salvarOrdem(lista) {
  const destaques = destaquesValidos(lista)
  salvandoOrdem.value = true
  try {
    const ok = await useDublagensStore().salvarDestaquesDoDublador(String(id.value), destaques)
    if (!ok) throw new Error('não salvou')
    perfilDublador.value = { ...(perfilDublador.value || {}), personagensDestaque: destaques }
    ordenando.value = null
    useUiStore().avisar('Ordem dos personagens salva ✓')
  } catch {
    useUiStore().avisar('Não deu para salvar a ordem agora. Tente de novo.', { icone: 'aviso' })
  } finally {
    salvandoOrdem.value = false
  }
}
const personagensDublados = computed(() => personagensDoDublador(comVozOriginal(titulosDublados.value, pessoa.value), rankingPopular.value))

/* a imagem para postar (só de quem dubla): o modal e o desenho só baixam no primeiro clique */
const ModalCartaoCompartilhar = defineAsyncComponent(() => import('@/components/ModalCartaoCompartilhar.vue'))
// "Ouvir": as amostras de voz (YouTube) — o modal só baixa ao abrir (components/pessoa/ModalAmostrasVoz.vue)
const ModalAmostrasVoz = defineAsyncComponent(() => import('@/components/pessoa/ModalAmostrasVoz.vue'))
const ouvindo = ref(false)
const jaOuviu = ref(false) // monta o modal no 1º toque e deixa montado (o fechar anima)
const amostrasVoz = computed(() => complemento.value?.amostras || [])
const podeAdicionarAmostra = computed(() => Boolean(conta.usuario?.admin || conta.usuario?.editor))
// o ícone: para todos quando há amostra; para admin e editor, em qualquer dublador (para adicionar)
const mostraOuvir = computed(() => amostrasVoz.value.length > 0 || (podeAdicionarAmostra.value && ehDublador.value))
function abrirAmostras() { jaOuviu.value = true; ouvindo.value = true }
/*
 * "Perfil profissional" (linha da ficha): o quadro da Dublagem Wiki, já no documento da pessoa —
 * abrir não lê nada (components/pessoa/ModalPerfilDublagem.vue, baixado no 1º toque). O admin vê a
 * linha mesmo sem perfil, para buscar na wiki.
 */
const ModalPerfilDublagem = defineAsyncComponent(() => import('@/components/pessoa/ModalPerfilDublagem.vue'))
// "Na dublagem" (linha da ficha): a linha do tempo, com as dublagens que a página já tem
const ModalLinhaDoTempo = defineAsyncComponent(() => import('@/components/pessoa/ModalLinhaDoTempo.vue'))
const vendoLinha = ref(false)
const jaViuLinha = ref(false)
const perfilDublagem = computed(() => complemento.value?.perfilDublagem || null)
const buscarPerfil = computed(() => Boolean(ehAdmin.value && ehDublador.value && !perfilDublagem.value))
const vendoPerfil = ref(false)
const jaViuPerfil = ref(false)
function acaoDaFicha(acao) {
  if (acao === 'perfil-dublagem') { jaViuPerfil.value = true; vendoPerfil.value = true }
  if (acao === 'linha-do-tempo') { jaViuLinha.value = true; vendoLinha.value = true }
  // "Mais recente": abre o título (a página dele)
  if (acao === 'titulo-recente') {
    const t = tituloMaisRecente(titulosDublados.value)
    if (t) router.push({ name: 'detalhes', params: { tipo: t.tipo, id: t.id } })
  }
}
const cartao = useCartaoDublador({ pessoa, dublagens, titulos: titulosDublados, atoresDublados })
const rotulosCreditos = rotulosDeCreditos(ehDiretor)
// direção e tradução das dublagens (fichas das obras), pelo nome: indices/creditosFicha
const creditosFicha = useCreditosFicha(() => pessoa.value?.nome)
const creditosPessoa = computed(() => pessoa.value?.creditos || {})
// as linhas da ficha que chegam depois (dublagem, perfil profissional, direção): esqueleto até lá
const fichaCarregando = computed(() => carregandoDublagem.value || creditosFicha.carregando.value)
const abasPessoa = computed(() => abasDaPessoa({
  rotulos: rotulosCreditos,
  creditos: creditosPessoa.value,
  dublados: atoresDublados.value.length,
  titulos: titulosDublados.value.length,
  personagens: personagensDublados.value.length,
  vozes: vozesDoAtor.value.length,
  dirDublagem: creditosFicha.direcao.value.length,
  traducao: creditosFicha.traducao.value.length,
}))

const ancoraSecoes = ref(null)
// "Mais detalhes" do cartão da ficha: desce até o conteúdo
function abrirDetalhes() {
  ancoraSecoes.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}
// "Ver tudo (N)" de uma faixa: a lista completa da categoria (TrabalhosPessoaView, rolagem infinita)
const verTudo = (categoria) => router.push(rotaTrabalhos(categoria))

/* ── navegação e ações de visitante ─────────────────────────────────────────── */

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

    <ErroCarregar v-if="erro" class="detalhe-erro" :tipo="erro" :o-que="`o ${ROTULO_PAPEL.toLowerCase()}`" @tentar="tentarDeNovo" @voltar="voltar" />

    <template v-else-if="pessoa">
      <!-- o fundo: a arte do app (manchas de luz nas cores dele, public/banners/pessoa.webp, ~10 KB),
           a mesma para todas as pessoas, de ponta a ponta e sumindo no fundo da página como os outros
           banners. A foto desfocada de antes deixava o topo de cada pessoa cinza e borrado. -->
      <!-- foto-cheia: no celular, a foto na largura inteira (paginas/_pessoa.scss) -->
      <section class="hero hero-topo hero-pessoa foto-cheia">
        <img class="hero-arte" src="/banners/pessoa.webp" alt="" aria-hidden="true" fetchpriority="high" />
        <div class="hero-overlay" aria-hidden="true"></div>

        <div class="hero-inner">
          <div class="poster-wrap">
            <!-- a foto é a maior imagem da página (o LCP): baixa primeiro (fetchpriority) e no tamanho da
                 tela — no computador, 260 px: a w342 basta numa tela comum; no celular, a largura inteira
                 (.foto-cheia) numa tela de alta densidade: a w780, nítida (services/tmdb/imagens.js → srcsetFoto) -->
            <img
              v-if="fotoOk(pessoa.foto)"
              referrerpolicy="no-referrer"
              class="poster"
              :class="{ 'is-falecido': situacao === 'falecido' }"
              :src="imagem(pessoa.foto, 'g')"
              :srcset="srcsetFoto(pessoa.foto)"
              sizes="(max-width: 560px) 100vw, 260px"
              fetchpriority="high"
              :alt="`Foto de ${pessoa.nome}`"
              @error="aoFalharFoto($event, pessoa.foto)"
            />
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
            <!-- o apelido pelo qual o público conhece (cadastro do admin: complementoPessoa.js) -->
            <p v-if="apelido" class="nome-original txt-color-muted">({{ apelido }})</p>

            <!-- nascimento (com a idade) e local numa linha discreta, logo abaixo do nome -->
            <!-- os dados em colunas com rótulo, como no Muvy -->
            <dl v-if="dadosPessoa.length" class="dados-pessoa d-flex flex-wrap m-0 p-default radius-sx w-fit-content overflow-hidden">
              <div v-for="d in dadosPessoa" :key="d.rotulo" class="d-grid gap-sx">
                <dt>{{ d.rotulo }}</dt>
                <dd class="m-0">{{ d.valor }}</dd>
              </div>
            </dl>
            <!-- a biografia: quatro linhas e "Mostrar mais" (antes ficava na aba Detalhes) -->
            <BiografiaPessoa :pessoa="pessoa" />
            <!-- ator dublado no app: a voz que mais o dublou (com link para o dublador) -->
            <VozPrincipal :vozes="vozesDoAtor" :total-obras="dubladoresDoAtor.length" :pessoa="pessoa" />

            <!-- ações como na página do título: ícone redondo + rótulo, e o resto no "Mais" -->
            <!-- no computador, só os ícones (o nome vai na dica), como no banner do título -->
            <div class="hero-actions linha-acoes so-icones">
              <!-- seguir: título novo com essa voz vira aviso (o id é o do índice de dubladores) -->
              <BotaoSeguirDublador v-if="ehDublador && conta.acesso" :pessoa="{ id: String(id), nome: pessoa.nome, foto: pessoa.foto || null }" />
              <AcaoIcone v-if="mostraOuvir" rotulo="Ouvir" :titulo="amostrasVoz.length ? 'Amostras de voz' : 'Adicionar amostra de voz'" @click="abrirAmostras">
                <IconeApp nome="ouvir" />
              </AcaoIcone>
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
          <CartaoFicha v-if="fichaAoLado" class="ficha-pessoa" :linhas="fichaPessoa" rotulo="Ficha" :carregando="fichaCarregando" @mais="abrirDetalhes" @acao="acaoDaFicha" />
        </div>
      </section>

      <div class="conteudo">
        <div ref="ancoraSecoes" class="ancora-abas" aria-hidden="true"></div>
        <!-- tudo numa rolagem só: faixas com limite e "Ver tudo (N)" para a lista completa -->
        <ConteudoPessoa
          :key="`conteudo-${id}`"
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
          :perfil-dublagem="perfilDublagem"
          :voz-oficial="perfilDublador?.vozOficial || []"
          :buscar-perfil="buscarPerfil"
          :ficha-carregando="fichaCarregando"
          :carregando-dublagem="carregandoDublagem"
          :categorias="abasPessoa"
          :destaques="perfilDublador?.personagensDestaque || []"
          :pode-ordenar="ehAdmin"
          @ordenar-personagens="ordenando = $event"
          @abrir-voz="modais?.abrirVoz($event)"
          @ver-tudo="verTudo"
          @acao="acaoDaFicha"
        />
        <CreditoDublagem v-if="ehDublador" />
      </div>
      <ModalOrdenarPersonagens
        v-if="ordenando"
        :aberto="Boolean(ordenando)"
        :nome-dublador="pessoa.nome"
        :personagens="ordenando"
        :destaques="perfilDublador?.personagensDestaque || []"
        :salvando="salvandoOrdem"
        @fechar="ordenando = null"
        @salvar="salvarOrdem"
        @trocar-imagem="trocandoImagem = $event"
      />
      <ModalImagemPersonagem
        v-if="trocandoImagem"
        :aberto="Boolean(trocandoImagem)"
        :personagem="trocandoImagem"
        @fechar="trocandoImagem = null"
        @salvo="imagemTrocada"
      />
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

    <!-- o esqueleto no desenho da página (banner, ficha e uma faixa): a troca não pula -->
    <EsqueletoPessoa v-else />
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

    <ModalAmostrasVoz
      v-if="jaOuviu && pessoa"
      :aberto="ouvindo"
      :pessoa-id="id"
      :nome="pessoa.nome"
      :amostras="amostrasVoz"
      :pode-adicionar="podeAdicionarAmostra"
      :pode-tirar="ehAdmin"
      @fechar="ouvindo = false"
    />

    <ModalLinhaDoTempo v-if="jaViuLinha && pessoa" :aberto="vendoLinha" :nome="pessoa.nome" :dublagens="dublagens" @fechar="vendoLinha = false" />

    <ModalPerfilDublagem
      v-if="jaViuPerfil && pessoa"
      :aberto="vendoPerfil"
      :pessoa-id="id"
      :nome="pessoa.nome"
      :perfil="perfilDublagem"
      :titulos="titulosDublados"
      :pode-atualizar="ehAdmin"
      @fechar="vendoPerfil = false"
    />

    <ModalTransferirDublagens
      :aberto="transferindo"
      :origem="pessoa ? { id: semTmdb ? null : pessoa.id, local: semTmdb ? id.value : null, nome: pessoa.nome, foto: pessoa.foto } : null"
      :obras="dublagens"
      :vozes="vozesAdicionais"
      @confirmar="transferirDublagens"
      @fechar="transferindo = false"
    />

    <!-- obras de uma voz, atores num título, episódios numa série (components/pessoa/ModaisTrabalhos.vue) -->
    <ModaisTrabalhos ref="modais" :pessoa="pessoa" />
  </div>

</template>

<style scoped lang="scss">
.ancora-abas { scroll-margin-top: calc(var(--nav-stack-offset) + 72px); }
@media (min-width: 761px) {
  .rodape-foto { position: absolute; top: 100%; left: 0; right: 0; }
}
.credito-foto {
  margin: 8px 0 0; color: var(--muted); font-family: var(--ui); font-size: var(--texto-min); text-align: center;
}
.credito-foto a { color: inherit; text-decoration: underline; text-underline-offset: 2px; }
.credito-foto a:hover { color: var(--gold); }
/* "Compartilhar" na linha só no computador: no celular ele está na barra do topo */
@media (max-width: 560px) {
  .hero-actions .so-computador { display: none; }
}

/* o banner (arte, véu, colunas no computador) e os dados em colunas: paginas/_pessoa.scss, junto com o Estúdio */
</style>
