/*
 * Importação em lote a partir da própria Dublagem Wiki.
 *
 * Para cada página da wiki (vinda de uma categoria como "Filmes" ou "Séries"):
 *   1. lê o título original e o ano no infobox;
 *   2. procura o título no TMDB (até 3 candidatos);
 *   3. confere cada candidato pelo elenco — mesma regra de segurança da
 *      importação automática (3+ atores, ou 1+ com título/ano batendo);
 *   4. grava só o que é seguro: atores do elenco que ainda não têm dublador.
 */
import { detalhes } from '@/services/tmdb/detalhes'
import { tmdb } from '@/services/tmdb/cliente'
import { fonteDaPagina, obterWikitexto } from '@/services/dublagemWiki/api'
import { lerInfoboxObra } from '@/services/dublagemWiki/infobox'
import { normalizarNome } from '@/services/dublagemWiki/marcacao'
import { estudiosUsados, listaFinal, montarLinhas } from '@/services/importarDublagem'

const anoProximo = (a, b) => a && b && Math.abs(Number(a) - Number(b)) <= 1

// Candidatos no TMDB: título original e título da página, com e sem ano
async function candidatosTmdb(tipo, titulos, ano) {
  const rota = tipo === 'serie' ? 'search/tv' : 'search/movie'
  const campoAno = tipo === 'serie' ? 'first_air_date_year' : 'year'
  const ids = []
  for (const titulo of titulos) {
    for (const comAno of ano ? [true, false] : [false]) {
      const params = { query: titulo, include_adult: false }
      if (comAno) params[campoAno] = ano
      const d = await tmdb(rota, params)
      for (const r of d.results || []) if (!ids.includes(r.id)) ids.push(r.id)
      if (ids.length >= 3) return ids.slice(0, 3)
    }
  }
  return ids.slice(0, 3)
}

// Remove sufixos comuns do título da página: "Toy Story (filme)", "Friends (2ª dublagem)"
const limparTituloPagina = (t) => String(t || '').replace(/\s*\([^)]*\)\s*$/, '').trim()

/*
 * Processa uma página. Devolve:
 *   { status: 'importado', titulo, chave, tipo, id, atores }
 *   { status: 'ja-tem' | 'nada-novo' | 'sem-correspondencia' | 'sem-tabela', titulo?, chave? }
 */
export async function importarPaginaDaWiki(tituloPagina, tipo, { dublagens, estudios }) {
  const pagina = await obterWikitexto(tituloPagina)
  if (!pagina.wikitexto) return { status: 'sem-tabela' }
  const { tituloOriginal, ano } = lerInfoboxObra(pagina.wikitexto)
  const titulos = [...new Set([tituloOriginal, limparTituloPagina(pagina.titulo)].filter(Boolean))]
  const ids = await candidatosTmdb(tipo, titulos, ano)
  if (!ids.length) return { status: 'sem-correspondencia' }

  const alvos = titulos.map(normalizarNome)
  let melhor = null
  for (const id of ids) {
    const midia = await detalhes(tipo, id, { comNotas: false }) // notas do OMDb não servem aqui
    await dublagens.carregar(midia.chave)
    if (dublagens.temDublagem(midia.chave)) {
      // já cadastrada (manual ou importada antes): não mexe
      if (!melhor) melhor = { jaTem: true, midia }
      continue
    }
    const resultado = await montarLinhas(pagina.wikitexto, midia, (atorId) => dublagens.dubladoresDe(midia.chave, atorId))
    if (!resultado.linhas.length) return { status: 'sem-tabela', titulo: midia.titulo }

    const casados = resultado.linhas.filter((l) => l.ator).length
    // inclui os títulos brasileiros antigos: a página da wiki pode ter o nome da época
    const tituloBate = [midia.titulo, midia.tituloOriginal, ...(midia.titulosAlternativos || [])]
      .some((t) => t && alvos.includes(normalizarNome(t)))
    const anoBate = anoProximo(ano, midia.ano)
    const confiavel = casados >= 3 || (casados >= 1 && (tituloBate || anoBate))
    if (!confiavel) continue
    const pontos = casados * 2 + (tituloBate ? 3 : 0) + (anoBate ? 2 : 0)
    if (!melhor || melhor.jaTem || pontos > melhor.pontos) melhor = { pontos, midia, resultado }
  }

  if (!melhor) return { status: 'sem-correspondencia' }
  const { midia } = melhor
  const base = { titulo: midia.titulo, chave: midia.chave, tipo: midia.tipo, id: midia.id }
  if (melhor.jaTem) return { status: 'ja-tem', ...base }

  const seguras = melhor.resultado.linhas.filter((l) => l.situacao === 'novo')
  if (!seguras.length) return { status: 'nada-novo', ...base }

  const estudiosPagina = melhor.resultado.estudios
  const padrao = estudiosPagina.length === 1 ? estudiosPagina[0] : null
  for (const nome of estudiosUsados(seguras, padrao)) await estudios.adicionar(nome)

  const ok = await dublagens.definirLote(
    midia.chave,
    seguras.map((l) => ({ ator: l.ator, lista: listaFinal(l, padrao) })),
    midia,
    {
      fonte: fonteDaPagina(pagina),
      autoImport: { status: 'importado', pagina: pagina.url },
      ficha: melhor.resultado.ficha || null, // "resultado" é do laço acima; o escolhido é o do melhor
    },
  )
  if (!ok) throw new Error('A gravação foi recusada')
  return { status: 'importado', ...base, atores: seguras.length }
}
