/*
 * O código das duas telas da "/" (views/InicioView.vue). O import() fica num lugar só para o
 * main.js pedir a Início cedo (quem tem acesso) e a InicioView reaproveitar a mesma promessa.
 */
export const CARREGAR_INICIO = () => import('@/views/HomeView.vue')
export const CARREGAR_VITRINE = () => import('@/views/VitrineView.vue')
