/*
 * Admin → Editores (views/admin/EditoresView.vue), na parte que é só regra: o que cada edição
 * mudou (antes → depois), como desfazer, e o que cada pedido de exclusão pede. Sem rede.
 * O servidor que grava o que o editor manda: functions/editores.js. Testes em tests/editores.test.mjs.
 */

const nomes = (lista) => (Array.isArray(lista) ? lista : []).map((d) => d?.nome).filter(Boolean)
const juntar = (lista) => nomes(lista).join(', ') || '—'
const nomeDoAtor = (info, id) => info?.nome || `Ator ${id}`

/* uma edição → [{ id, ator, personagem, antes, depois, mudou }] + a ficha (versões antes/depois) */
export function mudancasDaEdicao(edicao = {}) {
  const atores = Object.keys(edicao.antes?.atores || edicao.depois?.atores || {}).map((id) => {
    const antes = edicao.antes?.atores?.[id] || []
    const depois = edicao.depois?.atores?.[id] || []
    return {
      id,
      ator: nomeDoAtor(edicao.atores?.[id], id),
      personagem: edicao.atores?.[id]?.personagem || '',
      antes: juntar(antes),
      depois: juntar(depois),
      mudou: juntar(antes) !== juntar(depois),
      novo: !nomes(antes).length,
    }
  })
  const temFicha = Object.prototype.hasOwnProperty.call(edicao.depois || {}, 'ficha')
  const ficha = temFicha
    ? { antes: edicao.antes?.ficha?.versoes?.length || 0, depois: edicao.depois?.ficha?.versoes?.length || 0 }
    : null
  return { atores, ficha }
}

/* o resumo de uma linha: "3 vozes · ficha" */
export function resumoDaEdicao(edicao = {}) {
  const { atores, ficha } = mudancasDaEdicao(edicao)
  const partes = []
  const mudaram = atores.filter((a) => a.mudou).length
  if (mudaram) partes.push(`${mudaram} ${mudaram === 1 ? 'voz' : 'vozes'}`)
  if (ficha) partes.push('ficha')
  return partes.join(' · ') || 'sem mudança'
}

/* desfazer: volta cada ator tocado à lista de antes (lista vazia tira o ator) */
export function entradasParaDesfazer(edicao = {}) {
  return Object.entries(edicao.antes?.atores || {}).map(([id, lista]) => ({
    ator: { id: Number(id), nome: edicao.atores?.[id]?.nome || '', foto: edicao.atores?.[id]?.foto || null, personagem: edicao.atores?.[id]?.personagem || null },
    lista: Array.isArray(lista) ? lista : [],
  }))
}

/* o pedido de exclusão em texto, para o cartão do admin */
export function descricaoDoPedido(pedido = {}) {
  if (pedido.tipo === 'obra') return ['Apagar toda a dublagem da obra']
  if (pedido.tipo === 'ficha') {
    const antes = pedido.antes?.versoes?.length || 0
    const depois = pedido.depois?.versoes?.length || 0
    return [`Ficha da dublagem: ${antes} → ${depois} ${depois === 1 ? 'versão' : 'versões'}`]
  }
  return (pedido.itens || []).map((i) => {
    const sairam = nomes(i.antes).filter((n) => !nomes(i.depois).includes(n))
    const ator = `${i.ator?.nome || `Ator ${i.ator?.id}`}${i.ator?.personagem ? ` (${i.ator.personagem})` : ''}`
    if (!nomes(i.depois).length) return `${ator}: tirar ${juntar(i.antes)}`
    return sairam.length ? `${ator}: tirar ${sairam.join(', ')} · fica ${juntar(i.depois)}` : `${ator}: ${juntar(i.antes)} → ${juntar(i.depois)}`
  })
}

/* aprovar 'atores': as entradas para a store gravar (definirLote) */
export const entradasDoPedido = (pedido = {}) => (pedido.itens || [])
  .filter((i) => i?.ator?.id)
  .map((i) => ({ ator: i.ator, lista: Array.isArray(i.depois) ? i.depois : [] }))

/*
 * O pedido ficou velho? (a obra mudou depois que o editor pediu: aprovar sobrescreveria isso)
 *   atores: o mapa de dubladores da obra agora ({ atorId: [lista] }); ficha: as versões agora
 */
export function pedidoDesatualizado(pedido = {}, { atores = {}, ficha = [] } = {}) {
  const igual = (a, b) => juntar(a) === juntar(b)
  if (pedido.tipo === 'atores') return (pedido.itens || []).some((i) => !igual(i.antes, atores[String(i.ator?.id)] || []))
  if (pedido.tipo === 'ficha') return (pedido.antes?.versoes?.length || 0) !== (ficha?.length || 0)
  return false
}
