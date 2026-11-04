/*
 * A imagem para postar da página especial (components/especial/PaginaEspecial.vue → "Imagem"). Usa
 * o mesmo desenho do cartão da lista e da coleção (services/cartaoLista.js), então a forma dos dados
 * é a de utils/cartaoLista.js → dadosDaLista:
 *
 *   no fundo   a cena do topo da página (a escolhida, ou a do 1º título com uma)
 *   por cima   "ESPECIAL MUST WATCH", o nome e "20 filmes · faltam 51 dias" (ou "é hoje!"),
 *              e quanto quem posta já viu
 *   embaixo    os primeiros pôsteres da página
 *   a cor      a do tema do especial (Halloween, Natal, Oscar); sem tema, a de quem posta
 *
 * Nada aqui consulta: os títulos e o progresso já estão na tela. Testes em tests/especiais.test.mjs.
 */
import { posteresDaLista } from '@/utils/cartaoLista'
import { unidadeDosTitulos } from '@/utils/colecaoBase'
import { contagemRegressiva, fundoDoEspecial, momentoDaContagem } from '@/utils/especiais'
import { temaPorId } from '@/utils/temas'

/* "faltam 51 dias" / "faltam 5 h" / "é hoje!" / '' (sem contagem, ou já passou) */
export function linhaDaContagem(contagem, agora = Date.now()) {
  if (!contagem?.ate) return ''
  const momento = momentoDaContagem(contagem.ate, agora)
  if (momento === 'agora') return 'é hoje!'
  if (momento !== 'antes') return ''
  const { dias, horas, minutos } = contagemRegressiva(contagem.ate, agora)
  if (dias) return `faltam ${dias} ${dias === 1 ? 'dia' : 'dias'}`
  return horas ? `faltam ${horas} h` : `faltam ${minutos} min`
}

/*
 * { especial, titulos, progresso, perfil, cor, agora } → os dados do desenho, ou null
 *   titulos    os da página (utils/especiais.js → titulosDoEspecial)
 *   progresso  { total, vistos } (progressoDoEspecial)
 */
export function dadosDoEspecial({ especial = null, titulos = [], progresso = null, perfil = null, cor = null, agora = Date.now() } = {}) {
  const nome = String(especial?.titulo || '').trim()
  const lista = (titulos || []).filter((t) => t?.chave)
  if (!nome || !lista.length) return null
  const u = unidadeDosTitulos(lista)
  const { vistos = 0, total = lista.length } = progresso || {}
  const tema = temaPorId(especial.tema)
  const nomeDoPerfil = [perfil?.nome, perfil?.sobrenome].filter(Boolean).join(' ').trim()
  return {
    sobre: 'ESPECIAL MUST WATCH',
    nome,
    titulo: nome, // o título do compartilhamento (navigator.share)
    linha: [`${lista.length} ${lista.length === 1 ? u.um : u.varios}`, linhaDaContagem(especial.contagem, agora)].filter(Boolean).join(' · '),
    progresso: vistos ? {
      vistos, total,
      pct: Math.round((vistos / total) * 100),
      texto: vistos >= total ? 'Já vi todos' : `Já vi ${vistos} de ${total}`,
    } : null,
    cena: fundoDoEspecial(especial) || lista.find((t) => t.fundo)?.fundo || null,
    posteres: posteresDaLista(lista),
    pessoa: nomeDoPerfil || null,
    cor: tema ? `rgb(${tema.destaque.rgb})` : cor || null,
  }
}
