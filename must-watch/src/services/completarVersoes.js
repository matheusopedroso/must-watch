/*
 * "Completar versões pela wiki" (Admin → Dublagens), uma obra por vez: relê a página da wiki
 * já ligada a ela e marca em qual dublagem cada voz cadastrada está (utils/completarVersoes.js).
 * Grava pelo caminho de sempre (stores/dublagens → definirLote): o índice de cada dublador já
 * sai com o estúdio de cada versão, e a página de cada estúdio passa a mostrar a obra.
 * Custo por obra: 1 leitura (a dublagem), 1 consulta ao TMDB (o elenco), 1 à wiki e, se mudou,
 * a gravação da obra e de cada dublador dela.
 *   item: { c: chave, t: título, p: página da wiki } (indices/versoesPendentes)
 *   → { status: 'completado' | 'nada-novo' | 'sem-pagina' | 'sem-ficha', marcadas?, semPar? }
 */
import { detalhes } from '@/services/tmdb/detalhes'
import { obterWikitexto } from '@/services/dublagemWiki/api'
import { interpretarWikitexto } from '@/services/dublagemWiki/interpretar'
import { lerFichaDublagem } from '@/services/dublagemWiki/infobox'
import { comIds } from '@/utils/versoesDublagem'
import { completarVersoes } from '@/utils/completarVersoes'
import { completarNomesDoElenco } from '@/services/importarDublagem'

export async function completarVersoesDaObra(item, { dublagens }) {
  const chave = String(item?.c || '')
  const [tipo, id] = chave.split(':')
  if (!tipo || !id) return { status: 'sem-ficha' }

  await dublagens.carregar(chave, true) // a versão do banco, não a do cache
  const versoesGravadas = dublagens.fichaDe(chave)?.versoes || []
  if (versoesGravadas.length < 2) return { status: 'sem-ficha' }
  const atores = Object.fromEntries(Object.keys(dublagens.dados?.[chave] || {})
    .map((atorId) => [atorId, dublagens.dubladoresDe(chave, atorId)])
    .filter(([, lista]) => lista.length))

  const [midia, pagina] = await Promise.all([
    detalhes(tipo, id, { comNotas: false }),
    obterWikitexto(item.p),
  ])
  if (!pagina.wikitexto) return { status: 'sem-pagina', titulo: midia.titulo }

  const elenco = [...(midia.elenco || []), ...(midia.elencoSecundario || [])]
  const totalTemporadas = Math.max(0, ...(midia.temporadasDetalhes || []).map((t) => t.numero))
  const linhas = interpretarWikitexto(pagina.wikitexto, { totalTemporadas }).linhas
  await completarNomesDoElenco(linhas, elenco) // ator com nome em outro alfabeto (朝倉あき → "Aki Asakura")
  const r = completarVersoes({
    atores,
    linhas,
    elenco,
    versoesWiki: comIds(lerFichaDublagem(pagina.wikitexto).versoes),
    versoesGravadas,
  })
  // o ator precisa estar no elenco (nome e personagem vão para os índices)
  const entradas = r.mudancas
    .map(({ atorId, lista }) => ({ ator: elenco.find((p) => String(p.id) === String(atorId)), lista }))
    .filter((e) => e.ator)
  if (!entradas.length) return { status: 'nada-novo', titulo: midia.titulo, semPar: r.semPar }

  const ok = await dublagens.definirLote(chave, entradas, midia)
  if (!ok) throw new Error('A gravação foi recusada')
  return { status: 'completado', titulo: midia.titulo, marcadas: r.marcadas, semPar: r.semPar }
}
