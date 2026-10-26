/*
 * Os prêmios de um filme ou série, item por item, pelo Wikidata (o modal "Prêmios" da aba
 * Detalhes). O resumo do OMDb ("5 vitórias no total") não diz QUAIS; o Wikidata diz, com o ano.
 * Aqui só a REGRA — achar a obra, ler as declarações e montar a lista; as consultas ficam em
 * services/premiosDaObra.js. Testes em tests/premios-da-obra.test.mjs.
 *
 * Propriedades: P166 prêmio recebido · P1411 indicado a · P585 data · P805 cerimônia (qualificador)
 * A obra: P4947 código do TMDB do filme · P4983 código do TMDB da série · P345 código do IMDb
 */
const VENCEU = 'P166'
const INDICADO = 'P1411'

/* as buscas que acham a obra no Wikidata, da mais exata para a reserva */
export function buscasDaObra({ tipo, id, imdb } = {}) {
  const buscas = []
  if (/^\d+$/.test(String(id || ''))) buscas.push(`haswbstatement:${tipo === 'serie' ? 'P4983' : 'P4947'}=${id}`)
  if (/^tt\d{5,10}$/.test(String(imdb || ''))) buscas.push(`haswbstatement:P345=${imdb}`)
  return buscas
}

const idDe = (snak) => snak?.datavalue?.value?.id || null
const anoDe = (snak) => {
  const m = /^[+-]?(\d{4})-/.exec(snak?.datavalue?.value?.time || '')
  return m ? Number(m[1]) : null
}

/* a entidade da obra → [{ tipo: 'venceu' | 'indicado', premio, ano, cerimonia }] (premio e cerimonia: Q…) */
export function premiosDaEntidade(ent) {
  const saida = []
  for (const [prop, tipo] of [[VENCEU, 'venceu'], [INDICADO, 'indicado']]) {
    for (const claim of ent?.claims?.[prop] || []) {
      const premio = idDe(claim?.mainsnak)
      if (!premio || claim?.rank === 'deprecated') continue
      saida.push({
        tipo,
        premio,
        ano: anoDe(claim?.qualifiers?.P585?.[0]),
        cerimonia: idDe(claim?.qualifiers?.P805?.[0]),
      })
    }
  }
  return saida
}

/* os Q… que precisam de nome (prêmios e cerimônias) */
export const idsParaRotulo = (itens) => [...new Set(itens.flatMap((i) => [i.premio, i.cerimonia]).filter(Boolean))]

/* o nome em português do Brasil ou, sem ele, em inglês. O "pt" do Wikidata fica de fora de propósito:
   muitas vezes é o de Portugal ("Óscar"), e o Must Watch não usa português de Portugal */
export const rotuloDe = (ent) => ent?.labels?.['pt-br']?.value || ent?.labels?.en?.value || ''

/*
 * itens + nomes ({ Q…: 'Oscar de melhor filme' }) → { vitorias, indicacoes }, cada um
 * [{ chave, nome, quando }] do mais novo para o mais antigo. A mesma categoria no mesmo ano não
 * repete, e a indicação que virou vitória fica só nas vitórias. Sem nome, o item sai.
 */
export function listaDePremios(itens = [], nomes = {}) {
  const chaveDe = (i) => `${i.premio}:${i.ano || i.cerimonia || ''}`
  const ganhas = new Set(itens.filter((i) => i.tipo === 'venceu').map(chaveDe))
  const montar = (tipo) => {
    const vistos = new Set()
    return itens
      .filter((i) => i.tipo === tipo && nomes[i.premio] && (tipo === 'venceu' || !ganhas.has(chaveDe(i))))
      .filter((i) => { const c = chaveDe(i); if (vistos.has(c)) return false; vistos.add(c); return true })
      .map((i) => ({ chave: chaveDe(i), nome: nomes[i.premio], quando: i.ano ? String(i.ano) : nomes[i.cerimonia] || '', ano: i.ano || 0 }))
      .sort((a, b) => b.ano - a.ano || a.nome.localeCompare(b.nome, 'pt-BR'))
      .map(({ ano, ...resto }) => resto)
  }
  return { vitorias: montar('venceu'), indicacoes: montar('indicado') }
}
