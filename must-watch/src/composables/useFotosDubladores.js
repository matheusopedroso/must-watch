/*
 * Foto de dubladores de um índice (lista que pode vir sem foto). A ordem:
 * complemento local (prevalece quando marcado "Meu", e é a única de quem não tem TMDB) >
 * foto copiada no índice > foto buscada no TMDB.
 *
 *   const { fotoDe } = useFotosDubladores(listaVisivel)   // ref/computed com quem está na tela
 *
 * Só quem aparece na tela é consultado (um lote por página da lista): primeiro o complemento
 * local de todos de uma vez; o TMDB só para quem continua sem foto nenhuma (fica em cache).
 */
import { ref, watch } from 'vue'
import { tmdb } from '@/services/tmdb/cliente'
import { usePessoasStore } from '@/stores/pessoas'
import { idDaPessoa } from '@/utils/pessoaLocal'

export function useFotosDubladores(visiveis) {
  const pessoas = usePessoasStore()
  const fotosTmdb = ref({}) // id TMDB -> caminho | null

  const fotoDe = (d) => pessoas.fotoFinal(idDaPessoa(d), d.foto || fotosTmdb.value[d.id] || null)

  async function buscarFotosTmdb(lista) {
    const faltam = lista.filter((d) => d.id && !d.foto && !(d.id in fotosTmdb.value) && !pessoas.fotoDe(d.id))
    if (!faltam.length) return
    fotosTmdb.value = { ...fotosTmdb.value, ...Object.fromEntries(faltam.map((d) => [d.id, null])) } // evita repetir
    const achadas = await Promise.all(faltam.map((d) =>
      tmdb(`person/${d.id}`).then((p) => [d.id, p?.profile_path || null]).catch(() => [d.id, null])))
    fotosTmdb.value = { ...fotosTmdb.value, ...Object.fromEntries(achadas) }
  }

  watch(visiveis, async (lista) => {
    const ids = (lista || []).map(idDaPessoa).filter(Boolean)
    if (!ids.length) return
    await pessoas.carregarVarios(ids) // primeiro o local, para não ir ao TMDB à toa
    buscarFotosTmdb(lista)
  }, { immediate: true })

  return { fotoDe }
}
