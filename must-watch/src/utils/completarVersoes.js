/*
 * "Completar versões pela wiki" (Admin → Dublagens), na parte que é só REGRA: a partir da
 * página da wiki já lida, marca em qual dublagem cada voz JÁ CADASTRADA está — e o estúdio,
 * quando ele está vazio. Ninguém entra nem sai, e o que foi marcado à mão não muda.
 * Testes em tests/completar-versoes.test.mjs.
 */
import { atorDaLinha, mesmoNomeDeAtor } from '@/utils/correspondenciaWiki'
import { corrigirNome } from '@/utils/corrigirNome'
import { mapearVersoes } from '@/utils/versoesDublagem'
import { estudiosDasVersoes } from '@/utils/estudiosDublagem'
import { paraComparar } from '@/utils/texto'

const chave = (nome) => paraComparar(corrigirNome(nome))

const mesmaPessoa = (a, b) => chave(a) === chave(b) || mesmoNomeDeAtor(corrigirNome(a), corrigirNome(b))

/*
 *   atores:  { [atorId]: [dublador] }       a lista gravada de cada ator
 *   linhas:  interpretarWikitexto(...).linhas (dubladores com versoes da wiki)
 *   elenco:  [{ id, nome, personagem }]      do TMDB, para achar o ator de cada linha
 *   versoesWiki / versoesGravadas: as fichas (com id)
 * → { mudancas: [{ atorId, lista }], marcadas, semPar }
 *   marcadas: vozes que ganharam versão; semPar: vozes sem versão que a wiki não ajudou
 */
export function completarVersoes({ atores = {}, linhas = [], elenco = [], versoesWiki = [], versoesGravadas = [] }) {
  const mapa = mapearVersoes(versoesWiki, versoesGravadas)
  // as vozes da wiki de cada ator do elenco
  const daWiki = new Map()
  for (const linha of linhas) {
    const ator = atorDaLinha(linha, elenco)
    if (!ator) continue
    daWiki.set(String(ator.id), [...(daWiki.get(String(ator.id)) || []), ...linha.dubladores])
  }

  const mudancas = []
  let marcadas = 0
  let semPar = 0
  for (const [atorId, lista] of Object.entries(atores)) {
    const vozes = daWiki.get(String(atorId)) || []
    let mudou = false
    const nova = lista.map((d) => {
      if (d.versoes?.length) return d // marcado (à mão ou na importação): fica
      const w = vozes.find((x) => mesmaPessoa(x.nome, d.nome))
      const versoes = [...new Set((w?.versoes || []).map((id) => mapa.get(id)).filter(Boolean))].sort()
      if (!versoes.length) { semPar++; return d }
      marcadas++
      mudou = true
      // estúdio vazio: o da (1ª) versão dele
      return { ...d, versoes, estudio: d.estudio || estudiosDasVersoes({ versoes }, versoesGravadas)[0]?.nome || w.estudio || null }
    })
    if (mudou) mudancas.push({ atorId, lista: nova })
  }
  return { mudancas, marcadas, semPar }
}

/*
 * A página da wiki é a desta obra? (dez/2026) As obras completadas pelo DubLanet perderam o link da wiki (a fonte
 * passou a ser o tópico): a ferramenta procura a página pelo título e só aceita a que traz TODAS as dublagens que a
 * obra já guarda, pelo estúdio (a página pode ter dublagens a mais: alguém acrescentou na wiki depois).
 *   → true (confere), false (é outra obra) ou null (a obra não guarda 2 estúdios para conferir)
 */
export function mesmasDublagens(versoesPagina = [], versoesGravadas = []) {
  const nomes = (versoes) => [...new Set(versoes.flatMap((v) => String(v?.estudio || '').split(/\s*\/\s*|\s*,\s*|\s+e\s+/))
    .map((n) => paraComparar(n)).filter(Boolean))]
  const gravados = nomes(versoesGravadas)
  if (gravados.length < 2) return null
  const naPagina = new Set(nomes(versoesPagina))
  return gravados.every((n) => naPagina.has(n))
}
