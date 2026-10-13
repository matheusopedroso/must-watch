/*
 Interpretação da página de uma obra (tabelas de elenco → linhas de dublagem).
*/
import { interpretarFormatoDublanet } from './dublanet.js'
import { contextoDoTitulo, estudiosDoInfobox, lerFichaDublagem, lerTemporadas } from './infobox.js'
import { ehImagem, estudioDaColuna, lerTabelas, limparMarcacao, normalizarNome, secao, semValor, separarNomes, separarNomesComNota } from './marcacao.js'
import { comIds, versaoDaColuna } from '@/utils/versoesDublagem'

/*
 * Resultado:
 *   {
 *     estudios: [nome],   // do infobox
 *     linhas: [{ personagem, original, dubladores: [{ nome, estudio, temporadas: [n], versoes: ['v2'] }] }],
 *     adicionais: [nome],
 *   }
 * Estúdio de cada dublador, em ordem de prioridade: cabeçalho da coluna,
 * subtítulo da tabela, estúdio do infobox para as temporadas dele (se for um só),
 * ou o estúdio único do infobox. Temporadas só existem em séries.
 * Versões: com mais de uma dublagem no infobox, cada coluna de dubladores vira a versão dela
 * (utils/versoesDublagem.js → versaoDaColuna); a célula esticada sobre duas colunas (colspan)
 * dá as duas versões ao mesmo dublador.
 */

export function interpretarWikitexto(texto, { totalTemporadas = 0 } = {}) {
  const wiki = String(texto || '')
  const estudiosInfobox = estudiosDoInfobox(wiki, totalTemporadas)
  const versoesFicha = comIds(lerFichaDublagem(wiki).versoes)

  // estúdio de um conjunto de temporadas pelo infobox (só quando todas caem no mesmo)
  const estudioPorTemporadas = (temporadas) => {
    if (estudiosInfobox.length === 1) return estudiosInfobox[0].nome
    if (!temporadas.length) return null
    const nomes = new Set(temporadas.map((t) => estudiosInfobox.find((e) => e.temporadas.includes(t))?.nome || null))
    return nomes.size === 1 ? [...nomes][0] : null
  }

  // Mesmo estúdio escrito de jeitos diferentes ("Vox Mundi" x "VSI Vox Mundi"):
  // usa o nome do infobox quando um contém o outro
  const canonico = (nome) => {
    if (!nome) return nome
    const n = normalizarNome(nome)
    const achado = estudiosInfobox.find((e) => {
      const m = normalizarNome(e.nome)
      return m === n || m.includes(n) || n.includes(m)
    })
    return achado?.nome || nome
  }

  const trechoElenco = secao(wiki, ['Elenco', 'Elenco de dublagem', 'Dublagem'])
  const porAtor = new Map()

  for (const tabela of lerTabelas(trechoElenco)) {
    const { colunas, linhas } = tabela
    const contexto = contextoDoTitulo(tabela.titulo, totalTemporadas)
    const temCabecalho = colunas.some((r) => r.length)

    // Colunas pelos cabeçalhos (a coluna de imagens entra na contagem)
    const norm = colunas.map((r) => normalizarNome(r.join(' ')))
    const temImagem = norm.length && norm[0].startsWith('imag')
    const base = temImagem ? 1 : 0
    let iPersonagem = norm.findIndex((c) => c.includes('personage'))
    // "Intérpretes Originais", "Atores", "Seiyūs" (animes), "Vozes Originais"...
    let iOriginal = norm.findIndex((c) => ['original', 'interprete', 'ator', 'seiyu', 'atriz'].some((p) => c.includes(p)))
    const iTemporadas = norm.findIndex((c) => c.includes('temporad'))
    if (iPersonagem < 0) iPersonagem = base
    if (iOriginal < 0) iOriginal = base + 1
    let colunasDublador = norm
      .map((c, i) => (i !== iPersonagem && i !== iOriginal && /dublad|dublag|\bvoz|vozes/.test(c) ? i : -1))
      .filter((i) => i >= 0)
    if (!colunasDublador.length) colunasDublador = [base + 2]

    let temporadasDoBloco = contexto.temporadas // "Primeira Temporada" no meio da tabela muda isso
    for (const linha of linhas) {
      if (linha.separador !== undefined) {
        if (/temporad/i.test(linha.separador)) temporadasDoBloco = lerTemporadas(linha.separador, totalTemporadas)
        continue
      }
      const celulas = temCabecalho ? linha : linha.filter((c) => !ehImagem(c || ''))
      const personagem = limparMarcacao(celulas[iPersonagem] || '').replace(/\s*\n\s*/g, ' ')
      const original = separarNomes(celulas[iOriginal] || '')[0] || ''
      const temporadasLinha = iTemporadas >= 0
        ? lerTemporadas(celulas[iTemporadas] || '', totalTemporadas)
        : []
      const temporadas = temporadasLinha.length ? temporadasLinha : temporadasDoBloco

      const dubladores = colunasDublador.flatMap((i, k) => {
        const estudio = canonico(estudioDaColuna(colunas[i] || []) || contexto.estudio) || estudioPorTemporadas(temporadas)
        const versao = versaoDaColuna({ indice: k, total: colunasDublador.length, estudio, cabecalho: (colunas[i] || []).join(' ') }, versoesFicha)
        return separarNomesComNota(celulas[i] || '').map(({ nome, observacao }) => ({
          nome, estudio, temporadas: [...temporadas], observacao, versoes: versao ? [versao] : [],
        }))
      })
      if (!original || !dubladores.length) continue

      // Junta tudo do mesmo ator: dublador repetido soma as temporadas
      const chave = normalizarNome(original)
      const atual = porAtor.get(chave) || { personagem, original, dubladores: [] }
      for (const d of dubladores) {
        const existente = atual.dubladores.find((x) => normalizarNome(x.nome) === normalizarNome(d.nome))
        if (!existente) { atual.dubladores.push(d); continue }
        existente.temporadas = [...new Set([...existente.temporadas, ...d.temporadas])].sort((a, b) => a - b)
        existente.versoes = [...new Set([...existente.versoes, ...d.versoes])].sort()
        if (!existente.estudio) existente.estudio = d.estudio
        if (d.observacao && !(existente.observacao || '').includes(d.observacao)) {
          existente.observacao = [existente.observacao, d.observacao].filter(Boolean).join('; ')
        }
      }
      porAtor.set(chave, atual)
    }
  }

  // temporadas mudaram depois da junção: recalcula o estúdio de quem ficou sem
  for (const ator of porAtor.values()) {
    for (const d of ator.dubladores) {
      if (!d.estudio) d.estudio = estudioPorTemporadas(d.temporadas)
    }
  }

  const trechoAdicionais = secao(wiki, ['Vozes Adicionais', 'Vozes adicionais'], 3)
  const adicionais = trechoAdicionais
    .split('\n')
    .filter((l) => /^\s*\*/.test(l))
    .map((l) => limparMarcacao(l.replace(/^\s*\*+/, '')))
    .filter((n) => !semValor(n))

  const estudios = [...new Set(estudiosInfobox.map((e) => e.nome))]
  // sem tabela de elenco: tenta o formato em texto corrido da migração do Dublanet
  if (!porAtor.size) {
    const dublanet = interpretarFormatoDublanet(wiki)
    if (dublanet) return dublanet
  }
  return { estudios, linhas: [...porAtor.values()], adicionais }
}
