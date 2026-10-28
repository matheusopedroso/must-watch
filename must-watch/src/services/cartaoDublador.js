/*
 * O cartão de compartilhar do dublador, no mesmo layout de "fundo cheio" do cartão do título
 * (services/cartaoTitulo.js):
 *   - no lugar da cena, um mosaico inclinado dos pôsteres dessa voz (primeiro os que a pessoa já
 *     viu), sumindo num fundo da cor deles
 *   - a foto do dublador no lugar do pôster, e ao lado "VOZ DA DUBLAGEM BRASILEIRA", o nome e o
 *     "Já vi N títulos com essa voz"
 *   - os números da carreira, os atores que essa voz mais dublou e o rodapé com a marca
 * O que entra vem de utils/cartaoDublador.js (a parte testável); as peças, de services/cartaoImagem.js.
 */
import {
  FONTE_TITULO, FONTE_UI, LOGO_APP, ancorarEmbaixo, carregarImagem, cartaoInterno, corDoFundo, desenharEmPng,
  esperarFontes, fotoRedonda, fundoComCena, imagemComMoldura, linhaEspacada, mosaicoDePosteres, numerosLadoALado,
  proximoQuadro, rodapeDaMarca, rotulo, textoComLimite, tituloGrande, CREME,
} from '@/services/cartaoImagem'
import { TAMANHOS, quebrarEmLinhas } from '@/utils/cartaoCompartilhar'
import { MARGEM } from '@/services/cartaoTitulo'

// o cartão do dublador tem mais blocos embaixo (números e atores): a cena e a foto (3:4) sobem
const ALTURA_CENA = 560
const FOTO = { largura: 280, altura: 373, topo: 300 }

/* o nome e o que vem com ele, ao lado da foto. `desenhar` false só mede. */
function colunaDoNome(ctx, d, x, y, largura, cor, desenhar) {
  let altura = 34
  if (desenhar) linhaEspacada(ctx, d.sobre, x, y + altura, cor, 24)
  altura += 88
  const linhas = tituloGrande(ctx, d.nome, x, y + altura, largura, { desenhar, maxLinhas: 2 })
  altura += (linhas.length - 1) * 82
  if (d.linha) {
    altura += 58
    if (desenhar) textoComLimite(ctx, d.linha, x, y + altura, largura, { fonte: `600 32px ${FONTE_UI}`, cor: 'rgba(244, 237, 224, 0.75)', maxLinhas: 1, alturaLinha: 40 })
  }
  return altura
}

/* os atores que essa voz mais dublou: foto pequena + nome (até 2 linhas) + quantos títulos */
function blocoDosAtores(ctx, atores, fotos, x, y, largura) {
  const altura = 208
  cartaoInterno(ctx, x, y, largura, altura)
  rotulo(ctx, 'A VOZ BRASILEIRA DE', x + 44, y + 56, 22)
  const coluna = (largura - 88) / 3
  const cy = y + 128
  atores.forEach((a, i) => {
    const ax = x + 44 + i * coluna
    const r = 36
    fotoRedonda(ctx, fotos?.[i], ax + r, cy, r, 'rgba(244, 237, 224, 0.2)', 2)
    const nx = ax + r * 2 + 16
    const livre = coluna - r * 2 - 32
    // "Chris Hemsworth" não cabe numa linha da coluna: o nome quebra em duas antes de cortar
    ctx.font = `800 26px ${FONTE_TITULO}`
    const linhas = quebrarEmLinhas(a.nome, livre, (t) => ctx.measureText(t).width, 2)
    const topo = cy - (linhas.length * 30 + 30) / 2
    ctx.fillStyle = CREME
    linhas.forEach((linha, j) => ctx.fillText(linha, nx, topo + 22 + j * 30))
    textoComLimite(ctx, a.texto, nx, topo + linhas.length * 30 + 26, livre, { fonte: `600 22px ${FONTE_UI}`, cor: 'rgba(244, 237, 224, 0.6)', maxLinhas: 1, alturaLinha: 26 })
  })
  return altura
}

/* imagens: { fundo (mosaico), foto, atores: [img|null], logo, base } — o que faltar, o cartão contorna */
export function desenharDublador(ctx, dados, imagens = {}, tamanho = TAMANHOS.cartao) {
  return ancorarEmbaixo(tamanho.altura, (folga) => desenharComFolga(ctx, dados, imagens, tamanho, folga))
}

function desenharComFolga(ctx, dados, imagens, { largura: L, altura: A }, folga) {
  const cor = dados.cor || '#e9b649'
  const base = imagens.base || corDoFundo(imagens.fundo, cor)
  ctx.textBaseline = 'alphabetic'
  ctx.textAlign = 'left'
  fundoComCena(ctx, imagens.fundo, L, A, ALTURA_CENA + folga, base)

  const topo = FOTO.topo + folga
  const comFoto = Boolean(imagens.foto)
  const xTexto = comFoto ? MARGEM + FOTO.largura + 56 : MARGEM
  const largura = L - xTexto - MARGEM
  const alturaTexto = colunaDoNome(ctx, dados, xTexto, 0, largura, cor, false)
  let fim
  if (comFoto) {
    imagemComMoldura(ctx, imagens.foto, MARGEM, topo, FOTO.largura, FOTO.altura)
    const yTexto = topo + Math.max(0, (FOTO.altura - alturaTexto) / 2) - 8
    colunaDoNome(ctx, dados, xTexto, yTexto, largura, cor, true)
    fim = Math.max(topo + FOTO.altura, yTexto + alturaTexto)
  } else {
    const yTexto = ALTURA_CENA + folga - 220
    colunaDoNome(ctx, dados, xTexto, yTexto, largura, cor, true)
    fim = yTexto + alturaTexto
  }

  let y = fim + 56
  const numeros = numerosLadoALado(ctx, dados.numeros, MARGEM, y, L - MARGEM * 2)
  if (numeros) y += numeros + 24
  if (dados.atores?.length) y += blocoDosAtores(ctx, dados.atores, imagens.atores, MARGEM, y, L - MARGEM * 2) + 56
  else y += 32

  y += rodapeDaMarca(ctx, { L, margem: MARGEM, y, pessoa: dados.pessoa, logo: imagens.logo, cor, credito: dados.creditoFoto })
  return y + MARGEM - 16
}

/* { fotoUrl, posterUrls, atorUrls, aoAndar } → { blob, url } (as etapas são as do modal de compartilhar) */
export async function gerarCartaoDublador(dados, { fotoUrl = null, posterUrls = [], atorUrls = [], aoAndar = null } = {}) {
  const andar = (etapa) => { try { aoAndar?.(etapa) } catch { /* só um aviso */ } }
  andar('imagens')
  const todas = await Promise.all([fotoUrl, LOGO_APP.url, ...posterUrls, ...atorUrls].map(carregarImagem))
  const [foto, logo] = todas
  const posteres = todas.slice(2, 2 + posterUrls.length)
  const atores = todas.slice(2 + posterUrls.length)
  andar('fontes')
  await esperarFontes()
  andar('desenho')
  await proximoQuadro()
  const fundo = mosaicoDePosteres(posteres, TAMANHOS.cartao.largura, ALTURA_CENA + 400)
  const imagens = { fundo, foto, atores, logo, base: corDoFundo(fundo, dados.cor || '#e9b649') }
  return desenharEmPng((ctx, t) => desenharDublador(ctx, dados, imagens, t))
}
