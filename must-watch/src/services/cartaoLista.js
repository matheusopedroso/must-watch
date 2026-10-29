/*
 * O cartão de compartilhar de uma lista, no mesmo layout de "fundo cheio" dos outros cartões
 * (services/cartaoTitulo.js): a cena da lista (ou o mosaico dos pôsteres) no fundo, "MINHA LISTA",
 * o nome, quantos títulos e quanto já vi por cima; embaixo, os 5 primeiros pôsteres (com o #1,
 * #2… na lista numerada) e o rodapé com a marca. O que entra vem de utils/cartaoLista.js (a
 * parte testável); as peças, de services/cartaoImagem.js.
 * A franquia e a coleção usam o mesmo desenho, com "FRANQUIA" / "COLEÇÃO" no lugar de "MINHA LISTA"
 * (utils/cartaoColecao.js).
 */
import {
  CREME, FONTE_TITULO, FONTE_UI, LOGO_APP, ancorarEmbaixo, carregarImagem, corDoFundo, desenharEmPng, esperarFontes,
  etiqueta, fundoComCena, imagemComMoldura, linhaEspacada, mosaicoDePosteres, proximoQuadro, retanguloArredondado,
  rodapeDaMarca, textoComLimite, tituloGrande,
} from '@/services/cartaoImagem'
import { TAMANHOS } from '@/utils/cartaoCompartilhar'
import { ALTURA_CENA, MARGEM } from '@/services/cartaoTitulo'

/* a barra de "Já vi 12 de 20" (a mesma do topo da lista) */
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

/* os pôsteres lado a lado (do tamanho de 5, centralizados), com o "#1" na lista numerada */
function fileiraDePosteres(ctx, posteres, imagens, x, y, largura, cor) {
  const espaco = 16
  const l = (largura - espaco * 4) / 5
  const a = Math.round(l * 1.5)
  const ocupado = posteres.length * l + (posteres.length - 1) * espaco
  let px = x + (largura - ocupado) / 2
  posteres.forEach((p, i) => {
    imagemComMoldura(ctx, imagens?.[i], px, y, l, a, 20)
    if (p.posicao) {
      etiqueta(ctx, `#${p.posicao}`, px + 12, y + 12, { fundo: 'rgba(10, 8, 5, 0.82)', cor, fonte: `800 26px ${FONTE_UI}`, altura: 48, raio: 24, respiro: 16 })
    }
    px += l + espaco
  })
  return a
}

/* imagens: { fundo (cena ou mosaico), posteres: [img|null], logo, base } */
export function desenharLista(ctx, dados, imagens = {}, tamanho = TAMANHOS.cartao) {
  return ancorarEmbaixo(tamanho.altura, (folga) => desenharComFolga(ctx, dados, imagens, tamanho, folga))
}

function desenharComFolga(ctx, dados, imagens, { largura: L, altura: A }, folga) {
  const cor = dados.cor || '#e9b649'
  const base = imagens.base || corDoFundo(imagens.fundo, cor)
  const interno = L - MARGEM * 2
  ctx.textBaseline = 'alphabetic'
  ctx.textAlign = 'left'
  fundoComCena(ctx, imagens.fundo, L, A, ALTURA_CENA + folga, base)

  // por cima do fim da cena: de quem é, o nome (até 2 linhas) e quantos títulos
  ctx.font = `800 84px ${FONTE_TITULO}`
  const linhasNome = tituloGrande(ctx, dados.nome, MARGEM, 0, interno, { tamanho: 84, alturaLinha: 90, maxLinhas: 2, desenhar: false })
  let y = ALTURA_CENA + folga - 200 - (linhasNome.length - 1) * 90
  linhaEspacada(ctx, dados.sobre, MARGEM, y, cor, 26)
  y += 96
  tituloGrande(ctx, dados.nome, MARGEM, y, interno, { tamanho: 84, alturaLinha: 90, maxLinhas: 2 })
  y += (linhasNome.length - 1) * 90
  if (dados.linha) {
    y += 56
    textoComLimite(ctx, dados.linha, MARGEM, y, interno, { fonte: `600 34px ${FONTE_UI}`, cor: 'rgba(244, 237, 224, 0.75)', maxLinhas: 1, alturaLinha: 40 })
  }
  if (dados.progresso) {
    y += 64
    textoComLimite(ctx, dados.progresso.texto, MARGEM, y, interno - 120, { fonte: `700 32px ${FONTE_UI}`, cor: CREME, maxLinhas: 1, alturaLinha: 36 })
    ctx.font = `800 26px ${FONTE_UI}`
    ctx.fillStyle = cor
    ctx.textAlign = 'right'
    ctx.fillText(`${dados.progresso.pct}%`, MARGEM + interno, y)
    ctx.textAlign = 'left'
    barra(ctx, MARGEM, y + 24, interno, dados.progresso.pct, cor)
    y += 38
  }

  y += 56
  if (dados.posteres?.length) y += fileiraDePosteres(ctx, dados.posteres, imagens.posteres, MARGEM, y, interno, cor) + 56

  y += rodapeDaMarca(ctx, { L, margem: MARGEM, y, pessoa: dados.pessoa, logo: imagens.logo, cor })
  return y + MARGEM - 16
}

/* { cenaUrl, posterUrls, aoAndar } → { blob, url } (as etapas são as do modal de compartilhar) */
export async function gerarCartaoLista(dados, { cenaUrl = null, posterUrls = [], aoAndar = null } = {}) {
  const andar = (etapa) => { try { aoAndar?.(etapa) } catch { /* só um aviso */ } }
  andar('imagens')
  const [cena, logo, ...posteres] = await Promise.all([carregarImagem(cenaUrl), carregarImagem(LOGO_APP.url), ...posterUrls.map(carregarImagem)])
  andar('fontes')
  await esperarFontes()
  andar('desenho')
  await proximoQuadro()
  // sem a cena (lista sem banner nem cena guardada), o mosaico dos próprios pôsteres
  const fundo = cena || mosaicoDePosteres(posteres, TAMANHOS.cartao.largura, ALTURA_CENA + 360)
  const imagens = { fundo, posteres, logo, base: corDoFundo(fundo, dados.cor || '#e9b649') }
  return desenharEmPng((ctx, t) => desenharLista(ctx, dados, imagens, t))
}
