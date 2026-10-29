/*
 * A imagem para postar da franquia ou da coleção (components/colecao/PaginaColecao.vue → "Imagem").
 * Usa o mesmo desenho do cartão da lista (services/cartaoLista.js), então a forma dos dados é a
 * mesma de utils/cartaoLista.js → dadosDaLista:
 *
 *   no fundo   a cena da coleção (a da capa, ou a do 1º título)
 *   por cima   "FRANQUIA" / "COLEÇÃO", o nome e "14 títulos · 1977 – 2023 · nota média 7,4",
 *              e quanto quem posta já viu (do que já estreou)
 *   embaixo    os 5 primeiros pôsteres (numerada: com o #1, #2…)
 *
 * Nada aqui consulta: os títulos e os números (utils/franquia.js → resumoDaFranquia) já estão na
 * tela. Testes em tests/cartao-colecao.test.mjs.
 */
import { plural } from '@/utils/midia'
import { posteresDaLista } from '@/utils/cartaoLista'
import { rotuloDoTipo, unidadeDosTitulos } from '@/utils/colecoes'
import { textoDoPeriodo } from '@/utils/franquia'

/* 7.4 → "7,4" (a fonte do cartão não tem o ★: a média vai por extenso) */
const decimal = (n) => Number(n).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

/*
 * { tipo, nome, itens, fundo, numerada, resumo, perfil, cor } → os dados do desenho, ou null
 *   resumo  o de resumoDaFranquia (total, lancados, vistos, periodo, mediaTmdb)
 */
export function dadosDaColecao({ tipo = 'franquia', nome = '', itens = [], fundo = null, numerada = false, resumo = null, perfil = null, cor = null } = {}) {
  const titulos = (itens || []).filter((i) => i?.chave)
  if (!String(nome).trim() || !titulos.length) return null
  const u = unidadeDosTitulos(titulos)
  const r = resumo || {}
  const total = r.total ?? titulos.length
  const vistos = r.vistos || 0
  const base = r.lancados || total
  const nomeDoPerfil = [perfil?.nome, perfil?.sobrenome].filter(Boolean).join(' ').trim()
  return {
    sobre: rotuloDoTipo(tipo).toLocaleUpperCase('pt-BR'),
    nome: String(nome).trim(),
    titulo: String(nome).trim(), // o título do compartilhamento (navigator.share)
    linha: [
      plural(total, u.um, u.varios),
      textoDoPeriodo(r.periodo),
      r.mediaTmdb ? `nota média ${decimal(r.mediaTmdb)}` : '',
    ].filter(Boolean).join(' · '),
    progresso: vistos ? {
      vistos, total: base,
      pct: Math.round((vistos / base) * 100),
      texto: vistos >= base ? 'Já vi todos' : `Já vi ${vistos} de ${base}`,
    } : null,
    cena: fundo || titulos.find((i) => i.fundo)?.fundo || null,
    posteres: posteresDaLista(numerada ? titulos.map((i, n) => ({ ...i, posicao: n + 1 })) : titulos, { numerada }),
    pessoa: nomeDoPerfil || null,
    cor: cor || null,
  }
}
