/*
 * "Dubladores desta obra" (components/DubladoresDestaque.vue): um cartão por PESSOA, na ordem do
 * elenco. Antes era um cartão por personagem — quem dublava dois personagens aparecia duas vezes,
 * e o personagem com duas vozes virava um leque de rostos.
 * Testes em tests/vozes-da-obra.test.mjs.
 */

import { personagemPtBr } from './personagem'
import { papelDe } from './papelDublador'

/*
 * grupos [{ ator, dubladores }] → [{ id, dublador, personagens: [nomes], atores, principal }]
 * Quem faz a si mesmo (reality, documentário) não tem personagem: vale o nome da pessoa.
 *
 * Ordem: primeiro a voz PRINCIPAL de cada ator (a 1ª da lista dele em cada dublagem), na ordem do
 * elenco; depois as outras (a criança, quem fez outro papel do mesmo seiyū: "Saldeath" junto do
 * Zoro em One Piece), também na ordem do elenco. Antes as outras vinham coladas no ator e
 * empurravam os personagens principais para fora do trilho.
 */
export { papelDaObservacao } from './papelDublador'

export function cartoesPorDublador(grupos = [], idDe = () => null) {
  const porId = new Map()
  for (const g of grupos) {
    const personagem = personagemPtBr(g?.ator?.personagem) || g?.ator?.nome || ''
    const versoesVistas = new Set()
    ;(g?.dubladores || []).forEach((d, i) => {
      const id = idDe(d) || d?.nome
      if (!id) return
      // principal: a 1ª voz do ator em cada dublagem (sem versão marcada, só a 1ª da lista)
      const versoes = Array.isArray(d?.versoes) && d.versoes.length ? d.versoes : null
      const principal = versoes ? versoes.some((v) => !versoesVistas.has(v)) : i === 0
      if (versoes) versoes.forEach((v) => versoesVistas.add(v))
      if (!porId.has(id)) porId.set(id, { id, dublador: d, personagens: [], atores: [], principal: false, ordem: porId.size })
      const cartao = porId.get(id)
      if (principal) cartao.principal = true
      // o papel do dublador (Saldeath) vale no lugar do personagem do ator (o Zoro): utils/papelDublador.js
      const papel = papelDe(d) || personagem
      if (papel && !cartao.personagens.includes(papel)) cartao.personagens.push(papel)
      // quem aparece na tela (a dica do cartão: "Com a voz de: Ian McShane")
      const ator = g?.ator?.nome || ''
      if (ator && !cartao.atores.some((a) => a.nome === ator)) cartao.atores.push({ nome: ator })
    })
  }
  return [...porId.values()]
    .sort((a, b) => Number(b.principal) - Number(a.principal) || a.ordem - b.ordem)
    .map(({ ordem, ...c }) => c)
}

/*
 * A ordem escolhida pelo admin ("Ordenar" na seção): os ids de `destaque` vêm primeiro, na ordem
 * dele; quem não está na lista segue na ordem automática. Id que saiu da obra é ignorado.
 */
export function ordenarPeloDestaque(cartoes = [], destaque = []) {
  if (!destaque?.length) return cartoes
  const posicao = new Map(destaque.map((id, i) => [String(id), i]))
  const escolhidos = cartoes.filter((c) => posicao.has(String(c.id))).sort((a, b) => posicao.get(String(a.id)) - posicao.get(String(b.id)))
  return [...escolhidos, ...cartoes.filter((c) => !posicao.has(String(c.id)))]
}

/*
 * Quem tem foto (a salva no app ou a do TMDB) vem antes, sem mudar a ordem entre si: o trilho abre
 * com rostos, e quem só teria as iniciais vai para o fim. A ordem do admin ("Ordenar") vale por cima.
 */
export function comFotoPrimeiro(cartoes = [], temFoto = () => true) {
  const com = []
  const sem = []
  for (const c of cartoes) (temFoto(c) ? com : sem).push(c)
  return [...com, ...sem]
}

/*
 * Elenco principal sem foto (o aviso do admin): entre os `limite` primeiros da ordem automática
 * (a voz principal de cada personagem, na ordem do elenco), quem é voz principal e não tem foto.
 */
export const principaisSemFoto = (cartoes = [], semFoto = () => false, limite = 12) => cartoes
  .slice(0, limite)
  .filter((c) => c.principal && semFoto(c))

/* o que se grava: os ids na ordem, sem repetir, até MAX_DESTAQUE */
export const MAX_DESTAQUE = 24
export const destaqueParaGravar = (ids = []) => [...new Set((ids || []).map(String).filter(Boolean))].slice(0, MAX_DESTAQUE)

/*
 * A dica do cartão (ao passar o mouse): os atores que a pessoa dubla.
 *   "Com a voz de: Ian McShane" · "Com a voz de: A, B e C"
 */
export function dicaDoCartao(cartao) {
  const nomes = (cartao?.atores || []).map((a) => a.nome).filter(Boolean)
  if (!nomes.length) return ''
  const lista = nomes.length === 1 ? nomes[0] : `${nomes.slice(0, -1).join(', ')} e ${nomes.at(-1)}`
  return `Com a voz de: ${lista}`
}

/* "voz de A" · "voz de A e B" · "voz de A, B e mais 2" */
export function vozDe(personagens = []) {
  const [a, b] = personagens
  if (!a) return ''
  if (personagens.length === 1) return `voz de ${a}`
  if (personagens.length === 2) return `voz de ${a} e ${b}`
  return `voz de ${a}, ${b} e mais ${personagens.length - 2}`
}
