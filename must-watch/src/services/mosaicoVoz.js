/*
 * Desenha o mosaico de uma voz (Admin → Divulgação → Mosaico) num canvas de tamanho fixo e
 * devolve o PNG. Onde cada peça vai e quais quadros entram: utils/mosaicoVoz.js.
 *
 * Fundo escuro com um brilho da cor no canto da foto; no canto de cima, a foto redonda com o aro
 * na cor e o nome embaixo, em caixa alta; os quadros com cantos arredondados; no rodapé, o
 * endereço à esquerda e o logo à direita. As imagens passam pela ponte (services/cartaoImagem.js:
 * TMDB, wiki e Storage não mandam CORS); a que falhar vira um quadro com as iniciais do personagem.
 */
import {
  CREME, FONTE_TITULO, FONTE_UI, LOGO_APP, carregarImagem, corComAlfa, desenharCobrindo, desenharEmPngNoTamanho, esperarFontes,
  fotoRedonda, retanguloArredondado,
} from '@/services/cartaoImagem'
import { quebrarEmLinhas } from '@/utils/cartaoCompartilhar'
import { DOMINIO } from '@/utils/dominio'
import { FORMATOS_MOSAICO, MARGEM_MOSAICO, gradeDoMosaico } from '@/utils/mosaicoVoz'

const FUNDO = '#14100b'
const QUADRO = '#241e16'
const RAIO = 16

const iniciais = (t) => String(t || '').split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase()

// o nome no maior tamanho (de 52 até 30) em que cabe em até 2 linhas na largura do bloco
function nomeQueCabe(ctx, nome, largura) {
  for (let tamanho = 52; tamanho >= 30; tamanho -= 2) {
    ctx.font = `900 ${tamanho}px ${FONTE_TITULO}`
    const linhas = quebrarEmLinhas(nome, largura, (t) => ctx.measureText(t).width, 2)
    const cabe = linhas.every((l) => ctx.measureText(l).width <= largura)
    if (cabe) return { tamanho, linhas }
  }
  ctx.font = `900 30px ${FONTE_TITULO}`
  return { tamanho: 30, linhas: quebrarEmLinhas(nome, largura, (t) => ctx.measureText(t).width, 2) }
}

export function desenharMosaico(ctx, { formato, nome, cor, pecas }, im) {
  const f = FORMATOS_MOSAICO[formato] || FORMATOS_MOSAICO.quadrado
  const { largura: L, altura: A } = f
  const g = gradeDoMosaico(formato, pecas.length)

  // fundo: escuro, com o brilho da cor atrás da foto
  ctx.fillStyle = FUNDO
  ctx.fillRect(0, 0, L, A)
  const brilho = ctx.createRadialGradient(g.foto.x + g.foto.lado / 2, g.foto.y + g.foto.lado / 2, 0, g.foto.x + g.foto.lado / 2, g.foto.y + g.foto.lado / 2, L * 0.75)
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
    ctx.restore()
    ctx.strokeStyle = 'rgba(244, 237, 224, 0.08)'
    ctx.lineWidth = 2
    retanguloArredondado(ctx, q.x + 1, q.y + 1, g.celula - 2, g.celula - 2, RAIO)
    ctx.stroke()
  })

  // a foto e o nome, no bloco do canto
  const { tamanho, linhas } = nomeQueCabe(ctx, String(nome || '').toLocaleUpperCase('pt-BR'), g.foto.lado)
  const alturaLinha = Math.round(tamanho * 1.08)
  const alturaNome = linhas.length * alturaLinha
  const diametro = Math.min(Math.round(g.foto.lado * 0.82), g.foto.lado - alturaNome - 24)
  const cx = g.foto.x + g.foto.lado / 2
  const cy = g.foto.y + diametro / 2 + 4
  fotoRedonda(ctx, im.foto, cx, cy, diametro / 2, cor, 8)
  ctx.font = `900 ${tamanho}px ${FONTE_TITULO}`
  ctx.fillStyle = cor
  ctx.textAlign = 'center'
  linhas.forEach((l, i) => ctx.fillText(l, cx, cy + diametro / 2 + 24 + tamanho * 0.86 + i * alturaLinha))
  ctx.textAlign = 'left'

  // rodapé: o endereço e o logo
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
 * { formato, nome, foto, cor, pecas, reserva } → { blob, url }. As imagens carregam em paralelo;
 * a que falhar cede o lugar ao próximo da reserva (os personagens não marcados, na ordem), para
 * não sair quadro vazio; sem reserva, fica o quadro com as iniciais. aoAndar(feitas, total).
 */
export async function gerarMosaico({ formato = 'quadrado', nome = '', foto = null, cor = '#e9b649', pecas = [], reserva = [] }, { aoAndar = null } = {}) {
  const f = FORMATOS_MOSAICO[formato] || FORMATOS_MOSAICO.quadrado
  const usadas = pecas.slice(0, gradeDoMosaico(formato).capacidade)
  let feitas = 0
  const total = usadas.length + 2
  const andou = (img) => { feitas++; aoAndar?.(feitas, total); return img }
  const [, logo, fotoImg, ...imagens] = await Promise.all([
    esperarFontes(),
    carregarImagem(LOGO_APP.url).then(andou),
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
    (ctx) => desenharMosaico(ctx, { formato, nome, cor, pecas: finais.map((x) => x.peca) }, { logo, foto: fotoImg, quadros: finais.map((x) => x.img) }),
    f,
  )
}
