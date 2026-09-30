/*
 * Carregado com --import antes dos testes: ensina o Node a resolver o alias "@/"
 * do Vite e troca o Firebase por um stub (os testes não acessam a rede nem o banco).
 */
import { register } from 'node:module'

register('./resolver.mjs', import.meta.url)
