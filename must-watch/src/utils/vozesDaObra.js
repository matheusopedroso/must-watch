/*
 * "Dubladores desta obra" (components/DubladoresDestaque.vue): um cartão por PESSOA, na ordem do
 * elenco. Antes era um cartão por personagem — quem dublava dois personagens aparecia duas vezes,
 * e o personagem com duas vozes virava um leque de rostos.
 * Testes em tests/vozes-da-obra.test.mjs.
 */

import { personagemPtBr } from './personagem'

/*
 * grupos [{ ator, dubladores }] → [{ id, dublador, personagens: [nomes] }]
 * Quem faz a si mesmo (reality, documentário) não tem personagem: vale o nome da pessoa.
 */
export function cartoesPorDublador(grupos = [], idDe = () => null) {
  const porId = new Map()
  for (const g of grupos) {
    const personagem = personagemPtBr(g?.ator?.personagem) || g?.ator?.nome || ''
    for (const d of g?.dubladores || []) {
      const id = idDe(d) || d?.nome
      if (!id) continue
      if (!porId.has(id)) porId.set(id, { id, dublador: d, personagens: [] })
      const cartao = porId.get(id)
      if (personagem && !cartao.personagens.includes(personagem)) cartao.personagens.push(personagem)
    }
  }
  return [...porId.values()]
}

/* "voz de A" · "voz de A e B" · "voz de A, B e mais 2" */
export function vozDe(personagens = []) {
  const [a, b] = personagens
  if (!a) return ''
  if (personagens.length === 1) return `voz de ${a}`
  if (personagens.length === 2) return `voz de ${a} e ${b}`
  return `voz de ${a}, ${b} e mais ${personagens.length - 2}`
}
