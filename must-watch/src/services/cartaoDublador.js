/*
 * Desenha o cartão de compartilhar do dublador num canvas e devolve o PNG. Tudo no navegador,
 * com as mesmas peças dos outros cartões (services/cartaoImagem.js): fundo na cor de quem
 * posta, a marca no topo, a foto e o nome da voz, os pôsteres (primeiro os que a pessoa já
 * viu), os números da carreira e os atores que essa voz mais dublou. O que entra vem de
 * utils/cartaoDublador.js (a parte testável).
 */
import { DOMINIO } from '@/utils/dominio'
import {
  FONTE_TITULO, FONTE_UI, carregarImagem, cartaoInterno, desenharCobrindo, desenharEmPng, esperarFontes, etiqueta,
  misturar, proximoQuadro, retanguloArredondado, rotulo, textoComLimite,
} from '@/services/cartaoImagem'
import { TAMANHOS, quebrarEmLinhas } from '@/utils/cartaoCompartilhar'

const CREME = '#f4ede0'

/* foto redonda com o aro na cor; sem foto, um círculo vazio */
function fotoRedonda(ctx, img, cx, cy, raio, cor, aro = 4) {
  ctx.save()
  ctx.beginPath()
  ctx.arc(cx, cy, raio, 0, Math.PI * 2)
  ctx.clip()
  if (img) desenharCobrindo(ctx, img, cx - raio, cy - raio, raio * 2, raio * 2)
  else { ctx.fillStyle = 'rgba(244, 237, 224, 0.12)'; ctx.fillRect(cx - raio, cy - raio, raio * 2, raio * 2) }
  ctx.restore()
  ctx.strokeStyle = cor
  ctx.lineWidth = aro
  ctx.beginPath()
  ctx.arc(cx, cy, raio, 0, Math.PI * 2)
  ctx.stroke()
}

/* imagens: { foto, posteres: [img|null], atores: [img|null] } — o que faltar vira um quadro vazio */
export function desenharDublador(ctx, dados, imagens = {}, tamanho = TAMANHOS.cartao) {
  const { largura: L, altura: A } = tamanho
  const cor = dados.cor || '#e9b649'
  const margem = 72
  const interno = L - margem * 2

  const fundo = ctx.createLinearGradient(0, 0, L * 0.4, A)
  fundo.addColorStop(0, '#14100b')
  fundo.addColorStop(1, misturar(cor, '#14100b', 0.78))
  ctx.fillStyle = fundo
  ctx.fillRect(0, 0, L, A)
  ctx.textBaseline = 'alphabetic'
  ctx.textAlign = 'left'

  // topo: a marca e, do outro lado, de quem é o cartão
  let y = margem + 40
  etiqueta(ctx, 'MUST WATCH', margem, y, { fundo: 'rgba(244, 237, 224, 0.1)', cor, fonte: `700 28px ${FONTE_UI}`, altura: 64, raio: 32 })
  if (dados.pessoa) {
    ctx.font = `600 30px ${FONTE_UI}`
    ctx.fillStyle = 'rgba(244, 237, 224, 0.75)'
    ctx.textAlign = 'right'
    ctx.fillText(dados.pessoa, L - margem, y + 42)
    ctx.textAlign = 'left'
  }
  y += 64 + 56

  // a voz: foto grande à esquerda; à direita, o rótulo, o nome (até 2 linhas) e o "já vi"
  const raio = 112
  fotoRedonda(ctx, imagens.foto, margem + raio, y + raio, raio, cor, 6)
  const tx = margem + raio * 2 + 48
  const larguraTexto = L - margem - tx
  ctx.font = `800 76px ${FONTE_TITULO}`
  const linhasNome = quebrarEmLinhas(dados.nome, larguraTexto, (t) => ctx.measureText(t).width, 2)
  const alturaNome = 82
  // o bloco de texto fica centrado na altura da foto
  const alturaBloco = 26 + 32 + linhasNome.length * alturaNome - (alturaNome - 64) + (dados.linha ? 56 : 0)
  let ty = y + raio - alturaBloco / 2 + 26
  ctx.font = `800 26px ${FONTE_UI}`
  ctx.fillStyle = cor
  ctx.fillText(dados.sobre, tx, ty)
  ty += 32 + 64
  ctx.font = `800 76px ${FONTE_TITULO}`
  ctx.fillStyle = CREME
  linhasNome.forEach((linha, i) => ctx.fillText(linha, tx, ty + i * alturaNome))
  ty += (linhasNome.length - 1) * alturaNome
  if (dados.linha) {
    textoComLimite(ctx, dados.linha, tx, ty + 56, larguraTexto, { fonte: `600 30px ${FONTE_UI}`, cor: 'rgba(244, 237, 224, 0.72)', maxLinhas: 1, alturaLinha: 36 })
  }
  y += raio * 2 + 48

  // os pôsteres: 6 por linha (do tamanho de 6, mesmo havendo menos, centralizados)
  const posteres = dados.posteres || []
  if (posteres.length) {
    const espaco = 16
    const largura = (interno - espaco * 5) / 6
    const altura = Math.round(largura * 1.5)
    const ocupado = posteres.length * largura + (posteres.length - 1) * espaco
    let x = margem + (interno - ocupado) / 2
    posteres.forEach((_, i) => {
      const img = imagens.posteres?.[i]
      ctx.save()
      retanguloArredondado(ctx, x, y, largura, altura, 20)
      ctx.clip()
      if (img) desenharCobrindo(ctx, img, x, y, largura, altura)
      else { ctx.fillStyle = 'rgba(244, 237, 224, 0.08)'; ctx.fillRect(x, y, largura, altura) }
      ctx.restore()
      ctx.strokeStyle = 'rgba(244, 237, 224, 0.14)'
      ctx.lineWidth = 2
      retanguloArredondado(ctx, x, y, largura, altura, 20)
      ctx.stroke()
      x += largura + espaco
    })
    y += altura + 40
  }

  // os números da carreira, lado a lado
  const numeros = dados.numeros || []
  if (numeros.length) {
    const espaco = 24
    const largura = (interno - espaco * (numeros.length - 1)) / numeros.length
    const altura = 160
    numeros.forEach((n, i) => {
      const x = margem + i * (largura + espaco)
      cartaoInterno(ctx, x, y, largura, altura)
      textoComLimite(ctx, n.valor, x + 36, y + 84, largura - 72, { fonte: `800 60px ${FONTE_TITULO}`, cor: CREME, maxLinhas: 1, alturaLinha: 64 })
      textoComLimite(ctx, n.rotulo, x + 36, y + 128, largura - 72, { fonte: `700 22px ${FONTE_UI}`, cor: 'rgba(244, 237, 224, 0.5)', maxLinhas: 1, alturaLinha: 26 })
    })
    y += altura + 24
  }

  // os atores que essa voz mais dublou: foto pequena + nome (até 2 linhas) + quantos títulos
  const atores = dados.atores || []
  if (atores.length) {
    const altura = 208
    cartaoInterno(ctx, margem, y, interno, altura)
    rotulo(ctx, 'A VOZ BRASILEIRA DE', margem + 44, y + 56)
    const coluna = (interno - 88) / 3
    const cy = y + 128
    atores.forEach((a, i) => {
      const x = margem + 44 + i * coluna
      const r = 36
      fotoRedonda(ctx, imagens.atores?.[i], x + r, cy, r, 'rgba(244, 237, 224, 0.2)', 2)
      const nx = x + r * 2 + 16
      const largura = coluna - r * 2 - 32
      // "Chris Hemsworth" não cabe numa linha da coluna: o nome quebra em duas antes de cortar
      ctx.font = `800 26px ${FONTE_TITULO}`
      const linhas = quebrarEmLinhas(a.nome, largura, (t) => ctx.measureText(t).width, 2)
      const topo = cy - (linhas.length * 30 + 30) / 2
      ctx.fillStyle = CREME
      linhas.forEach((linha, j) => ctx.fillText(linha, nx, topo + 22 + j * 30))
      textoComLimite(ctx, a.texto, nx, topo + linhas.length * 30 + 26, largura, { fonte: `600 22px ${FONTE_UI}`, cor: 'rgba(244, 237, 224, 0.6)', maxLinhas: 1, alturaLinha: 26 })
    })
    y += altura + 32
  }

  ctx.font = `600 28px ${FONTE_UI}`
  ctx.fillStyle = 'rgba(244, 237, 224, 0.45)'
  ctx.fillText(`Dublagem brasileira, episódio a episódio · ${DOMINIO}`, margem, y + 52)
  // foto do Commons: o autor e a licença (obrigatório), discreto, embaixo de tudo
  if (dados.creditoFoto) {
    textoComLimite(ctx, dados.creditoFoto, margem, y + 92, interno, { fonte: `600 20px ${FONTE_UI}`, cor: 'rgba(244, 237, 224, 0.4)', maxLinhas: 1, alturaLinha: 24 })
    return y + 92 + margem
  }
  return y + 52 + margem
}

/* { fotoUrl, posterUrls, atorUrls, aoAndar } → { blob, url } (as etapas são as do modal de compartilhar) */
export async function gerarCartaoDublador(dados, { fotoUrl = null, posterUrls = [], atorUrls = [], aoAndar = null } = {}) {
  const andar = (etapa) => { try { aoAndar?.(etapa) } catch { /* só um aviso */ } }
  andar('imagens')
  const todas = await Promise.all([fotoUrl, ...posterUrls, ...atorUrls].map(carregarImagem))
  const foto = todas[0]
  const posteres = todas.slice(1, 1 + posterUrls.length)
  const atores = todas.slice(1 + posterUrls.length)
  andar('fontes')
  await esperarFontes()
  andar('desenho')
  await proximoQuadro()
  return desenharEmPng((ctx, t) => desenharDublador(ctx, dados, { foto, posteres, atores }, t))
}
