/*
 * "Completar versões pela wiki" (Admin → Dublagens), uma obra por vez: relê a página da wiki
 * já ligada a ela e marca em qual dublagem cada voz cadastrada está (utils/completarVersoes.js).
 * Grava pelo caminho de sempre (stores/dublagens → definirLote): o índice de cada dublador já
 * sai com o estúdio de cada versão, e a página de cada estúdio passa a mostrar a obra.
 * Custo por obra: 1 leitura (a dublagem), 1 consulta ao TMDB (o elenco), 1 à wiki e, se mudou,
 * a gravação da obra e de cada dublador dela.
 *   item: { c: chave, t: título, p: página da wiki } (indices/versoesPendentes; p vazio = procurar)
 *   → { status: 'completado' | 'nada-novo' | 'sem-pagina' | 'sem-ficha', marcadas?, semPar?, pagina?, achada? }
 * A PÁGINA (dez/2026): as obras completadas pelo DubLanet perderam o link da wiki (a fonte virou o tópico do fórum,
 * e o título dele não é página da wiki — "The page you specified doesn't exist"). A página ligada só vale se trouxer
 * as dublagens que a obra guarda (utils/completarVersoes.js → mesmasDublagens); sem ela, procura na wiki pelo
 * título (até 4 candidatas, 1 consulta e 1 leitura da wiki cada).
 */
import { detalhes } from '@/services/tmdb/detalhes'
import { buscarPaginasWiki, obterWikitexto } from '@/services/dublagemWiki/api'
import { interpretarWikitexto } from '@/services/dublagemWiki/interpretar'
import { lerFichaDublagem } from '@/services/dublagemWiki/infobox'
import { comIds } from '@/utils/versoesDublagem'
import { completarVersoes, mesmasDublagens } from '@/utils/completarVersoes'
import { ehPaginaDeLista } from '@/utils/fontes'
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

  const midia = await detalhes(tipo, id, { comNotas: false })
  const pagina = await paginaDaObra(item, midia, versoesGravadas)
  if (!pagina?.wikitexto) return { status: 'sem-pagina', titulo: midia.titulo }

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
  const achada = pagina.titulo !== item.p ? { pagina: pagina.titulo, achada: true } : {}
  if (!entradas.length) return { status: 'nada-novo', titulo: midia.titulo, semPar: r.semPar, ...achada }

  const ok = await dublagens.definirLote(chave, entradas, midia)
  if (!ok) throw new Error('A gravação foi recusada')
  return { status: 'completado', titulo: midia.titulo, marcadas: r.marcadas, semPar: r.semPar, ...achada }
}

const MAX_CANDIDATAS = 4
const lerPagina = (titulo) => obterWikitexto(titulo).then((p) => (p?.wikitexto ? { ...p, titulo } : null)).catch(() => null)

/* a página ligada, se for desta obra; senão a achada pelo título com as mesmas dublagens; senão null */
async function paginaDaObra(item, midia, versoesGravadas) {
  const confere = (p) => p?.wikitexto && mesmasDublagens(lerFichaDublagem(p.wikitexto).versoes, versoesGravadas)
  const ligada = item.p ? await lerPagina(item.p) : null
  // a obra não guarda 2 estúdios para conferir: fica a página ligada, como antes
  if (ligada && mesmasDublagens([], versoesGravadas) === null) return ligada
  if (confere(ligada)) return ligada
  if (mesmasDublagens([], versoesGravadas) === null) return null
  const nomes = [...new Set([midia?.titulo, midia?.tituloOriginal, item.t].filter((t) => t && !/^(filme|serie):\d+$/.test(t)))]
  const vistas = new Set(item.p ? [item.p] : [])
  for (const nome of nomes) {
    const achadas = (await buscarPaginasWiki(nome).catch(() => [])).map((a) => a.titulo).filter((t) => !vistas.has(t) && !ehPaginaDeLista(t))
    for (const titulo of achadas) {
      if (vistas.size >= MAX_CANDIDATAS + (item.p ? 1 : 0)) return null
      vistas.add(titulo)
      const p = await lerPagina(titulo)
      if (confere(p)) return p
    }
  }
  return null
}
