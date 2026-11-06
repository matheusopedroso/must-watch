/*
 * O nome do personagem na dublagem brasileira. O TMDB guarda o personagem como veio no crédito
 * original e não traduz ("Satoshi", "Musashi", "Kojiro" em Pokémon); a ficha da dublagem (Dublagem
 * Wiki, DubLanet) traz o nome que o público daqui conhece ("Ash Ketchum", "Jessie", "James").
 * A importação grava esse nome em dublagens/{obra}.atores[atorId].personagem e o app mostra ele
 * no lugar do original, que continua na dica e na busca do elenco.
 *
 *   nomeDaFicha(linha, ator)            → o nome da ficha para gravar, ou null (vazio, só
 *                                         figuração, ou o mesmo do TMDB)
 *   comPersonagemDublado(pessoa, nome)  → a pessoa com `personagem` brasileiro e `personagemOriginal`
 *   nomesParaGravar(casadas, atores)    → { atorId: nome } que faltam numa obra já importada
 *                                         (Admin → "Nomes dos personagens")
 *
 * Só regra; testes em tests/personagem-dublado.test.mjs.
 */
import { analisarPersonagem, personagemPtBr } from '@/utils/personagem'
import { paraComparar } from '@/utils/texto'

export const MAX_PERSONAGEM_DUBLADO = 200

const limpo = (texto) => String(texto || '').replace(/\s+/g, ' ').trim()

export function nomeDaFicha(linha, ator) {
  const bruto = limpo(linha?.personagem)
  if (!bruto) return null
  // "Ash Ketchum (1ª temporada)", "Vozes adicionais": o que identifica o personagem, sem anotação
  const { nome } = analisarPersonagem(bruto)
  if (!nome) return null
  const doTmdb = paraComparar(analisarPersonagem(personagemPtBr(ator?.personagem || '')).nome)
  if (paraComparar(nome) === doTmdb) return null
  return nome.slice(0, MAX_PERSONAGEM_DUBLADO)
}

export function comPersonagemDublado(pessoa, nome) {
  if (!pessoa || !nome || nome === pessoa.personagem) return pessoa
  // papel de voz: o "(voz)" continua, como nos outros do elenco
  const voz = /\(voz\)/i.test(pessoa.personagem || '') && !/\(voz\)/i.test(nome) ? ' (voz)' : ''
  return { ...pessoa, personagem: `${nome}${voz}`, personagemOriginal: pessoa.personagem || null }
}

/*
 * Os nomes que uma obra já importada ganha ao reler a ficha: só para quem já tem dublador gravado
 * (o ator casou com a linha certa quando foi importado) e só o que é novo.
 *   casadas: [{ linha, ator }] (as linhas da ficha com o ator do elenco que casou)
 *   atores:  dublagens/{obra}.atores
 */
export function nomesParaGravar(casadas = [], atores = {}) {
  const nomes = {}
  for (const { linha, ator } of casadas) {
    const id = String(ator?.id || '')
    const gravado = atores?.[id]
    if (!id || nomes[id] || !Array.isArray(gravado?.lista) || !gravado.lista.length) continue
    const nome = nomeDaFicha(linha, ator)
    if (nome && nome !== gravado.personagem) nomes[id] = nome
  }
  return nomes
}
