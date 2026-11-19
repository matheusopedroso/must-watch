/*
 * Desenha o mosaico de uma voz (Admin → Divulgação → Mosaico) num canvas de tamanho fixo e
 * devolve o PNG. Onde cada peça vai e quais quadros entram: utils/mosaicoVoz.js.
 *
 * Fundo escuro com um brilho da cor no canto da foto; no canto de cima, a foto da voz como um
 * quadro grande em retrato (3 × 4), com o aro na cor e o nome por cima, embaixo, em caixa alta sobre um véu
 * escuro; os quadros com cantos arredondados; no rodapé, o
 * endereço à esquerda e o logo à direita. As imagens passam pela ponte (services/cartaoImagem.js:
 * TMDB, wiki e Storage não mandam CORS); a que falhar vira um quadro com as iniciais do personagem.
 */
import {
  CREME, FONTE_TITULO, FONTE_UI, LOGO_APP, carregarImagem, corComAlfa, desenharCobrindo, desenharEmPngNoTamanho, esperarFontes,
  retanguloArredondado,
} from '@/services/cartaoImagem'
import { quebrarEmLinhas } from '@/utils/cartaoCompartilhar'
import { DOMINIO } from '@/utils/dominio'
import { FORMATOS_MOSAICO, MARGEM_MOSAICO, gradeDoMosaico } from '@/utils/mosaicoVoz'

const FUNDO = '#14100b'
const QUADRO = '#241e16'
const RAIO = 16

const iniciais = (t) => String(t || '').split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase()

// o nome no maior tamanho (de 40 até 24) em que cabe em até 2 linhas na largura dada
function nomeQueCabe(ctx, nome, largura) {
  for (let tamanho = 40; tamanho >= 24; tamanho -= 2) {
    ctx.font = `900 ${tamanho}px ${FONTE_TITULO}`
    const linhas = quebrarEmLinhas(nome, largura, (t) => ctx.measureText(t).width, 2)
    const cabe = linhas.every((l) => ctx.measureText(l).width <= largura)
    if (cabe) return { tamanho, linhas }
  }
  ctx.font = `900 24px ${FONTE_TITULO}`
  return { tamanho: 24, linhas: quebrarEmLinhas(nome, largura, (t) => ctx.measureText(t).width, 2) }
}

// o rótulo de um quadro: até 2 linhas, no pé, em creme sobre um véu escuro
function desenharRotulo(ctx, texto, x, y, lado) {
  const tamanho = Math.max(14, Math.round(lado * 0.105))
  const recuo = Math.round(lado * 0.07)
  ctx.font = `700 ${tamanho}px ${FONTE_UI}`
  const linhas = quebrarEmLinhas(texto, lado - recuo * 2, (t) => ctx.measureText(t).width, 2)
  const alturaLinha = Math.round(tamanho * 1.15)
  const alturaVeu = linhas.length * alturaLinha + recuo * 2.4
  const veu = ctx.createLinearGradient(0, y + lado - alturaVeu, 0, y + lado)
  veu.addColorStop(0, 'rgba(10, 8, 6, 0)')
  veu.addColorStop(0.45, 'rgba(10, 8, 6, 0.72)')
  veu.addColorStop(1, 'rgba(10, 8, 6, 0.92)')
  ctx.fillStyle = veu
  ctx.fillRect(x, y + lado - alturaVeu, lado, alturaVeu)
  ctx.fillStyle = CREME
  linhas.forEach((l, i) => ctx.fillText(l, x + recuo, y + lado - recuo - (linhas.length - 1 - i) * alturaLinha))
}

export function desenharMosaico(ctx, { formato, nome, cor, pecas, marca = true }, im) {
  const f = FORMATOS_MOSAICO[formato] || FORMATOS_MOSAICO.quadrado
  const { largura: L, altura: A } = f
  const g = gradeDoMosaico(formato, pecas.length)

  // fundo: escuro, com o brilho da cor atrás da foto
  ctx.fillStyle = FUNDO
  ctx.fillRect(0, 0, L, A)
  const [bx, by] = [g.foto.x + g.foto.largura / 2, g.foto.y + g.foto.altura / 2]
  const brilho = ctx.createRadialGradient(bx, by, 0, bx, by, L * 0.75)
  brilho.addColorStop(0, corComAlfa(cor, 0.22))
  brilho.addColorStop(1, corComAlfa(cor, 0))
  ctx.fillStyle = brilho
  ctx.fillRect(0, 0, L, A)

  // os quadros
  g.quadros.forEach((q, i) => {
    const p = pecas[i]
    const img = im.quadros[i]
    ctx.save()
    retanguloArredondado(ctx, q.x, q.y, g.celula, g.celula, RAIO)
    ctx.clip()
    ctx.fillStyle = QUADRO
    ctx.fillRect(q.x, q.y, g.celula, g.celula)
    if (img) desenharCobrindo(ctx, img, q.x, q.y, g.celula, g.celula)
    else {
      ctx.fillStyle = corComAlfa(cor, 0.85)
      ctx.font = `900 ${Math.round(g.celula * 0.32)}px ${FONTE_TITULO}`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(iniciais(p?.personagem), q.x + g.celula / 2, q.y + g.celula / 2)
      ctx.textAlign = 'left'
      ctx.textBaseline = 'alphabetic'
    }
    // o nome pequeno dentro do quadro (o mosaico do personagem: as vozes), sobre um véu embaixo
    if (p?.rotulo) desenharRotulo(ctx, p.rotulo, q.x, q.y, g.celula)
    ctx.restore()
    ctx.strokeStyle = 'rgba(244, 237, 224, 0.08)'
    ctx.lineWidth = 2
    retanguloArredondado(ctx, q.x + 1, q.y + 1, g.celula - 2, g.celula - 2, RAIO)
    ctx.stroke()
  })

  // a foto da voz: um quadro grande (o bloco em retrato, 3 × 4), com o nome por cima, embaixo
  const { x, y, largura: lw, altura: lh } = g.foto
  const raio = RAIO * 1.5
  ctx.save()
  retanguloArredondado(ctx, x, y, lw, lh, raio)
  ctx.clip()
  ctx.fillStyle = QUADRO
  ctx.fillRect(x, y, lw, lh)
  if (im.foto) desenharCobrindo(ctx, im.foto, x, y, lw, lh)
  // o véu de baixo, para o nome ler bem em qualquer foto
  const veu = ctx.createLinearGradient(0, y + lh * 0.45, 0, y + lh)
  veu.addColorStop(0, 'rgba(10, 8, 6, 0)')
  veu.addColorStop(1, 'rgba(10, 8, 6, 0.9)')
  ctx.fillStyle = veu
  ctx.fillRect(x, y, lw, lh)
  const recuo = 24
  const { tamanho, linhas } = nomeQueCabe(ctx, String(nome || '').toLocaleUpperCase('pt-BR'), lw - recuo * 2)
  const alturaLinha = Math.round(tamanho * 1.08)
  ctx.font = `900 ${tamanho}px ${FONTE_TITULO}`
  ctx.fillStyle = cor
  linhas.forEach((l, i) => ctx.fillText(l, x + recuo, y + lh - recuo - (linhas.length - 1 - i) * alturaLinha))
  ctx.restore()
  ctx.strokeStyle = cor
  ctx.lineWidth = 4
  retanguloArredondado(ctx, x + 2, y + 2, lw - 4, lh - 4, raio)
  ctx.stroke()

  // rodapé: o endereço e o logo. Sem marca (o post do TikTok pela API, que não aceita marca nem texto
  // promocional na imagem: utils/agendaPosts.js): o espaço fica livre, embaixo da interface do TikTok
  if (!marca) return
  const alturaLogo = 56
  const yRodape = A - MARGEM_MOSAICO - alturaLogo
  ctx.font = `700 30px ${FONTE_UI}`
  ctx.fillStyle = 'rgba(244, 237, 224, 0.75)'
  ctx.fillText(DOMINIO, MARGEM_MOSAICO, yRodape + alturaLogo * 0.7)
  if (im.logo) {
    const l = Math.round((alturaLogo * LOGO_APP.largura) / LOGO_APP.altura)
    ctx.drawImage(im.logo, L - MARGEM_MOSAICO - l, yRodape, l, alturaLogo)
  } else {
    ctx.font = `900 40px ${FONTE_TITULO}`
    ctx.fillStyle = CREME
    ctx.textAlign = 'right'
    ctx.fillText('Must Watch', L - MARGEM_MOSAICO, yRodape + alturaLogo * 0.75)
    ctx.textAlign = 'left'
  }
}

/*
 * { formato, nome, foto, cor, pecas, reserva, marca } → { blob, url }. marca: false tira o rodapé (endereço e logo). As imagens carregam em paralelo;
 * a que falhar cede o lugar ao próximo da reserva (os personagens não marcados, na ordem), para
 * não sair quadro vazio; sem reserva, fica o quadro com as iniciais. aoAndar(feitas, total).
 */
export async function gerarMosaico({ formato = 'quadrado', nome = '', foto = null, cor = '#e9b649', pecas = [], reserva = [], marca = true }, { aoAndar = null } = {}) {
  const f = FORMATOS_MOSAICO[formato] || FORMATOS_MOSAICO.quadrado
  const usadas = pecas.slice(0, gradeDoMosaico(formato).capacidade)
  let feitas = 0
  const total = usadas.length + 2
  const andou = (img) => { feitas++; aoAndar?.(feitas, total); return img }
  const [, logo, fotoImg, ...imagens] = await Promise.all([
    esperarFontes(),
    (marca ? carregarImagem(LOGO_APP.url) : Promise.resolve(null)).then(andou),
    carregarImagem(foto).then(andou),
    ...usadas.map((p) => carregarImagem(p.imagem).then(andou)),
  ])
  // as que falharam: o próximo da reserva no lugar (um de cada vez, só quantos faltarem)
  const finais = usadas.map((p, i) => ({ peca: p, img: imagens[i] }))
  const fila = reserva.filter((r) => !usadas.some((u) => u.id === r.id))
  for (const item of finais) {
    while (!item.img && fila.length) {
      const outra = fila.shift()
      const img = await carregarImagem(outra.imagem)
      if (img) Object.assign(item, { peca: outra, img })
    }
  }
  return desenharEmPngNoTamanho(
    (ctx) => desenharMosaico(ctx, { formato, nome, cor, marca, pecas: finais.map((x) => x.peca) }, { logo, foto: fotoImg, quadros: finais.map((x) => x.img) }),
    f,
  )
}
