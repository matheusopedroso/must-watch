/*
 * Consertar as dublagens que o "Trocar imagem" gravou só com o id do ator (até 24/11/2026): a entrada
 * da obra no índice do dublador ficou sem o nome do ator e sem o personagem, e o personagem sumiu da
 * página do dublador (o Carlton de Um Maluco no Pedaço). A obra (dublagens/{obra}) não perdeu nada:
 * basta regravar a mesma lista com o ator completo, tirado do elenco do TMDB — a mesma gravação de
 * sempre (stores/dublagens → definir), que refaz o índice do dublador e o do ator.
 *
 *   entradasSemAtor(obras) → as entradas quebradas da página do dublador (sem leitura)
 *   consertarEntradas(entradas, { aoAvancar }) → { consertadas, puladas }
 *
 * Custo por obra: a ficha do TMDB + 1 leitura da dublagem da obra (se ainda não estava aberta) +
 * as gravações de sempre (a obra, o índice de cada dublador da lista e o do ator: ~3).
 */
import { atorParaGravar } from '@/utils/imagemPersonagem'
import { ehIdLocal } from '@/utils/pessoaLocal'

export function entradasSemAtor(obras = []) {
  const vistas = new Set()
  return (obras || []).filter((o) => {
    const atorId = String(o?.atorId || '')
    if (!o?.chave || !atorId || ehIdLocal(atorId) || !['filme', 'serie'].includes(o.tipo)) return false
    if (String(o.atorNome || '').trim() || String(o.personagem || '').trim()) return false
    const chave = `${o.chave}|${atorId}`
    if (vistas.has(chave)) return false
    vistas.add(chave)
    return true
  })
}

export async function consertarEntradas(entradas = [], { aoAvancar = () => {} } = {}) {
  const [{ useDublagensStore }, { detalhes }] = await Promise.all([import('@/stores/dublagens'), import('@/services/tmdb/detalhes')])
  const dublagens = useDublagensStore()
  let consertadas = 0
  const puladas = []
  for (const [i, o] of entradas.entries()) {
    aoAvancar(i, o)
    try {
      const atores = await dublagens.carregar(o.chave, true)
      const credito = atores?.[String(o.atorId)]
      const ficha = await detalhes(o.tipo, Number(o.id), { comNotas: false }).catch(() => null)
      const ator = atorParaGravar(o.atorId, { elenco: [...(ficha?.elenco || []), ...(ficha?.elencoSecundario || [])], credito })
      if (!credito?.lista?.length || !ator?.nome) { puladas.push(o.titulo || o.chave); continue }
      const r = await dublagens.definir(o.chave, ator, credito.lista, { tipo: o.tipo, id: o.id, titulo: o.titulo, ano: o.ano, poster: o.poster })
      if (!r || r.ok === false) { puladas.push(o.titulo || o.chave); continue }
      consertadas++
    } catch {
      puladas.push(o.titulo || o.chave)
    }
  }
  return { consertadas, puladas }
}
