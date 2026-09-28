import { createRouter, createWebHistory } from 'vue-router'
import { TIPOS } from '@/utils/midia'

/*
  Cada tela tem sua própria URL. As telas são carregadas sob demanda
  (import dinâmico), então o app abre mais rápido.
*/
const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    { path: '/', name: 'home', component: () => import('@/views/HomeView.vue') },
    { path: '/sessao', name: 'sessao', component: () => import('@/views/SessaoView.vue') },
    { path: '/busca', name: 'busca', component: () => import('@/views/BuscaView.vue') },
    { path: '/ator/:id', name: 'ator', component: () => import('@/views/AtorView.vue') },
    {
      path: '/episodio/:serieId/:temporada/:episodio',
      name: 'episodio',
      component: () => import('@/views/EpisodioView.vue'),
    },
    {
      path: '/assistidos',
      name: 'assistidos',
      component: () => import('@/views/AssistidosView.vue'),
    },
    { path: '/listas', name: 'listas', component: () => import('@/views/ListasView.vue') },
    {
      path: '/listas/:id',
      name: 'lista',
      component: () => import('@/views/ListaDetalheView.vue'),
      props: true,
    },
    { path: '/ajustes', name: 'ajustes', component: () => import('@/views/AjustesView.vue') },
    {
      path: '/titulo/:tipo/:id',
      name: 'detalhes',
      component: () => import('@/views/DetalhesView.vue'),
    },
    // endereço desconhecido: volta para o início
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
  // ao trocar de tela, sobe para o topo; ao usar o "voltar", mantém a posição.
  scrollBehavior(to, from, posicaoSalva) {
    if (to.path === from.path) return false
    return posicaoSalva || { top: 0 }
  },
})

// Links antigos compartilhados pelo app usavam ?ver=filme:123. Migra silenciosamente para a página.
router.beforeEach((to) => {
  const ver = typeof to.query.ver === 'string' ? to.query.ver : ''
  const [tipo, id] = ver.split(':')
  if (!TIPOS[tipo] || !/^\d+$/.test(id)) return true

  const query = { ...to.query }
  delete query.ver
  return { name: 'detalhes', params: { tipo, id }, query }
})

export default router
