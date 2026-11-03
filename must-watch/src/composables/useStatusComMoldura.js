/*
 * A moldura do status nos cartões (visto, vendo, pausado…), só no que tem a ver com você: "para
 * assistir" só quando você guardou o título (Quero ver ou alguma lista) — sugestão nova não ganha
 * moldura, senão ela contornaria a página inteira. A regra de cada status é utils/statusTitulo.js.
 * Quem usa: FaixaTitulos.vue, colecao/PaginaColecao.vue e especial/SecaoEspecial.vue (a grade).
 *
 *   const statusDe = useStatusComMoldura(() => itens.value)   // (item) → status | null
 */
import { useListasStore } from '@/stores/listas'
import { useStatusDosTitulos } from '@/composables/useStatusDosTitulos'

export function useStatusComMoldura(obterItens) {
  const listas = useListasStore()
  const { statusDe } = useStatusDosTitulos(obterItens)
  return function statusComMoldura(item) {
    const s = statusDe(item)
    if (!s || (s.id === 'para-assistir' && !listas.estaEmQueroVer(item.chave) && !listas.estaEmAlgumaLista(item.chave))) return null
    return s
  }
}
