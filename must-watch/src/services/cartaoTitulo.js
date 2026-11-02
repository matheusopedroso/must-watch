/*
 * O cartão de compartilhar um título (filme, série, temporada, episódio), no layout de "fundo
 * cheio" — como o topo da página do título:
 *
 *   ┌────────────────────────────────┐
 *   │   a cena na largura inteira     │  some no fundo, que tem a cor da própria cena
 *   │ ┌──────┐                        │
 *   │ │pôster│  Título grande          │
 *   │ │      │  Gênero / série         │
 *   │ │      │  2019 · 2H 12MIN        │
 *   │ └──────┘  ★ 4,5/5 · tags/progresso│
 *   │ [ com a voz de · dublador ]      │
 *   │ Compartilhado por      [logo]    │
 *   └────────────────────────────────┘
 *
 * O que entra (nota, tags, média, progresso, dublador) está em utils/cartaoCompartilhar.js, a
 * parte testável; as peças de desenho (as mesmas do dublador e da Retrospectiva) em
 * services/cartaoImagem.js. Nada aqui lê do banco.
 */
import { TAMANHOS, textoDaMedia } from '@/utils/cartaoCompartilhar'
import { estrelasComVirgula, notaEmEstrelas } from '@/utils/listaAvaliacoes'
import {
  CREME, FONTE_TITULO, FONTE_UI, LOGO_APP, ancorarEmbaixo, blocoDaVoz, carregarImagem, corComAlfa, corDoFundo,
  desenharEmPng, esperarFontes, estrela, etiqueta, fundoComCena, imagemComMoldura, linhaEspacada, proximoQuadro,
  retanguloArredondado, rodapeDaMarca, rotulo, textoComLimite, tituloGrande,
} from '@/services/cartaoImagem'

export const MARGEM = 72
export const ALTURA_CENA = 660
export const POSTER = { largura: 312, altura: 468, topo: 420 }
const SUAVE = 'rgba(244, 237, 224, 0.72)'

/*
 * A coluna do texto (ao lado do pôster): título, selo, linha, nota e tags ou progresso.
 * `desenhar` false só mede — assim dá para centralizar a coluna na altura do pôster.
 */
function colunaDeTexto(ctx, d, x, y, largura, cor, desenhar) {
  const linhas = tituloGrande(ctx, d.titulo, x, y + 70, largura, { desenhar })
  let altura = 70 + (linhas.length - 1) * 82
  const escrever = (fn) => { if (desenhar) fn() }

  // o selo (gênero, ou a série do episódio/temporada), mais discreto
  if (d.selo) {
    altura += 56
    const yy = y + altura
    escrever(() => textoComLimite(ctx, d.selo, x, yy, largura, { fonte: `600 38px ${FONTE_UI}`, cor: SUAVE, maxLinhas: 1, alturaLinha: 44 }))
  }
  // a linha (ano · duração, T01 · E03…) na cor da pessoa
  if (d.linha) {
    altura += 50
    const yy = y + altura
    escrever(() => linhaEspacada(ctx, d.linha, x, yy, cor))
  }

  // a nota da pessoa (ou a média dos episódios), em estrelas: estrela, o número e o "/5"
  // (no banco a nota é de 0 a 10, cada meia estrela vale 1 — utils/listaAvaliacoes.js)
  if (d.nota !== null || d.media) {
    altura += 92
    const yy = y + altura
    escrever(() => {
      estrela(ctx, x + 26, yy - 22, 26, cor)
      const numero = d.nota !== null ? estrelasComVirgula(notaEmEstrelas(d.nota)) : textoDaMedia(Math.round(d.media.media * 5) / 10)
      ctx.font = `800 64px ${FONTE_TITULO}`
      ctx.fillStyle = CREME
      ctx.fillText(numero, x + 68, yy)
      const ln = ctx.measureText(numero).width
      ctx.font = `700 30px ${FONTE_UI}`
      ctx.fillStyle = 'rgba(244, 237, 224, 0.55)'
      ctx.fillText('/5', x + 68 + ln + 8, yy)
      const l10 = ctx.measureText('/5').width
      const legenda = d.nota !== null ? 'MINHA NOTA' : `MINHA MÉDIA · ${d.media.quantos} ${d.media.quantos === 1 ? 'EPISÓDIO' : 'EPISÓDIOS'}`
      rotulo(ctx, legenda, x + 68 + ln + 8 + l10 + 24, yy - 6, 22)
    })
  }

  // as palavras que a pessoa escreveu (o que couber numa linha)
  if (d.tags.length) {
    altura += 36
    const yy = y + altura
    escrever(() => {
      let tx = x
      for (const tag of d.tags) {
        ctx.font = `700 28px ${FONTE_UI}`
        if (tx + ctx.measureText(tag).width + 48 > x + largura) break
        tx += etiqueta(ctx, tag, tx, yy, { fundo: corComAlfa(cor, 0.18), cor, fonte: `700 28px ${FONTE_UI}`, altura: 60, raio: 30, respiro: 24 }) + 12
      }
    })
    altura += 60
  } else if (d.progresso) {
    // o progresso na série/temporada: "10 de 10 episódios" e a barra
    altura += 60
    const yy = y + altura
    escrever(() => {
      textoComLimite(ctx, d.progresso.texto, x, yy, largura - 120, { fonte: `700 32px ${FONTE_UI}`, cor: CREME, maxLinhas: 1, alturaLinha: 36 })
      ctx.font = `800 26px ${FONTE_UI}`
      ctx.fillStyle = cor
      ctx.textAlign = 'right'
      ctx.fillText(d.progresso.completo ? 'EM DIA' : `${d.progresso.pct}%`, x + largura, yy)
      ctx.textAlign = 'left'
      barra(ctx, x, yy + 24, largura, d.progresso.pct, cor)
    })
    altura += 38
  }
  return altura
}

/* a barra de progresso da tela: trilho fraco e o preenchimento na cor da pessoa */
function barra(ctx, x, y, largura, pct, cor) {
  const altura = 14
  ctx.fillStyle = 'rgba(244, 237, 224, 0.16)'
  retanguloArredondado(ctx, x, y, largura, altura, altura / 2)
  ctx.fill()
  const cheio = Math.round((largura * Math.max(0, Math.min(100, pct))) / 100)
  if (cheio < 2) return
  ctx.fillStyle = cor
  retanguloArredondado(ctx, x, y, cheio, altura, altura / 2)
  ctx.fill()
}

/*
 * `dados`: de dadosDoFilme/Serie/Temporada/Episodio. `imagens`: { cena, poster, dublador, logo,
 * base } — qualquer uma pode faltar e o cartão se ajusta. Devolve a altura que o conteúdo pediu.
 */
export function desenharCartao(ctx, dados, imagens = {}, tamanho = TAMANHOS.cartao) {
  return ancorarEmbaixo(tamanho.altura, (folga) => desenharComFolga(ctx, dados, imagens, tamanho, folga))
}

function desenharComFolga(ctx, dados, imagens, { largura: L, altura: A }, folga) {
  const cor = dados.cor || '#e9b649'
  const base = imagens.base || corDoFundo(imagens.cena, cor)
  ctx.textBaseline = 'alphabetic'
  ctx.textAlign = 'left'
  fundoComCena(ctx, imagens.cena, L, A, ALTURA_CENA + folga, base)

  // pôster à esquerda; sem pôster, o texto ocupa a largura toda
  const comPoster = Boolean(imagens.poster)
  const topo = POSTER.topo + folga
  const xTexto = comPoster ? MARGEM + POSTER.largura + 56 : MARGEM
  const largura = L - xTexto - MARGEM
  const alturaTexto = colunaDeTexto(ctx, dados, xTexto, 0, largura, cor, false)
  let fim
  if (comPoster) {
    imagemComMoldura(ctx, imagens.poster, MARGEM, topo, POSTER.largura, POSTER.altura)
    // a coluna fica no meio da altura do pôster (ou começa com ele, se for mais alta)
    const yTexto = topo + Math.max(0, (POSTER.altura - alturaTexto) / 2) - 8
    colunaDeTexto(ctx, dados, xTexto, yTexto, largura, cor, true)
    fim = Math.max(topo + POSTER.altura, yTexto + alturaTexto)
  } else {
    const yTexto = ALTURA_CENA + folga - 200
    colunaDeTexto(ctx, dados, xTexto, yTexto, largura, cor, true)
    fim = yTexto + alturaTexto
  }

  let y = fim + 56
  if (dados.dublador) {
    const dub = dados.dublador
    y += blocoDaVoz(ctx, {
      img: imagens.dublador,
      rotulo: dub.personagem ? `COM A VOZ DE · ${dub.personagem.toLocaleUpperCase('pt-BR')}` : 'COM A VOZ DE',
      nome: dub.nome,
    }, MARGEM, y, L - MARGEM * 2, cor) + 56
  } else y += 8

  y += rodapeDaMarca(ctx, { L, margem: MARGEM, y, pessoa: dados.pessoa, logo: imagens.logo, cor })
  return y + MARGEM - 16
}

/*
 * Monta o cartão e devolve { blob, url, semCena }. As fontes são esperadas antes de desenhar: sem
 * isso o canvas desenha com a fonte do sistema e o cartão sai com outra cara.
 */
export async function gerarCartao(dados, {
  cenaUrl = null, posterUrl = null, dubladorUrl = null, tamanho = TAMANHOS.cartao, aoAndar = null,
} = {}) {
  /* a tela acompanha em que passo está; um aviso que falhe não pode derrubar a geração */
  const andar = (etapa) => { try { aoAndar?.(etapa) } catch { /* só um aviso */ } }

  andar('imagens')
  const [cena, poster, dublador, logo] = await Promise.all([
    carregarImagem(cenaUrl), carregarImagem(posterUrl), carregarImagem(dubladorUrl), carregarImagem(LOGO_APP.url),
  ])

  andar('fontes')
  await esperarFontes()

  // daqui em diante é síncrono e trava a tela: um quadro para o aviso "montando" ser pintado
  andar('desenho')
  await proximoQuadro()

  // a cor do fundo uma vez só (as duas passadas usam a mesma)
  const imagens = { cena, poster, dublador, logo, base: corDoFundo(cena, dados.cor || '#e9b649') }
  const png = await desenharEmPng((ctx, t) => desenharCartao(ctx, dados, imagens, t), tamanho)
  return { ...png, semCena: Boolean(cenaUrl) && !cena }
}
