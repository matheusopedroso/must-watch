/*
 * O cartão de compartilhar de uma lista (desenho em services/cartaoLista.js), na parte que não
 * depende de navegador: o que entra na imagem. Mesmo espírito dos outros cartões
 * (utils/cartaoCompartilhar.js): na cor de destaque de quem posta, com o nome dela no rodapé.
 *
 *   no fundo   a cena do topo da lista (o banner escolhido ou a do título de capa; sem nenhuma,
 *              o mosaico dos pôsteres)
 *   por cima   "MINHA LISTA" / "LISTA DE FULANO" / "LISTA NUMERADA", o nome e "20 títulos ·
 *              12 filmes · 8 séries", e quanto quem posta já viu
 *   embaixo    os 5 primeiros pôsteres (na lista numerada, com o #1, #2…)
 *
 * Nada aqui consulta: os itens, a capa e o histórico já estão na tela.
 * Testes em tests/cartao-lista.test.mjs.
 */
import { plural, resumoTipos } from '@/utils/midia'
import { naOrdemDaLista, temPosicoes } from '@/utils/listas'

export const MAX_POSTERES_LISTA = 5

/* de qual título vem a cena: o de capa, senão o 1º com código do TMDB (o mesmo do HeroLista) */
export function destaqueDaLista(itens = [], capaChave = null) {
  const comCodigo = (i) => i?.tipo && i?.id
  return itens.find((i) => i.chave === capaChave && comCodigo(i)) || itens.find(comCodigo) || null
}

/* os pôsteres: na numerada, os primeiros da ordem; nas outras, o de capa primeiro */
export function posteresDaLista(itens = [], { capaChave = null, numerada = false, max = MAX_POSTERES_LISTA } = {}) {
  const comPoster = itens.filter((i) => i?.poster)
  const ordem = numerada || !capaChave ? comPoster : [
    ...comPoster.filter((i) => i.chave === capaChave),
    ...comPoster.filter((i) => i.chave !== capaChave),
  ]
  return ordem.slice(0, max).map((i) => ({
    poster: i.poster,
    posicao: numerada && Number(i.posicao) > 0 ? Number(i.posicao) : null,
  }))
}

/*
 * { nome, itens, capaChave, banner, dono, ehDono, jaVi, perfil, cor } → os dados do desenho, ou
 * null sem título nenhum.
 *   dono    { nome } na lista pública de outra pessoa ("LISTA DE FULANO"); a sua é "MINHA LISTA"
 *   jaVi(chave) → true se quem posta já viu o título (store do histórico)
 */
export function dadosDaLista({
  nome = '', itens = [], capaChave = null, banner = null, dono = null, ehDono = true,
  jaVi = () => false, perfil = null, cor = null,
} = {}) {
  const lista = naOrdemDaLista(itens || [])
  if (!String(nome).trim() || !lista.length) return null
  const numerada = temPosicoes(lista)
  const destaque = destaqueDaLista(lista, capaChave)
  const vistos = lista.filter((i) => jaVi(i.chave)).length
  const tipos = resumoTipos(lista)
  const nomeDoPerfil = [perfil?.nome, perfil?.sobrenome].filter(Boolean).join(' ').trim()
  const deOutro = !ehDono && dono?.nome
  return {
    sobre: deOutro ? `LISTA DE ${String(dono.nome).trim().split(/\s+/)[0].toLocaleUpperCase('pt-BR')}` : numerada ? 'MINHA LISTA NUMERADA' : 'MINHA LISTA',
    nome: String(nome).trim(),
    titulo: String(nome).trim(), // o título do compartilhamento (navigator.share)
    // "20 títulos · 12 filmes · 8 séries" (só detalha quando mistura os dois)
    linha: [plural(lista.length, 'título', 'títulos'), tipos.includes('·') ? tipos : ''].filter(Boolean).join(' · '),
    progresso: vistos ? {
      vistos, total: lista.length,
      pct: Math.round((vistos / lista.length) * 100),
      texto: vistos >= lista.length ? 'Já vi todos' : `Já vi ${vistos} de ${lista.length}`,
    } : null,
    // a cena: o banner escolhido (caminho do TMDB) ou a guardada no título de capa; sem nenhuma, mosaico
    cena: banner || destaque?.fundo || null,
    posteres: posteresDaLista(lista, { capaChave, numerada }),
    pessoa: nomeDoPerfil || null,
    cor: cor || null,
  }
}

export const temCartaoLista = (dados) => Boolean(dados?.nome && dados?.posteres?.length)
