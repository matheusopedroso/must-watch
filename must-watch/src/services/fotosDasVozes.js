/*
 * A foto que o app mostra para cada dublador nos cartões e vídeos de divulgação — a mesma das telas
 * (stores/pessoas.js → fotoFinal): a enviada pelo admin ou a da wiki quando está marcada para
 * prevalecer, senão a do TMDB, senão a guardada. Sem isto, quem só tem foto da wiki ou enviada
 * aparecia só com a inicial. Lê os complementos que ainda não estão no cache do aparelho (1 consulta
 * por lote, como a página do título).
 */
import { usePessoasStore } from '@/stores/pessoas'

/* linhas com { pessoaId, foto } → as mesmas linhas com a foto final */
export async function comFotosFinais(linhas = []) {
  const pessoas = usePessoasStore()
  const ids = [...new Set(linhas.map((l) => l.pessoaId).filter((id) => id !== null && id !== undefined && id !== ''))]
  if (ids.length) await pessoas.carregarVarios(ids)
  return linhas.map((l) => (l.pessoaId ? { ...l, foto: pessoas.fotoFinal(l.pessoaId, l.foto) } : l))
}

/* uma voz só (Divulgação → Uma voz) */
export async function fotoFinalDaVoz(id, foto) {
  if (!id) return foto || null
  const pessoas = usePessoasStore()
  await pessoas.carregar(id)
  return pessoas.fotoFinal(id, foto)
}
