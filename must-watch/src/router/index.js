import { createRouter, createWebHistory } from 'vue-router'
import { seoPadrao } from '@/utils/seo'
import { rolagemEntreTelas } from './rolagem'
/*
 * A Início vem junto com o app (não sob demanda): é a tela de quase toda abertura, e assim o
 * código dela baixa em paralelo com o resto, em vez de só depois que o app sobe — no celular
 * fraco, os primeiros cartões saíam ~1 s depois por isso. As outras telas seguem sob demanda.
 */
import InicioView from '@/views/InicioView.vue'
import { useConfigStore } from '@/stores/config'
import { rotaDeAbertura } from '@/utils/aparencia'
import { TIPOS } from '@/utils/midia'
import { preCarregar } from '@/diretivas/preCarregar'
import { useContaStore } from '@/stores/conta'
import { boasVindasPendentes, retornoDoTrakt } from '@/utils/boasVindas'
import { destinoDoConvite, guardarOrigem } from '@/utils/listaEspera'

/*
  Cada tela tem sua própria URL. As telas são carregadas sob demanda
  (import dinâmico), então o app abre mais rápido.
*/
/*
 * meta.semMenuNoCelular: telas com banner (e a Início). No celular o menu do topo não aparece, e
 * ficam só a barra do banner (BarraFlutuante, com a logo) e a barra de baixo (App.vue). Toda tela
 * com BarraFlutuante logo precisa disso, senão as duas logos aparecem juntas.
 */
const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    // Beta fechado: a única tela aberta a quem ainda não tem acesso
    { path: '/entrar', name: 'entrar', meta: { publica: true, title: 'Entrar — Must Watch', robots: 'noindex,nofollow' }, component: () => import('@/views/EntrarView.vue') },
    // endereço curto da bio/posts: /convite/tiktok → lista de espera com a origem; /convite/MW-… → o código
    {
      path: '/convite/:trecho?', name: 'convite', meta: { publica: true },
      redirect: (to) => {
        const { ref } = destinoDoConvite(to.params.trecho || to.query.ref)
        if (ref) guardarOrigem(`?ref=${encodeURIComponent(ref)}`)
        // o convite acabou (nov/2026): o link antigo só guarda a origem e leva ao Google
        return { name: 'entrar' }
      },
    },
    // a "/": a Início para quem está no beta, a vitrine do app para quem não está (views/InicioView.vue)
    { path: '/', name: 'home', meta: { semMenuNoCelular: true, publica: true, menuComConta: true, title: 'Must Watch — filmes e séries com a dublagem brasileira', description: 'Descubra o que assistir, onde assistir e quem dubla cada personagem. Elenco de dublagem, estúdios, redublagens e suas séries num lugar só.' }, component: InicioView },
    { path: '/sessao', name: 'sessao', meta: { title: 'Sessão do dia — Must Watch', robots: 'noindex,nofollow' }, component: () => import('@/views/SessaoView.vue') },
    // "Compartilhar → Must Watch" de outros apps (share_target do manifesto): abre o título ou busca
    { path: '/compartilhado', name: 'compartilhado', meta: { title: 'Abrindo — Must Watch', robots: 'noindex,nofollow' }, component: () => import('@/views/CompartilhadoView.vue') },
    { path: '/busca', name: 'busca', meta: { title: 'Busca — Must Watch', robots: 'noindex,follow' }, component: () => import('@/views/BuscaView.vue') },
    // página da pessoa (ator ou dublador): aberta a quem chega pelo link, sem convite (publica);
    // quem tem acesso ao beta vê o menu normal (menuComConta)
    { path: '/ator/:id', name: 'ator', meta: { semMenuNoCelular: true, publica: true, menuComConta: true, title: 'Filmografia — Must Watch' }, component: () => import('@/views/PessoaView.vue') },
    { path: '/diretor/:id', name: 'diretor', meta: { semMenuNoCelular: true, publica: true, menuComConta: true, title: 'Direção — Must Watch' }, props: { papel: 'diretor' }, component: () => import('@/views/PessoaView.vue') },
    // "Ver tudo" dos trabalhos da pessoa: a lista completa de uma categoria, com rolagem infinita
    { path: '/ator/:id/trabalhos/:categoria?', name: 'trabalhos-ator', meta: { publica: true, menuComConta: true, title: 'Trabalhos — Must Watch' }, props: (r) => ({ papel: 'ator', categoria: String(r.params.categoria || '') }), component: () => import('@/views/TrabalhosPessoaView.vue') },
    { path: '/diretor/:id/trabalhos/:categoria?', name: 'trabalhos-diretor', meta: { publica: true, menuComConta: true, title: 'Trabalhos — Must Watch' }, props: (r) => ({ papel: 'diretor', categoria: String(r.params.categoria || '') }), component: () => import('@/views/TrabalhosPessoaView.vue') },
    { path: '/dubladores', name: 'dubladores', meta: { publica: true, menuComConta: true, title: 'Dubladores brasileiros: vozes e personagens | Must Watch', description: 'Os dubladores brasileiros, os personagens que dublaram e os filmes e séries de cada um.' }, component: () => import('@/views/DubladoresView.vue') },
    { path: '/estudios', name: 'estudios', meta: { publica: true, menuComConta: true, title: 'Estúdios de dublagem brasileiros | Must Watch', description: 'Os estúdios de dublagem do Brasil, os filmes e séries que dublaram e as vozes de cada um.' }, component: () => import('@/views/EstudiosView.vue') },
    { path: '/redublagens', name: 'redublagens', meta: { publica: true, menuComConta: true, title: 'Redublagens: filmes e séries com mais de uma dublagem | Must Watch', description: 'Filmes e séries com mais de uma dublagem brasileira: compare as vozes de cada versão, lado a lado.' }, component: () => import('@/views/RedublagensView.vue') },
    // o bolão do Oscar: só com acesso ao beta (o link de um grupo leva quem não tem para o convite)
    { path: '/bolao/:ano?', name: 'bolao', meta: { title: 'Bolão do Oscar | Must Watch', robots: 'noindex,nofollow' }, component: () => import('@/views/BolaoView.vue') },
    { path: '/premios/:premio?/:ano?', name: 'premios', meta: { publica: true, menuComConta: true, title: 'Indicados e vencedores: Oscar, Globo de Ouro, BAFTA, Emmy e festivais | Must Watch', description: 'Os indicados e vencedores do Oscar, Globo de Ouro, BAFTA, Emmy e dos festivais de Cannes, Veneza e Berlim, de 2000 até hoje, com onde assistir no Brasil.' }, component: () => import('@/views/PremiosView.vue') },
    // o personagem de uma obra e as vozes dele no Brasil (views/PersonagemView.vue)
    { path: '/personagem/:tipo(filme|serie)/:id(\\d+)/:slug', name: 'personagem', meta: { publica: true, menuComConta: true, title: 'Personagem e dublagem | Must Watch' }, component: () => import('@/views/PersonagemView.vue') },
    // "Ver tudo" do estúdio: a grade completa dos títulos (por década) ou dos dubladores (a mesma tela)
    { path: '/estudio/:id/:aba(titulos|dubladores)', name: 'estudio-tudo', meta: { publica: true, menuComConta: true, title: 'Estúdio de dublagem | Must Watch' }, component: () => import('@/views/EstudioView.vue') },
    { path: '/estudio/:id', name: 'estudio', meta: { semMenuNoCelular: true, publica: true, menuComConta: true, title: 'Estúdio de dublagem | Must Watch' }, component: () => import('@/views/EstudioView.vue') },
    {
      // a franquia: a coleção do TMDB (views/FranquiaView.vue), pelo "Ver a franquia" da página do filme
      path: '/franquia/:id(\\d+)',
      name: 'franquia',
      meta: { semMenuNoCelular: true, publica: true, menuComConta: true, title: 'Franquia | Must Watch' },
      component: () => import('@/views/FranquiaView.vue'),
    },
    {
      // uma página especial montada pelo admin (views/EspecialView.vue, utils/especiais.js): aberta a todos
      path: '/especial/:slug',
      name: 'especial',
      meta: { publica: true, menuComConta: true, title: 'Especial | Must Watch' },
      component: () => import('@/views/EspecialView.vue'),
    },
    {
      // uma coleção montada pelo admin (views/ColecaoView.vue, utils/colecoes.js): aberta a todos
      path: '/colecao/:slug',
      name: 'colecao',
      meta: { semMenuNoCelular: true, publica: true, menuComConta: true, title: 'Coleção | Must Watch' },
      component: () => import('@/views/ColecaoView.vue'),
    },
    {
      path: '/serie/:serieId/temporada/:temporada',
      name: 'temporada',
      meta: { semMenuNoCelular: true, publica: true, menuComConta: true, title: 'Temporada | Must Watch' },
      component: () => import('@/views/TemporadaView.vue'),
    },
    {
      path: '/episodio/:serieId/:temporada/:episodio',
      name: 'episodio',
      meta: { semMenuNoCelular: true, publica: true, menuComConta: true, title: 'Episódio | Must Watch' },
      component: () => import('@/views/EpisodioView.vue'),
    },
    // a Tier List de uma franquia ou coleção (utils/tierList.js): /rankear/franquia-1241, /rankear/colecao-terror-80
    // a escolha (Mais → Tier List): as suas e as franquias e coleções do Must Watch
    { path: '/rankear', name: 'tier-lists', meta: { title: 'Tier List — Must Watch', robots: 'noindex,nofollow' }, component: () => import('@/views/TierListsView.vue') },
    { path: '/rankear/:origem', name: 'tier-list', meta: { title: 'Tier List — Must Watch', robots: 'noindex,nofollow' }, component: () => import('@/views/TierListView.vue') },
    { path: '/o-que-ver', name: 'o-que-ver', meta: { title: 'O que ver — Must Watch', description: 'Sem um nome em mente? Responda umas perguntas e receba sugestões de filmes e séries.' }, component: () => import('@/views/OQueVerView.vue') },
    // a antiga Descobrir (links compartilhados e salvos continuam abrindo, com os filtros)
    { path: '/descobrir', redirect: (to) => ({ path: '/novidades', query: to.query, hash: to.hash }) },
    { path: '/novidades', name: 'novidades', meta: { title: 'Novidades — Must Watch', description: 'Novidades nos streamings, dia a dia: filmes que chegaram ao digital e séries com episódio novo.' }, component: () => import('@/views/DescobrirView.vue') },
    // Assistidos virou Perfil → Filmes / Séries; o endereço antigo continua funcionando
    { path: '/assistidos', name: 'assistidos', redirect: { name: 'biblioteca', params: { tipo: 'filmes' } } },
    // Perfil → Filmes / Séries: o que viu, está vendo, pausou ou quer ver, com o status de cada um
    { path: '/perfil/comecados', name: 'comecados', meta: { title: 'Começados no Stremio e no Nuvio — Must Watch', robots: 'noindex,nofollow' }, component: () => import('@/views/ComecadosView.vue') },
    { path: '/perfil/:tipo(filmes|series)', name: 'biblioteca', meta: { title: 'Filmes e séries — Must Watch', robots: 'noindex,nofollow' }, component: () => import('@/views/BibliotecaView.vue'), props: true },
    { path: '/listas', name: 'listas', meta: { title: 'Minhas listas — Must Watch', robots: 'noindex,nofollow' }, component: () => import('@/views/ListasView.vue') },
    {
      path: '/listas/:id',
      name: 'lista',
      meta: { title: 'Lista — Must Watch', robots: 'noindex,nofollow' },
      component: () => import('@/views/ListaDetalheView.vue'),
      props: true,
    },
    // "Vamos ver juntos?": o link que alguém mandou do Quero ver; abre sem conta (utils/juntos.js)
    {
      path: '/juntos/:id',
      name: 'juntos',
      meta: { publica: true, title: 'Vamos ver juntos? — Must Watch', robots: 'noindex,nofollow' },
      component: () => import('@/views/JuntosView.vue'),
      props: true,
    },
    // lista que alguém tornou pública: abre pelo link mesmo sem conta (publica)
    {
      path: '/lista/:id',
      name: 'lista-publica',
      meta: { publica: true, menuComConta: true, title: 'Lista — Must Watch', robots: 'noindex,follow' },
      component: () => import('@/views/ListaPublicaView.vue'),
      props: true,
    },
    // Administração: moldura própria (AdminLayout: menu lateral, sem o menu e o rodapé do app —
    // meta.semNavegacao + meta.molduraAdmin) + uma tela por ferramenta. Só admin (meta.admin).
    {
      path: '/admin',
      component: () => import('@/views/admin/AdminLayout.vue'),
      meta: { admin: true, semNavegacao: true, molduraAdmin: true, robots: 'noindex,nofollow' },
      children: [
        { path: '', name: 'admin', meta: { title: 'Administração — Must Watch', subtitulo: 'o que precisa de você e os atalhos' }, component: () => import('@/views/admin/AdminPainelView.vue') },
        { path: 'dublagens', name: 'importacao-lote', meta: { title: 'Importar dublagens — Must Watch', subtitulo: 'importar dublagens em lote' }, component: () => import('@/views/admin/ImportacaoLoteView.vue') },
        { path: 'nomes', name: 'nomes-dubladores', meta: { title: 'Nomes dos dubladores — Must Watch', subtitulo: 'grafias da wiki e do DubLanet: para quem vai cada nome' }, component: () => import('@/views/admin/NomesDubladoresView.vue') },
        { path: 'dubladores', name: 'completar-dubladores', meta: { title: 'Completar dubladores — Must Watch', subtitulo: 'completar dados pela wiki' }, component: () => import('@/views/admin/CompletarDubladoresView.vue') },
        { path: 'auditoria', name: 'auditoria', meta: { title: 'Auditoria — Must Watch', subtitulo: 'o que a automação não importou' }, component: () => import('@/views/admin/AuditoriaView.vue') },
        { path: 'base-de-dados', name: 'base-dados', meta: { title: 'Base de dados — Must Watch', subtitulo: 'números da dublagem e espaço ocupado' }, component: () => import('@/views/admin/BaseDadosView.vue') },
        { path: 'colecoes', name: 'admin-colecoes', meta: { title: 'Coleções — Must Watch', subtitulo: 'franquias e temáticas da faixa da Início' }, component: () => import('@/views/admin/ColecoesView.vue') },
        { path: 'fila-dublagem', name: 'fila-dublagem', meta: { title: 'Fila de dublagem — Must Watch', subtitulo: 'o que importar primeiro' }, component: () => import('@/views/admin/FilaDublagemView.vue') },
        { path: 'especiais', name: 'admin-especiais', meta: { title: 'Especiais — Must Watch', subtitulo: 'páginas temáticas para divulgar' }, component: () => import('@/views/admin/EspeciaisView.vue') },
        { path: 'divulgacao', name: 'divulgacao', meta: { title: 'Divulgação — Must Watch', subtitulo: 'cartões, convites e lista de espera' }, component: () => import('@/views/admin/DivulgacaoView.vue') },
        { path: 'analise', name: 'analise', meta: { title: 'Análise — Must Watch', subtitulo: 'de onde vem o consumo do Firestore' }, component: () => import('@/views/admin/AnaliseView.vue') },
        { path: 'desempenho', name: 'desempenho', meta: { title: 'Desempenho — Must Watch', subtitulo: 'o que os testadores sentem no aparelho' }, component: () => import('@/views/admin/DesempenhoView.vue') },
        // os endereços antigos de Convites e Lista de espera abrem as abas da Divulgação
        // com o nome antigo: uma aba aberta antes da mudança ainda navega por ele (era um erro no Sentry)
        { path: 'lista-espera', name: 'lista-espera', redirect: { name: 'divulgacao', query: { aba: 'lista' } } },
        { path: 'testadores', name: 'testadores', meta: { title: 'Testadores — Must Watch', subtitulo: 'quem está usando o beta' }, component: () => import('@/views/admin/TestadoresView.vue') },
        { path: 'relatos', name: 'relatos', meta: { title: 'Relatos — Must Watch', subtitulo: 'o que os testadores mandaram' }, component: () => import('@/views/admin/RelatosView.vue') },
        { path: 'editores', name: 'editores', meta: { title: 'Editores — Must Watch', subtitulo: 'o que os editores fizeram e pediram' }, component: () => import('@/views/admin/EditoresView.vue') },
        { path: 'remocoes', name: 'remocoes', meta: { title: 'Remoções — Must Watch', subtitulo: 'pedidos de remoção' }, component: () => import('@/views/admin/RemocoesView.vue') },
        { path: 'sugestoes', name: 'sugestoes', meta: { title: 'Sugestões — Must Watch', subtitulo: 'sugestões dos usuários' }, component: () => import('@/views/admin/SugestoesView.vue') },
        { path: 'convites', name: 'convites', redirect: { name: 'divulgacao', query: { aba: 'convites' } } },
        { path: 'registro', name: 'registro', meta: { title: 'Registro de ações — Must Watch', subtitulo: 'o que foi resolvido nas filas, e o desfazer' }, component: () => import('@/views/admin/RegistroView.vue') },
        { path: 'sistema', name: 'sistema', meta: { title: 'Sistema — Must Watch', subtitulo: 'integrações (Pluto, avisos, Trakt) e o modo de teste' }, component: () => import('@/views/admin/SistemaView.vue') },
      ],
    },
    // primeiro acesso, depois do código de convite (EntrarView); sem o menu do app
    // a prévia na moldura de celular do Admin (o editor de especiais, o "Publicar como coleção"): só
    // admin, com o menu do app em volta (como a página fica para quem tem conta)
    { path: '/previa/:tipo(especial|colecao)', name: 'previa', meta: { admin: true, previa: true, title: 'Prévia — Must Watch', robots: 'noindex,nofollow' }, component: () => import('@/views/PreviaView.vue') },
    { path: '/boas-vindas', name: 'boas-vindas', meta: { semNavegacao: true, title: 'Boas-vindas — Must Watch', robots: 'noindex,nofollow' }, component: () => import('@/views/BoasVindasView.vue') },
    // guia de instalar (rodapé, link mandado aos testadores): aberta mesmo sem convite, com o menu para quem tem
    { path: '/instalar', name: 'instalar', meta: { publica: true, menuComConta: true, title: 'Instalar o Must Watch', description: 'Como instalar o Must Watch no celular ou no computador.' }, component: () => import('@/views/InstalarView.vue') },
    { path: '/sobre', name: 'sobre', meta: { publica: true, menuComConta: true, title: 'Sobre o Must Watch — beta', description: 'O Must Watch é um app de filmes e séries com a dublagem brasileira no centro. Saiba como ajudar no beta.' }, component: () => import('@/views/SobreView.vue') },
    { path: '/vozes', name: 'vozes', meta: { title: 'Vozes que você segue — Must Watch', robots: 'noindex,nofollow' }, component: () => import('@/views/VozesSeguidasView.vue') },
    { path: '/jogo-da-voz', name: 'jogo-voz', meta: { title: 'Jogo da voz — Must Watch', robots: 'noindex,nofollow' }, component: () => import('@/views/JogoVozView.vue') },
    { path: '/retrospectiva', name: 'retrospectiva', meta: { title: 'Retrospectiva — Must Watch', robots: 'noindex,nofollow' }, component: () => import('@/views/RetrospectivaView.vue') },
    // por enquanto só o admin (os planos ainda não estão à venda); quem não é volta para os Ajustes
    { path: '/planos', name: 'planos', meta: { admin: true, title: 'Planos — Must Watch', robots: 'noindex,nofollow' }, component: () => import('@/views/PlanosView.vue') },
    { path: '/ajustes', name: 'ajustes', meta: { title: 'Ajustes — Must Watch', robots: 'noindex,nofollow' }, component: () => import('@/views/AjustesView.vue') },
    {
      path: '/titulo/:tipo/:id',
      name: 'detalhes',
      meta: { semMenuNoCelular: true, publica: true, menuComConta: true, title: 'Filme ou série | Must Watch' },
      // os dados do título já saem enquanto o código da página baixa (link direto, recarga):
      // antes, a consulta ao TMDB só começava depois. Com o cache, a página pega a mesma resposta.
      beforeEnter: (to) => {
        if (TIPOS[to.params.tipo] && !to.query.temporada) preCarregar({ tipo: to.params.tipo, id: to.params.id })
      },
      component: () => import('@/views/DetalhesView.vue'),
    },
    // o elenco completo do título (a lista com busca e filtros; a aba Elenco mostra os cards): a mesma página,
    // no modo "só elenco" (DetalhesView → soElenco), com a mesma carga e os mesmos modais
    {
      path: '/titulo/:tipo/:id/elenco',
      name: 'elenco',
      meta: { semMenuNoCelular: true, publica: true, menuComConta: true, title: 'Elenco | Must Watch' },
      beforeEnter: (to) => {
        if (TIPOS[to.params.tipo]) preCarregar({ tipo: to.params.tipo, id: to.params.id })
      },
      component: () => import('@/views/DetalhesView.vue'),
    },
    // endereço desconhecido: avisa (antes voltava para a Início, e o Google via um "soft 404")
    { path: '/:pathMatch(.*)*', name: 'nao-encontrada', meta: { publica: true, menuComConta: true, title: 'Página não encontrada | Must Watch', robots: 'noindex,follow' }, component: () => import('@/views/NaoEncontradaView.vue') },
  ],
  // ao trocar de tela, sobe para o topo; ao usar o "voltar", mantém a posição.
  // voltar devolve a posição quando a tela já tem altura para ela (router/rolagem.js)
  scrollBehavior: rolagemEntreTelas,
})

/*
 * Tela de abertura (Perfil → Aparência): quem escolheu outra tela abre nela em vez da Início.
 * Só na PRIMEIRA navegação da sessão e só quando se chega em "/" — depois disso, clicar em
 * Início tem de levar à Início, e um link compartilhado para "/" também. `abriu` é o que
 * garante isso: a troca acontece uma vez e nunca mais.
 */
let abriu = false
router.beforeEach((to) => {
  if (abriu) return true
  abriu = true
  // ?abrir= (atalho do ícone, ex.: "/?abrir=hoje") quer a Início, não a tela de abertura
  if (to.path !== '/' || to.query.volta || to.query.abrir) return true
  // a tela de abertura escolhida é de quem está no beta; o visitante fica na vitrine
  if (!useContaStore().acesso) return true
  const destino = rotaDeAbertura(useConfigStore().aparencia, useContaStore().plano)
  return destino === '/' ? true : { path: destino, replace: true }
})

// Volta do Trakt (/ajustes?trakt=…): para a seção Conta, onde o cartão conclui a conexão —
// ou para as boas-vindas, se a pessoa conectou de lá (utils/boasVindas.js)
router.beforeEach((to) => (to.name === 'ajustes' && retornoDoTrakt(to.query, boasVindasPendentes())) || true)

// Links antigos compartilhados pelo app usavam ?ver=filme:123. Migra silenciosamente para a página.
router.beforeEach((to) => {
  const ver = typeof to.query.ver === 'string' ? to.query.ver : ''
  const [tipo, id] = ver.split(':')
  if (!TIPOS[tipo] || !/^\d+$/.test(id)) return true

  const query = { ...to.query }
  delete query.ver
  return { name: 'detalhes', params: { tipo, id }, query }
})

/*
 * Beta fechado: sem acesso (admin ou convite resgatado), vai para /entrar.
 * Quem já entrou antes passa na hora (acesso salvo no navegador); o App
 * confere com o Firebase logo depois. Só visitante novo espera a verificação.
 */
router.beforeEach(async (to) => {
  if (to.meta.publica) return true
  const conta = useContaStore()
  if (conta.acesso) return true
  if (!conta.verificada) await conta.atualizar()
  if (conta.acesso) return true
  return { name: 'entrar', query: to.fullPath !== '/' ? { volta: to.fullPath } : {} }
})

/*
 * Administração: só entra quem tem a claim admin. Aqui sempre confere com o
 * Firebase (não vale o acesso salvo no navegador). As regras do Firestore
 * continuam sendo a proteção de verdade; isto é para a tela não abrir à toa.
 */
router.beforeEach(async (to) => {
  if (!to.matched.some((r) => r.meta.admin)) return true
  const conta = useContaStore()
  if (!conta.verificada) await conta.atualizar()
  return conta.usuario?.admin ? true : { name: 'ajustes' }
})

/*
 * SEO da rota (utils/seo.js): título, description, robots e canônico do route.meta. As páginas com
 * dados (título, pessoa, estúdio…) trocam pelos delas quando carregam. Só a ?query ou o #hash mudou
 * (aba, seção): é a mesma página, e o que ela já pôs fica.
 */
router.afterEach((to, from) => {
  if (from.matched.length && to.path === from.path) return
  seoPadrao(to.meta || {})
})

export default router
