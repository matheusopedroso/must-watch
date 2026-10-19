/*
 * O cartão de compartilhar do dublador (desenho em services/cartaoDublador.js), na parte que
 * não depende de navegador: o que entra na imagem. Mesmo espírito dos outros cartões
 * (utils/cartaoCompartilhar.js, utils/cartaoRetrospectiva.js): na cor de destaque de quem
 * posta, falando na primeira pessoa — "títulos que eu vi com essa voz" — e com o que só o
 * Must Watch junta: os atores que essa voz dubla e os números da carreira na dublagem.
 * Testes em tests/cartao-dublador.test.mjs.
 */
import { dublagensRecentes, resumoDaDublagem } from '@/utils/detalhesPessoa'

export const MAX_POSTERES = 6
export const MAX_ATORES = 3

const plural = (n, um, varios) => `${n.toLocaleString('pt-BR')} ${n === 1 ? um : varios}`

/*
 * Os pôsteres do cartão: primeiro os títulos com essa voz que a pessoa JÁ VIU (é o cartão
 * dela), depois os lançamentos mais novos. Sem repetir pôster.
 */
export function posteresDoDublador(titulos = [], jaVi = () => false, max = MAX_POSTERES) {
  const vistos = titulos.filter((t) => t.poster && jaVi(t.chave))
  const usados = new Set()
  return [...vistos, ...dublagensRecentes(titulos, titulos.length)]
    .map((t) => t.poster)
    .filter((p) => p && !usados.has(p) && usados.add(p))
    .slice(0, max)
}

/* os três números: títulos, atores e personagens (o que for zero cede lugar) */
export function numerosDoDublador(dublagens = []) {
  const r = resumoDaDublagem(dublagens)
  return [
    r.titulos && { valor: r.titulos.toLocaleString('pt-BR'), rotulo: r.titulos === 1 ? 'TÍTULO DUBLADO' : 'TÍTULOS DUBLADOS' },
    r.atores && { valor: r.atores.toLocaleString('pt-BR'), rotulo: r.atores === 1 ? 'ATOR DUBLADO' : 'ATORES DUBLADOS' },
    r.personagens && { valor: r.personagens.toLocaleString('pt-BR'), rotulo: r.personagens === 1 ? 'PERSONAGEM' : 'PERSONAGENS' },
  ].filter(Boolean)
}

/* os atores que essa voz mais dublou: [{ nome, foto, texto }] (os grupos já vêm em ordem) */
export function atoresDoCartao(atoresDublados = [], max = MAX_ATORES) {
  return atoresDublados
    .filter((a) => a?.nome)
    .slice(0, max)
    .map((a) => ({ nome: String(a.nome).trim(), foto: a.foto || null, texto: plural(a.obras?.length || 0, 'título', 'títulos') }))
}

/*
 * { pessoa, dublagens, titulos, atoresDublados, jaVi, perfil, cor } → os dados do desenho, ou
 * null se não houver dublagem nenhuma (o cartão é do DUBLADOR).
 *   jaVi(chave) → true se a pessoa que posta já viu o título (store do histórico)
 */
export function dadosDoDublador({
  pessoa = null, dublagens = [], titulos = [], atoresDublados = [], jaVi = () => false, perfil = null, cor = null,
} = {}) {
  if (!pessoa?.nome || !dublagens.length) return null
  const vistos = titulos.filter((t) => jaVi(t.chave)).length
  const nomeDoPerfil = [perfil?.nome, perfil?.sobrenome].filter(Boolean).join(' ').trim()
  return {
    sobre: 'VOZ DA DUBLAGEM BRASILEIRA',
    nome: String(pessoa.nome).trim(),
    titulo: String(pessoa.nome).trim(), // o título do compartilhamento (navigator.share)
    foto: pessoa.foto || null,
    // foto do Wikimedia Commons: a licença exige o crédito junto da imagem
    creditoFoto: pessoa.foto && pessoa.creditoFoto ? `Foto: ${pessoa.creditoFoto} (Wikimedia Commons)` : null,
    // o pessoal primeiro: quantos títulos com essa voz quem posta já viu
    linha: vistos ? `Já vi ${plural(vistos, 'título', 'títulos')} com essa voz` : null,
    posteres: posteresDoDublador(titulos, jaVi),
    numeros: numerosDoDublador(dublagens),
    atores: atoresDoCartao(atoresDublados),
    pessoa: nomeDoPerfil || null,
    cor: cor || null,
  }
}

export const temCartaoDublador = (dados) => Boolean(dados?.nome && dados?.numeros?.length)
