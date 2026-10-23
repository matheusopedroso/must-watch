/*
 * Nome → dublador do app, para os nomes sem id (ficha da dublagem) virarem link. Um mapa só para
 * o app inteiro, refeito quando a lista de dubladores muda; a lista é a do cache de 1 dia
 * (stores/dubladores: 0 leituras no dia, 1 quando vence). Regra em utils/destinoPessoa.js.
 *
 *   const mapa = useMapaDeNomes()   // computed(Map)
 */
import { computed } from 'vue'
import { useDubladoresStore } from '@/stores/dubladores'
import { usePessoasStore } from '@/stores/pessoas'
import { mapaDeNomes } from '@/utils/destinoPessoa'

let mapa = null

export function useMapaDeNomes() {
  const dubladores = useDubladoresStore()
  if (!mapa) {
    const pessoas = usePessoasStore()
    mapa = computed(() => mapaDeNomes(dubladores.itens, (id) => pessoas.estaDesativada(id)))
  }
  dubladores.carregar() // com o cache do dia, volta na hora sem ler nada
  return mapa
}
