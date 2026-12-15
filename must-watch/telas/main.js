/*
 * As telas do admin abertas com DADOS DE MENTIRA (sem banco, sem rede): o scripts/conferirTelas.mjs abre cada uma
 * no Playwright, confere que abriu sem erro e tira o print. O CI roda a cada push (ci.yml → "Telas").
 * Por quê (dez/2026): a prévia isolada pegou o modal "Importar dublagem" quebrando ao abrir antes de chegar ao app.
 *   /lote?sim&rodando   ImportacaoLoteView (o lote parado ou rodando, com a simulação)
 *   /modal?semwiki      ModalImportarDublagem (a wiki acha páginas, ou não acha e a aba vai para o DubLanet)
 *   /modal?admin        o mesmo, como admin (a prévia com "Só LOCAL", pendência e vozes adicionais)
 *   /lote-dublanet      o cartão "Lote do DubLanet" do painel (?pausado: pausado)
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
}
const anime = { chave: 'serie:46260', tipo: 'serie', id: 46260, titulo: 'Naruto', tituloOriginal: 'NARUTO -ナルト-', ano: '2002', idioma: 'ja', generoIds: [16], elenco: [], elencoSecundario: [] }

const caminho = location.pathname.replace(/\/$/, '') || '/lote'
const Tela = (await (telas[caminho] || telas['/lote'])()).default
// as rotas com nome que as telas linkam (RouterLink por nome quebra sem elas)
const vazio = { render: () => null }
const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: Tela }, { path: '/titulo/:tipo/:id', name: 'detalhes', component: vazio }, { path: '/admin/auditoria', name: 'auditoria', component: vazio }] })
const App = {
  render: () => h('div', { class: 'admin', style: 'padding:24px;max-width:1100px' }, [
    caminho === '/modal' ? h(Tela, { aberto: true, midia: anime }) : h(Tela),
  ]),
}
const pinia = createPinia()
const app = createApp(App).use(pinia).use(router)
if (new URLSearchParams(location.search).has('admin')) {
  const { useContaStore } = await import('@/stores/conta')
  useContaStore(pinia).usuario = { admin: true, acesso: true }
}
app.mount('#app')
// a consulta da página (?aba=, ?fonte=…) vai para a rota: as telas leem a aba e os filtros dela
const consulta = Object.fromEntries([...new URLSearchParams(location.search)].filter(([k]) => !['admin', 'sim', 'rodando', 'semwiki', 'pausado'].includes(k)))
await router.push({ path: '/', query: consulta })
window.__telaPronta = true
