/*
 * As telas do admin abertas com DADOS DE MENTIRA (sem banco, sem rede): o scripts/conferirTelas.mjs abre cada uma
 * no Playwright, confere que abriu sem erro e tira o print. O CI roda a cada push (ci.yml → "Telas").
 * Por quê (dez/2026): a prévia isolada pegou o modal "Importar dublagem" quebrando ao abrir antes de chegar ao app.
 *   /lote?sim&rodando   ImportacaoLoteView (o lote parado ou rodando, com a simulação)
 *   /modal?semwiki      ModalImportarDublagem (a wiki acha páginas, ou não acha e a aba vai para o DubLanet)
 *   /modal?admin        o mesmo, como admin (a prévia com "Só LOCAL", pendência e vozes adicionais)
 *   /lote-dublanet      o cartão "Lote do DubLanet" do painel (?pausado: pausado)
 *   /lote-dublanet-manual a aba "Lote do DubLanet" (a fila à mão, com a função de mentira)
 *   /titulos-dublados  "Títulos dublados" da pessoa (o botão Filtros, o Ano por década)
 *   /elenco-cards       a aba Elenco em cards do título (o carrossel de 20, com a fotinha do dublador)
 *   /sobre              a página Sobre (de onde vêm os dados e o obrigado às comunidades)
 *   /completar-dubladores  Completar dubladores (a lista "Sem foto: para completar à mão")
 *   /consertar-nomes    o modal "Consertar nomes" (com dubladores de mentira, alguns de nome errado)
 *   /dubladores-titulo  a aba Dubladores do título (os dubladores em cards, com a fotinha do ator)
 *   /consertar-estudios o modal "Consertar estúdios" (nomes que não são estúdio: colado, rótulo, canal, suspeito)
 *   /juntar-estudios    o modal "Juntar estúdios" (com estúdios de mentira: grafias e parecidos)
 *   /comecados          a página Começados (títulos abertos no Stremio/Nuvio, de mentira)
 *   /limpar-sem-obras   o modal "Limpar sem obras" (cadastros com 0 títulos, cada um com o que tem de verdade)
 *   /auditoria          a Auditoria em abas (?aba=conferir&fonte=dublanet: o que o lote importou)
 * Os dados: telas/falsos/ (e os aliases em telas/vite.config.mjs).
 */
import { createApp, h } from 'vue'
import { createPinia } from 'pinia'
import { createRouter, createMemoryHistory } from 'vue-router'
import '@fontsource-variable/archivo/wght.css'
import '@/assets/main.scss'
import '@/assets/admin.css'

const telas = {
  '/lote': () => import('@/views/admin/ImportacaoLoteView.vue'),
  '/modal': () => import('@/components/ModalImportarDublagem.vue'),
  '/lote-dublanet': () => import('@/components/admin/LoteDublanetAdmin.vue'),
  '/auditoria': () => import('@/views/admin/AuditoriaView.vue'),
  '/topo-admin': () => import('@/views/admin/AdminLayout.vue'),
  '/elenco-cards': () => import('@/components/titulo/AbaElencoCards.vue'),
  '/dubladores-titulo': () => import('@/components/titulo/AbaDubladores.vue'),
  '/titulos-dublados': () => import('@/components/pessoa/AbaTitulosDublados.vue'),
  '/lote-dublanet-manual': () => import('@/components/admin/LoteDublanetManual.vue'),
  '/sobre': () => import('@/views/SobreView.vue'),
  '/banner-lancamento': () => import('@/components/BannerEscolhas.vue'),
  '/editar-estudio': () => import('@/components/ModalEditarEstudio.vue'),
  '/transferir-estudio': () => import('@/components/ModalTransferirEstudio.vue'),
  '/completar-dubladores': () => import('@/views/admin/CompletarDubladoresView.vue'),
  '/consertar-nomes': () => import('@/components/admin/ModalConsertarNomes.vue'),
  '/limpar-sem-obras': () => import('@/components/admin/ModalLimparSemObras.vue'),
  '/comecados': () => import('@/views/ComecadosView.vue'),
  '/juntar-estudios': () => import('@/components/admin/ModalJuntarEstudios.vue'),
  '/consertar-estudios': () => import('@/components/admin/ModalConsertarEstudios.vue'),
}
const anime = { chave: 'serie:46260', tipo: 'serie', id: 46260, titulo: 'Naruto', tituloOriginal: 'NARUTO -ナルト-', ano: '2002', idioma: 'ja', generoIds: [16], elenco: [], elencoSecundario: [] }

const caminho = location.pathname.replace(/\/$/, '') || '/lote'
// Completar dubladores: a última lista e os já vistos, como se a busca automática já tivesse passado
if (caminho === '/completar-dubladores') {
  const { ESTADO_COMPLETAR, VISTOS_COMPLETAR } = await import('./falsos/completar.js')
  localStorage.setItem('mustwatch:completar-dubladores', JSON.stringify(ESTADO_COMPLETAR))
  localStorage.setItem('mustwatch:completar-dubladores-vistos-v3', JSON.stringify(VISTOS_COMPLETAR))
}
const Tela = (await (telas[caminho] || telas['/lote'])()).default
// as rotas com nome que as telas linkam (RouterLink por nome quebra sem elas)
const vazio = { render: () => null }
// o topo do admin: o RouterView dele mostraria a própria tela de novo; o menu linka as telas do admin por nome
const { MENU_ADMIN } = await import('@/utils/adminMenu')
const doMenu = caminho === '/topo-admin'
  ? [...new Set(MENU_ADMIN.flatMap((s) => s.itens.map((i) => i.para?.name)).filter((n) => n && n !== 'auditoria'))].map((name) => ({ path: `/m/${name}`, name, component: vazio }))
  : []
const router = createRouter({ history: createMemoryHistory(), routes: [...doMenu, { path: '/', component: doMenu.length ? vazio : Tela }, { path: '/inicio', name: 'home', component: vazio }, { path: '/m/importacao-lote', name: 'importacao-lote', component: vazio }, { path: '/titulo/:tipo/:id', name: 'detalhes', component: vazio }, { path: '/admin/auditoria', name: 'auditoria', component: vazio }, { path: '/titulo/:tipo/:id/elenco', name: 'elenco', component: vazio }, { path: '/ator/:id', name: 'ator', component: vazio }, { path: '/entrar', name: 'entrar', component: vazio }, { path: '/dubladores', name: 'dubladores', component: vazio }, { path: '/sobre', name: 'sobre', component: vazio }, { path: '/ajustes', name: 'ajustes', component: vazio }] })
const App = {
  render: () => h('div', { class: 'admin', style: 'padding:24px;max-width:1100px' }, [
    caminho === '/topo-admin' ? h(Tela) : caminho === '/modal' ? h(Tela, { aberto: true, midia: anime }) : ['/consertar-nomes', '/limpar-sem-obras', '/juntar-estudios', '/consertar-estudios'].includes(caminho) ? h(Tela, { aberto: true }) : caminho === '/titulos-dublados' ? h(Tela, { titulos: titulosFalsos, nomePessoa: 'Fulano' }) : caminho === '/elenco-cards' ? h(Tela, { midia: midiaElenco, podeEditar: new URLSearchParams(location.search).has('admin') }) : caminho === '/dubladores-titulo' ? h(Tela, { midia: midiaElenco }) : caminho === '/transferir-estudio' ? h(Tela, { aberto: true, origem: { id: 'tecnisom', nome: 'Tecnisom' }, obras: [{ chave: 'filme:1', titulo: 'Os Caça-Fantasmas', ano: '1984', poster: null }] }) : caminho === '/editar-estudio' ? h(Tela, { aberto: true }) : caminho === '/banner-lancamento' ? h(Tela, { telaCheia: true, midias: BANNER_FALSO }) : h(Tela),
  ]),
}
// o banner da Início: um lançamento nos cinemas (utils/lancamentos.js) e uma sugestão
const BANNER_FALSO = [
  { chave: 'filme:1', tipo: 'filme', id: 1, titulo: 'Grande Estreia', ano: '2026', poster: '/p.jpg', fundo: '/f.jpg', nota: 7.9, votos: 120, sinopse: 'Um lançamento nos cinemas.', generoIds: [28], emCartaz: true },
  { chave: 'filme:2', tipo: 'filme', id: 2, titulo: 'Clássico Sorteado', ano: '1999', poster: '/p.jpg', fundo: '/f.jpg', nota: 8.1, votos: 900, sinopse: 'Uma sugestão.', generoIds: [18] },
]
const pinia = createPinia()
const app = createApp(App).use(pinia).use(router)
// a aba Elenco em cards: a dublagem de mentira entra no store como se tivesse sido lida
let midiaElenco = null
const titulosFalsos = caminho === '/titulos-dublados' ? (await import('./falsos/titulos.js')).TITULOS_FALSOS : []
if (caminho === '/elenco-cards' || caminho === '/dubladores-titulo') {
  const { MIDIA_ELENCO, DUBLAGEM_ELENCO } = await import('./falsos/elenco.js')
  const { useDublagensStore } = await import('@/stores/dublagens')
  useDublagensStore(pinia).usarLido(MIDIA_ELENCO.chave, DUBLAGEM_ELENCO)
  midiaElenco = MIDIA_ELENCO
}
if (caminho === '/consertar-nomes') {
  const { useDubladoresStore } = await import('@/stores/dubladores')
  useDubladoresStore(pinia).itens = (await import('./falsos/nomes.js')).DUBLADORES_COM_NOME_ERRADO
}
if (caminho === '/juntar-estudios') {
  // a lista "carregada agora" (antes de criar o store: ele lê a data ao nascer e não busca de novo)
  localStorage.setItem('mustwatch:estudios-cache-atualizado', String(Date.now()))
  const { useEstudiosStore } = await import('@/stores/estudios')
  const estudios = useEstudiosStore(pinia)
  const e = (id, nome, obras) => ({ id, nome, obras, desativado: false, logo: '', localizacao: '', fundacao: '', situacao: 'ativo', vozes: 0 })
  estudios.itens = [e('iyuno-brasil', 'Iyuno Brasil', 40), e('iyuno-brazil', 'Iyuno Brazil', 38), e('master-sound', 'Master Sound', 300),
    e('mastersound', 'Mastersound', 11), e('universal-cinergia-dubbing', 'Universal Cinergia Dubbing', 23), e('universal-cinergia', 'Universal Cinergia', 4),
    e('audio-corp', 'Audio Corp', 50), e('audio-news', 'Audio News', 60)]
}
if (caminho === '/consertar-estudios') {
  localStorage.setItem('mustwatch:estudios-cache-atualizado', String(Date.now()))
  const { useEstudiosStore } = await import('@/stores/estudios')
  const e = (id, nome, obras, logo = '') => ({ id, nome, obras, desativado: false, logo, localizacao: '', fundacao: '', situacao: 'ativo', vozes: 0 })
  useEstudiosStore(pinia).itens = [e('herbert-richers', 'Herbert Richers', 900), e('herbert-richerssabor', 'Herbert RichersSabor da Paixão é um filme de 2000 protagonizado por Penélope Cruz.', 1),
    e('netflix', 'Netflix', 3), e('globo', 'Globo', 4), e('temporada-7', 'Temporada 7', 1), e('um-novato-na-mafia', 'Um Novato na Máfia', 1),
    e('input-arte-sonora', 'Input Arte Sonora', 1), e('video-dub', 'Video Dub', 10), e('delart', 'Delart', 812, 'https://logo')]
}
if (caminho === '/limpar-sem-obras') {
  const { useDubladoresStore } = await import('@/stores/dubladores')
  useDubladoresStore(pinia).itens = (await import('./falsos/semObras.js')).DUBLADORES_SEM_OBRAS
}
if (new URLSearchParams(location.search).has('admin')) {
  const { useContaStore } = await import('@/stores/conta')
  useContaStore(pinia).usuario = { admin: true, acesso: true }
}
app.mount('#app')
// a consulta da página (?aba=, ?fonte=…) vai para a rota: as telas leem a aba e os filtros dela
const consulta = Object.fromEntries([...new URLSearchParams(location.search)].filter(([k]) => !['admin', 'sim', 'rodando', 'semwiki', 'pausado'].includes(k)))
await router.push({ path: '/', query: consulta })
window.__telaPronta = true
