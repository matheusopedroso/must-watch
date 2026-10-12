/*
 * Pessoa que vem sem foto do TMDB usa a do complemento local (stores/pessoas.js) — a mesma
 * regra nos elencos do episódio e da temporada.
 *
 *   const comFotoLocal = useFotoDoComplemento()
 *   <CartaoPessoa :pessoa="comFotoLocal(p)" />
 */
import { usePessoasStore } from '@/stores/pessoas'

export function useFotoDoComplemento() {
  const pessoasStore = usePessoasStore()
  return (p) => {
    const foto = pessoasStore.fotoFinal(p.id, p.foto)
    return foto === p.foto ? p : { ...p, foto }
  }
}
