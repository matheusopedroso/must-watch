/*
 * A parte SÓ REGRA da prévia de importação (services/importarDublagem.js → montarLinhas): ler o texto
 * da fonte e casar cada linha com o elenco do TMDB. Sem rede e sem banco: os outros nomes do elenco
 * (朝倉あき → Aki Asakura) chegam por `buscarOutrosNomes`, que o app liga ao TMDB e o corpus de testes
 * (tests/corpus/) liga ao que guardou. O app e o teste passam pelo MESMO código.
 *
 *   texto     wikitexto da wiki, ficha em texto simples (colada, do DubLanet ou do AniList)
 *   midia     { tipo, temporadasDetalhes, elenco, elencoSecundario }
 *   origem    'ficha' | 'dublanet' | 'anilist' (wikitexto é sempre 'wiki')
 * → { ehWiki, origem, lido, elenco, casamentos: [{ ator, como, jeito, noTmdb }] } (na ordem de lido.linhas)
 */
import { pareceWikitexto, interpretarTextoSimples } from '@/services/dublagemWiki/textoSimples'
import { interpretarWikitexto } from '@/services/dublagemWiki/interpretar'
import { casarLinha, completarNomesDoElenco } from '@/utils/correspondenciaWiki'

export const elencoDe = (midia) => [...(midia?.elenco || []), ...(midia?.elencoSecundario || [])]
export const numerosTemporadas = (midia) => (midia?.temporadasDetalhes || []).map((t) => t.numero)
export const totalDeTemporadas = (midia) => Math.max(0, ...(midia?.tipo === 'serie' ? numerosTemporadas(midia) : []))

/* wikitexto ou ficha em texto simples → as linhas lidas (mesmo formato nos dois) */
export function lerTextoDaFonte(texto, midia) {
  return pareceWikitexto(texto)
    ? interpretarWikitexto(texto, { totalTemporadas: totalDeTemporadas(midia) })
    : interpretarTextoSimples(texto)
}

/*
 * A wiki e a ficha do AniList escrevem o seiyū/ator em letras latinas: os nomes do elenco em outro
 * alfabeto ganham os outros nomes antes de casar (até 60 consultas ao TMDB, em cache). Antes, no
 * AniList, só o personagem casava (teste de 09/12/2026: Dragon Ball 9 → 17 pelo nome do ator).
 */
export const completaNomes = (ehWiki, origem) => ehWiki || origem === 'anilist'

/*
 *   completarNomes(linhas, elenco): o app passa o dele (que também lembra o nome latino no aparelho);
 *   buscarOutrosNomes(pessoaId) → [nomes]: o mais simples, para o teste
 */
export async function lerECasar(texto, midia, { origem = 'ficha', buscarOutrosNomes = null, completarNomes = null } = {}) {
  const ehWiki = pareceWikitexto(texto)
  const lido = lerTextoDaFonte(texto, midia)
  const elenco = elencoDe(midia)
  if (completaNomes(ehWiki, origem)) {
    const linhas = [...lido.linhas, ...(lido.porIdentificar || [])]
    if (completarNomes) await completarNomes(linhas, elenco)
    else if (buscarOutrosNomes) await completarNomesDoElenco(linhas, elenco, buscarOutrosNomes)
  }
  // nome (também escrito diferente: "Richard S. Castellano"), depois personagem (utils/correspondenciaWiki.js);
  // fichas costumam trazer só o personagem à esquerda ("Homer: Carlos Alberto")
  const casamentos = lido.linhas.map((linha) => casarLinha(linha, elenco, { ficha: !ehWiki }))
  return { ehWiki, origem: ehWiki ? 'wiki' : origem, lido, elenco, casamentos }
}
