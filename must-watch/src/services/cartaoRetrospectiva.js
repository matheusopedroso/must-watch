/*
 * Desenha o cartão de compartilhar da Retrospectiva num canvas e devolve o PNG. Tudo no
 * navegador, com as mesmas peças e o mesmo jeito do cartão do episódio
 * (services/cartaoImagem.js): fundo na cor da pessoa, a marca no topo, os pôsteres do período,
 * os números e, no fim, a voz que mais a acompanhou. O que entra vem de
 * utils/cartaoRetrospectiva.js (a parte testável).
 */
import { DOMINIO } from '@/utils/dominio'
import {
  FONTE_TITULO, FONTE_UI, carregarImagem, cartaoInterno, desenharCobrindo, desenharEmPng, esperarFontes, etiqueta,
  misturar, proximoQuadro, retanguloArredondado, rotulo, textoComLimite,
} from '@/services/cartaoImagem'
import { TAMANHOS } from '@/utils/cartaoCompartilhar'

const CREME = '#f4ede0'

/* imagens: { posteres: [img|null], voz: img|null } — o que faltar vira um quadro vazio */
export function desenharRetrospectiva(ctx, dados, imagens = {}, tamanho = TAMANHOS.cartao) {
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

  // topo: a marca e, do outro lado, de quem é
  let y = margem + 40
  etiqueta(ctx, 'MUST WATCH', margem, y, { fundo: 'rgba(244, 237, 224, 0.1)', cor, fonte: `700 28px ${FONTE_UI}`, altura: 64, raio: 32 })
  if (dados.pessoa) {
    ctx.font = `600 30px ${FONTE_UI}`
    ctx.fillStyle = 'rgba(244, 237, 224, 0.75)'
    ctx.textAlign = 'right'
    ctx.fillText(dados.pessoa, L - margem, y + 42)
    ctx.textAlign = 'left'
  }
  y += 64 + 48

  // os pôsteres do período, centralizados (do tamanho de 5 por linha, mesmo havendo menos)
  const posteres = dados.posteres || []
  if (posteres.length) {
    const espaco = 16
    const largura = (interno - espaco * 4) / 5
    const altura = Math.round(largura * 1.5)
    const ocupado = posteres.length * largura + (posteres.length - 1) * espaco
    let x = margem + (interno - ocupado) / 2
    posteres.forEach((_, i) => {
      const img = imagens.posteres?.[i]
      ctx.save()
      retanguloArredondado(ctx, x, y, largura, altura, 24)
      ctx.clip()
      if (img) desenharCobrindo(ctx, img, x, y, largura, altura)
      else { ctx.fillStyle = 'rgba(244, 237, 224, 0.08)'; ctx.fillRect(x, y, largura, altura) }
      ctx.restore()
      ctx.strokeStyle = 'rgba(244, 237, 224, 0.14)'
      ctx.lineWidth = 2
      retanguloArredondado(ctx, x, y, largura, altura, 24)
      ctx.stroke()
      x += largura + espaco
    })
    y += altura + 72
  } else {
    y += 24
  }

  // o período e o total: "MINHA RETROSPECTIVA" / "Seu 2026" / "Assisti 34 títulos"
  ctx.font = `800 28px ${FONTE_UI}`
  ctx.fillStyle = cor
  ctx.fillText(dados.sobre, margem, y)
  y += 88
  textoComLimite(ctx, dados.titulo, margem, y, interno, { fonte: `800 88px ${FONTE_TITULO}`, cor: CREME, maxLinhas: 1, alturaLinha: 96 })
  y += 72
  ctx.font = `800 52px ${FONTE_TITULO}`
  ctx.fillStyle = CREME
  const inicio = 'Assisti '
  ctx.fillText(inicio, margem, y)
  ctx.fillStyle = cor
  ctx.fillText(dados.total, margem + ctx.measureText(inicio).width, y)
  if (dados.frase) {
    y += 52
    textoComLimite(ctx, dados.frase, margem, y, interno, { fonte: `600 30px ${FONTE_UI}`, cor: 'rgba(244, 237, 224, 0.65)', maxLinhas: 1, alturaLinha: 36 })
  }
  y += 48

  // três números lado a lado
  const numeros = dados.numeros || []
  if (numeros.length) {
    const espaco = 24
    const largura = (interno - espaco * (numeros.length - 1)) / numeros.length
    const altura = 176
    numeros.forEach((n, i) => {
      const x = margem + i * (largura + espaco)
      cartaoInterno(ctx, x, y, largura, altura)
      textoComLimite(ctx, n.valor, x + 36, y + 92, largura - 72, { fonte: `800 60px ${FONTE_TITULO}`, cor: CREME, maxLinhas: 1, alturaLinha: 64 })
      rotulo(ctx, n.rotulo, x + 36, y + 140, 22)
    })
    y += altura + 32
  }

  // a carta da casa: a voz que mais acompanhou
  if (dados.voz) {
    const altura = 192
    cartaoInterno(ctx, margem, y, interno, altura)
    const raio = 58
    const cx = margem + 44 + raio
    const cy = y + altura / 2
    ctx.save()
    ctx.beginPath()
    ctx.arc(cx, cy, raio, 0, Math.PI * 2)
    ctx.clip()
    if (imagens.voz) desenharCobrindo(ctx, imagens.voz, cx - raio, cy - raio, raio * 2, raio * 2)
    else { ctx.fillStyle = 'rgba(244, 237, 224, 0.12)'; ctx.fillRect(cx - raio, cy - raio, raio * 2, raio * 2) }
    ctx.restore()
    ctx.strokeStyle = cor
    ctx.lineWidth = 4
    ctx.beginPath()
    ctx.arc(cx, cy, raio, 0, Math.PI * 2)
    ctx.stroke()

    const tx = cx + raio + 36
    const largura = interno - (tx - margem) - 44
    rotulo(ctx, 'A VOZ QUE MAIS ME ACOMPANHOU', tx, cy - 34)
    textoComLimite(ctx, dados.voz.nome, tx, cy + 18, largura, { fonte: `800 44px ${FONTE_TITULO}`, cor: CREME, maxLinhas: 1, alturaLinha: 48 })
    textoComLimite(ctx, dados.voz.texto, tx, cy + 60, largura, { fonte: `600 26px ${FONTE_UI}`, cor: 'rgba(244, 237, 224, 0.65)', maxLinhas: 1, alturaLinha: 30 })
    y += altura + 32
  }

  ctx.font = `600 28px ${FONTE_UI}`
  ctx.fillStyle = 'rgba(244, 237, 224, 0.45)'
  ctx.fillText(`Dublagem brasileira, episódio a episódio · ${DOMINIO}`, margem, y + 52)
  return y + 52 + margem
}

/* { posterUrls, vozUrl, aoAndar } → { blob, url } (as etapas são as do modal de compartilhar) */
export async function gerarCartaoRetrospectiva(dados, { posterUrls = [], vozUrl = null, aoAndar = null } = {}) {
  const andar = (etapa) => { try { aoAndar?.(etapa) } catch { /* só um aviso */ } }
  andar('imagens')
  const [voz, ...posteres] = await Promise.all([carregarImagem(vozUrl), ...posterUrls.map(carregarImagem)])
  andar('fontes')
  await esperarFontes()
  andar('desenho')
  await proximoQuadro()
  return desenharEmPng((ctx, t) => desenharRetrospectiva(ctx, dados, { posteres, voz }, t))
}
