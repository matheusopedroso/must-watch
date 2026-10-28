/*
 * O cartão de compartilhar da Retrospectiva, no mesmo layout de "fundo cheio" do cartão do
 * título (services/cartaoTitulo.js): no lugar da cena, um mosaico inclinado dos pôsteres do
 * período, sumindo num fundo da cor deles; por cima, "MINHA RETROSPECTIVA", "Meu 2026" e
 * "Assisti 34 títulos"; embaixo, os números, a voz que mais acompanhou e o rodapé com a marca.
 * O que entra vem de utils/cartaoRetrospectiva.js (a parte testável); as peças, de
 * services/cartaoImagem.js.
 */
import {
  CREME, FONTE_TITULO, FONTE_UI, LOGO_APP, ancorarEmbaixo, blocoDaVoz, carregarImagem, corDoFundo, desenharEmPng,
  esperarFontes, fundoComCena, linhaEspacada, mosaicoDePosteres, numerosLadoALado, proximoQuadro, rodapeDaMarca,
  textoComLimite, tituloGrande,
} from '@/services/cartaoImagem'
import { TAMANHOS } from '@/utils/cartaoCompartilhar'
import { ALTURA_CENA, MARGEM } from '@/services/cartaoTitulo'

/* imagens: { fundo (mosaico), voz, logo, base } — o que faltar, o cartão contorna */
export function desenharRetrospectiva(ctx, dados, imagens = {}, tamanho = TAMANHOS.cartao) {
  return ancorarEmbaixo(tamanho.altura, (folga) => desenharComFolga(ctx, dados, imagens, tamanho, folga))
}

function desenharComFolga(ctx, dados, imagens, { largura: L, altura: A }, folga) {
  const cor = dados.cor || '#e9b649'
  const base = imagens.base || corDoFundo(imagens.fundo, cor)
  const interno = L - MARGEM * 2
  ctx.textBaseline = 'alphabetic'
  ctx.textAlign = 'left'
  fundoComCena(ctx, imagens.fundo, L, A, ALTURA_CENA + folga, base)

  // o período e o total, por cima do fim do mosaico
  let y = ALTURA_CENA + folga - 260
  linhaEspacada(ctx, dados.sobre, MARGEM, y, cor, 26)
  y += 104
  tituloGrande(ctx, dados.titulo, MARGEM, y, interno, { tamanho: 104, alturaLinha: 108, maxLinhas: 1 })
  y += 84
  ctx.font = `800 56px ${FONTE_TITULO}`
  ctx.fillStyle = CREME
  const inicio = 'Assisti '
  ctx.fillText(inicio, MARGEM, y)
  ctx.fillStyle = cor
  ctx.fillText(dados.total, MARGEM + ctx.measureText(inicio).width, y)
  if (dados.frase) {
    y += 54
    textoComLimite(ctx, dados.frase, MARGEM, y, interno, { fonte: `600 32px ${FONTE_UI}`, cor: 'rgba(244, 237, 224, 0.72)', maxLinhas: 1, alturaLinha: 38 })
  }
  y += 56

  const numeros = numerosLadoALado(ctx, dados.numeros, MARGEM, y, interno)
  if (numeros) y += numeros + 24

  // a carta da casa: a voz que mais acompanhou
  if (dados.voz) {
    y += blocoDaVoz(ctx, { img: imagens.voz, rotulo: 'A VOZ QUE MAIS ME ACOMPANHOU', nome: dados.voz.nome, texto: dados.voz.texto }, MARGEM, y, interno, cor) + 56
  } else y += 32

  y += rodapeDaMarca(ctx, { L, margem: MARGEM, y, pessoa: dados.pessoa, logo: imagens.logo, cor })
  return y + MARGEM - 16
}

/* { posterUrls, vozUrl, aoAndar } → { blob, url } (as etapas são as do modal de compartilhar) */
export async function gerarCartaoRetrospectiva(dados, { posterUrls = [], vozUrl = null, aoAndar = null } = {}) {
  const andar = (etapa) => { try { aoAndar?.(etapa) } catch { /* só um aviso */ } }
  andar('imagens')
  const [voz, logo, ...posteres] = await Promise.all([carregarImagem(vozUrl), carregarImagem(LOGO_APP.url), ...posterUrls.map(carregarImagem)])
  andar('fontes')
  await esperarFontes()
  andar('desenho')
  await proximoQuadro()
  const fundo = mosaicoDePosteres(posteres, TAMANHOS.cartao.largura, ALTURA_CENA + 360)
  const imagens = { fundo, voz, logo, base: corDoFundo(fundo, dados.cor || '#e9b649') }
  return desenharEmPng((ctx, t) => desenharRetrospectiva(ctx, dados, imagens, t))
}
