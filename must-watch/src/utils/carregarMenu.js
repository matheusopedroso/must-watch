/*
 * O menu do app (components/TabBar.vue: o topo, a barra de baixo, os avisos e o perfil) num import
 * só, para o App.vue e o main.js pedirem o MESMO (o navegador baixa uma vez). Só quem tem conta vê
 * o menu: o main.js começa a baixar já na abertura de quem está no beta (classe com-acesso).
 */
export const carregarMenu = () => import('@/components/TabBar.vue')
