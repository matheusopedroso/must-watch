import { createRouter, createWebHistory } from 'vue-router'

/*
  Cada tela tem sua própria URL. As telas são carregadas sob demanda
  (import dinâmico), então o app abre mais rápido.
*/
const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    { path: '/', name: 'sessao', component: () => import('@/views/SessaoView.vue') },
    { path: '/busca', name: 'busca', component: () => import('@/views/BuscaView.vue') },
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
    // endereço desconhecido: volta para o início
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
  // ao trocar de tela, sobe para o topo; ao usar o "voltar", mantém a posição.
  // Abrir/fechar um modal só muda a query (?ver=...), então a página fica onde está.
  scrollBehavior(to, from, posicaoSalva) {
    if (to.path === from.path) return false
    return posicaoSalva || { top: 0 }
  },
})

export default router
