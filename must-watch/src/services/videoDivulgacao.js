/*
 * Desenha e grava os vídeos de divulgação (Admin → Divulgação → Vídeos). O que entra e o tempo de
 * cada cena vêm de utils/videoDivulgacao.js; aqui, cada quadro (desenhar(ctx, t): o mesmo t dá
 * sempre o mesmo quadro, então a prévia e a gravação são iguais) e a gravação do canvas.
 *
 * Baixado só nessa aba. Peças e fontes dos cartões (services/cartaoImagem.js); as imagens do TMDB
 * passam pela ponte (/img/…), senão o canvas fica "sujo" e não grava.
 *
 * Área segura do TikTok: em cima ficam as abas (≈150 px), à direita os botões (≈150 px) e embaixo
 * a legenda (≈400 px). O conteúdo fica entre ESQ e L − DIR, de ≈200 a ≈1560 px de altura.
 * Fundo: um mosaico dos pôsteres, desenhado uma vez numa tela fora da página, que sobe devagar.
 */
import { imagem } from '@/services/tmdb/imagens'
import {
  FONTE_TITULO, FONTE_UI, carregarImagem, desenharCobrindo, esperarFontes, misturar, retanguloArredondado,
} from '@/services/cartaoImagem'
import { quebrarEmLinhas } from '@/utils/cartaoCompartilhar'
import {
  CODECS_QUADRO_A_QUADRO, QUADROS_POR_SEGUNDO, fotosDoVideo, SEGURAR_NO_FIM, TRANSICAO, cenasNoInstante, duracaoGravada, faixa, formatoDeGravacao,
  letrasVisiveis, presenca, suave, totalDeQuadros,
} from '@/utils/videoDivulgacao'

const L = 1080
const A = 1920
const ESQ = 88
const DIR = 160
const UTIL = L - ESQ - DIR
const CX = ESQ + UTIL / 2
const CREME = '#f4ede0'
const TINTA = '#14100b'
const APAGADO = 'rgba(244, 237, 224, 0.62)'
const LOGO = '/must-watch-logo-600.png' // 600×261
const SUBIDA = 22 // px por segundo que o mosaico sobe

/* ─── texto ─── */
const linhasDe = (ctx, texto, fonte, largura, max) => {
  ctx.font = fonte
  return quebrarEmLinhas(texto, largura, (t) => ctx.measureText(t).width, max)
}
/* o maior tamanho (de base até 65%) em que o texto cabe em maxLinhas → { tamanho, linhas, fonte } */
function ajustar(ctx, texto, largura, base, maxLinhas, peso = 800, familia = FONTE_TITULO) {
  const minimo = Math.round(base * 0.65)
  for (let tamanho = base; tamanho >= minimo; tamanho -= 4) {
    const fonte = `${peso} ${tamanho}px ${familia}`
    const linhas = linhasDe(ctx, texto, fonte, largura, 99)
    if (linhas.length <= maxLinhas) return { tamanho, linhas, fonte, cabe: true }
  }
  const fonte = `${peso} ${minimo}px ${familia}`
  return { tamanho: minimo, linhas: linhasDe(ctx, texto, fonte, largura, maxLinhas), fonte, cabe: false }
}
/* quanto descer um bloco (de topo a fundo) para o meio dele ficar no meio da área segura */
const MEIO = 880
const centrar = (topo, fundo) => Math.max(0, Math.round(MEIO - (topo + fundo) / 2))
function espacado(ctx, px) { if ('letterSpacing' in ctx) ctx.letterSpacing = `${px}px` }

/* uma linha que sobe e aparece (p de 0 a 1) */
function linhaQueEntra(ctx, texto, x, y, p, alfa) {
  if (p <= 0) return
  ctx.globalAlpha = alfa * p
  ctx.fillText(texto, x, y + (1 - p) * 48)
  ctx.globalAlpha = alfa
}

/* ─── peças ─── */
function capa(ctx, img, x, y, l, a, { raio = 28, zoom = 1, sombra = true } = {}) {
  if (sombra) {
    ctx.save()
    ctx.shadowColor = 'rgba(0, 0, 0, 0.55)'
    ctx.shadowBlur = 48
    ctx.shadowOffsetY = 18
    retanguloArredondado(ctx, x, y, l, a, raio)
    ctx.fillStyle = TINTA
    ctx.fill()
    ctx.restore()
  }
  ctx.save()
  retanguloArredondado(ctx, x, y, l, a, raio)
  ctx.clip()
  if (img) {
    const zl = l * zoom
    const za = a * zoom
    desenharCobrindo(ctx, img, x - (zl - l) / 2, y - (za - a) / 2, zl, za)
  } else {
    ctx.fillStyle = 'rgba(244, 237, 224, 0.08)'
    ctx.fillRect(x, y, l, a)
  }
  ctx.restore()
}

function pilula(ctx, texto, cx, y, { fundo, cor, fonte, altura, respiro }) {
  ctx.font = fonte
  const largura = ctx.measureText(texto).width + respiro * 2
  ctx.fillStyle = fundo
  retanguloArredondado(ctx, cx - largura / 2, y, largura, altura, altura / 2)
  ctx.fill()
  ctx.fillStyle = cor
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(texto, cx, y + altura / 2 + 2)
  ctx.textBaseline = 'alphabetic'
}

function kicker(ctx, texto, x, y, cor, alinhar = 'left') {
  ctx.font = `800 32px ${FONTE_UI}`
  ctx.fillStyle = cor
  ctx.textAlign = alinhar
  espacado(ctx, 6)
  ctx.fillText(texto.toLocaleUpperCase('pt-BR'), x, y)
  espacado(ctx, 0)
}

/* uma foto redonda com aro; sem imagem, a inicial na cor */
function fotoRedonda(ctx, img, cx, cy, r, { aro, largura = 6, inicial = '', cor }) {
  ctx.save()
  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, Math.PI * 2)
  ctx.clip()
  if (img) desenharCobrindo(ctx, img, cx - r, cy - r, r * 2, r * 2)
  else {
    ctx.fillStyle = misturar(cor, TINTA, 0.7)
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2)
    if (inicial) {
      ctx.fillStyle = cor
      ctx.font = `800 ${Math.round(r)}px ${FONTE_TITULO}`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(inicial, cx, cy + r * 0.06)
      ctx.textBaseline = 'alphabetic'
    }
  }
  ctx.restore()
  ctx.strokeStyle = aro
  ctx.lineWidth = largura
  ctx.beginPath()
  ctx.arc(cx, cy, r + largura / 2 - 1, 0, Math.PI * 2)
  ctx.stroke()
}

/*
 * A voz e quem ela dubla: a foto do dublador grande e, em cima (canto de cima, à esquerda), a do
 * personagem pequena, com aro escuro para descolar uma da outra.
 */
function vozComPersonagem(ctx, imgVoz, imgPersonagem, cx, cy, r, { cor, nome }) {
  fotoRedonda(ctx, imgVoz, cx, cy, r, { aro: cor, largura: Math.max(4, Math.round(r / 14)), inicial: nome.charAt(0).toLocaleUpperCase('pt-BR'), cor })
  const rp = Math.round(r * 0.5)
  const d = r * 0.74
  fotoRedonda(ctx, imgPersonagem, cx - d, cy - d, rp, { aro: TINTA, largura: Math.max(4, Math.round(rp / 6)), cor })
}

/* ─── o fundo: mosaico (uma vez) + véu (uma vez) ─── */
function montarMosaico(imagens, cor, altura) {
  const tela = document.createElement('canvas')
  tela.width = L + 480
  tela.height = altura
  const c = tela.getContext('2d')
  c.fillStyle = TINTA
  c.fillRect(0, 0, tela.width, tela.height)
  const posteres = imagens.filter(Boolean)
  if (posteres.length) {
    const l = 230
    const a = 345
    const espaco = 22
    c.save()
    c.translate(tela.width / 2, tela.height / 2)
    c.rotate((-8 * Math.PI) / 180)
    const colunas = Math.ceil((tela.width * 1.4) / (l + espaco)) + 1
    const linhas = Math.ceil((tela.height * 1.15) / (a + espaco)) + 1
    let i = 0
    for (let lin = 0; lin < linhas; lin++) {
      for (let col = 0; col < colunas; col++) {
        const x = -((colunas * (l + espaco)) / 2) + col * (l + espaco) + (lin % 2 ? (l + espaco) / 2 : 0)
        const y = -((linhas * (a + espaco)) / 2) + lin * (a + espaco)
        // pula de 7 em 7: o mesmo pôster não fica lado a lado
        const img = posteres[(i++ * 7) % posteres.length]
        c.save()
        retanguloArredondado(c, x, y, l, a, 18)
        c.clip()
        desenharCobrindo(c, img, x, y, l, a)
        c.restore()
      }
    }
    c.restore()
    c.fillStyle = misturar(cor, TINTA, 0.55)
    c.globalAlpha = 0.3
    c.fillRect(0, 0, tela.width, tela.height)
    c.globalAlpha = 1
  }
  return tela
}

function montarVeu(cor) {
  const tela = document.createElement('canvas')
  tela.width = L
  tela.height = A
  const c = tela.getContext('2d')
  const g = c.createLinearGradient(0, 0, 0, A)
  g.addColorStop(0, 'rgba(20, 16, 11, 0.62)')
  g.addColorStop(0.3, 'rgba(20, 16, 11, 0.86)')
  g.addColorStop(1, 'rgba(20, 16, 11, 0.96)')
  c.fillStyle = g
  c.fillRect(0, 0, L, A)
  // um brilho na cor, no alto
  const brilho = c.createRadialGradient(L / 2, 0, 0, L / 2, 0, A * 0.55)
  brilho.addColorStop(0, `${cor}38`)
  brilho.addColorStop(1, `${cor}00`)
  c.fillStyle = brilho
  c.fillRect(0, 0, L, A)
  return tela
}

/* ─── as cenas: (ctx, cena, t local, alfa da cena, video, im) ─── */

function cenaGancho(ctx, cena, lt, alfa, v, im) {
  let topo = 0
  if (v.obra) {
    // o pôster do título em cima
    const p = suave(faixa(lt, 0, 0.6))
    const l = 320
    const a = 480
    ctx.globalAlpha = alfa * p
    capa(ctx, im.capa, ESQ, 300 + (1 - p) * 40, l, a, { zoom: 1 + 0.03 * lt })
    ctx.globalAlpha = alfa
    topo = 300 + a + 40
  }
  const g = ajustar(ctx, v.textos.gancho, UTIL, 116, v.obra ? 4 : 5)
  const lh = Math.round(g.tamanho * 1.06)
  const altura = g.linhas.length * lh
  const y0 = v.obra ? topo + g.tamanho : Math.round(880 - altura / 2 + g.tamanho)
  ctx.font = g.fonte
  ctx.textAlign = 'left'
  g.linhas.forEach((linha, i) => {
    ctx.fillStyle = i === g.linhas.length - 1 ? v.cor : CREME
    linhaQueEntra(ctx, linha, ESQ, y0 + i * lh, suave(faixa(lt, 0.2 + i * 0.28, 0.65 + i * 0.28)), alfa)
  })
}

function cenaPersonagem(ctx, cena, lt, alfa, v, im) {
  const dur = cena.fim - cena.inicio
  // entra da direita, sai pela esquerda
  const dx = (1 - suave(faixa(lt, 0, 0.45))) * 260 - suave(faixa(lt, dur - 0.4, dur)) * 260
  ctx.save()
  ctx.translate(dx, 0)
  kicker(ctx, `${cena.indice + 1} de ${cena.total}`, CX, 330, v.cor, 'center')
  const l = 560
  const a = 840
  capa(ctx, im.personagens[cena.indice], CX - l / 2, 380, l, a, { zoom: 1 + 0.05 * (lt / dur) })
  const nome = ajustar(ctx, cena.personagem, UTIL, 80, 2)
  const lh = Math.round(nome.tamanho * 1.08)
  ctx.font = nome.fonte
  ctx.fillStyle = CREME
  ctx.textAlign = 'center'
  nome.linhas.forEach((linha, i) => ctx.fillText(linha, CX, 380 + a + 96 + i * lh))
  if (cena.titulo) {
    // título comprido ("Harry Potter e as Relíquias da Morte - Parte 2") vai em até 2 linhas antes de cortar
    const obra = linhasDe(ctx, `em ${cena.titulo}`, `600 40px ${FONTE_UI}`, UTIL, 2)
    ctx.fillStyle = APAGADO
    obra.forEach((linha, i) => ctx.fillText(linha, CX, 380 + a + 96 + (nome.linhas.length - 1) * lh + 64 + i * 52))
  }
  ctx.restore()
}

function cenaRevelacao(ctx, cena, lt, alfa, v, im) {
  ctx.textAlign = 'center'
  ctx.font = `700 46px ${FONTE_UI}`
  ctx.fillStyle = APAGADO
  linhaQueEntra(ctx, v.textos.revelacao, CX, 440, suave(faixa(lt, 0, 0.45)), alfa)
  // a foto do dublador cresce…
  const p = suave(faixa(lt, 0.2, 0.8))
  const raio = 200 * (0.6 + 0.4 * p)
  const cy = 860
  ctx.globalAlpha = alfa * p
  fotoRedonda(ctx, im.foto, CX, cy, raio, { aro: v.cor, largura: 10, inicial: v.voz.nome.charAt(0).toLocaleUpperCase('pt-BR'), cor: v.cor })
  ctx.globalAlpha = alfa
  // …e os personagens dele aparecem por cima, num arco, um depois do outro
  const ps = v.voz.personagens.slice(0, 6)
  const passo = ps.length > 1 ? Math.min(32, 150 / (ps.length - 1)) : 0
  const r = 70
  const distancia = 200 + 22
  ps.forEach((_, i) => {
    const q = suave(faixa(lt, 0.9 + i * 0.14, 1.25 + i * 0.14))
    if (q <= 0) return
    const angulo = ((-90 + (i - (ps.length - 1) / 2) * passo) * Math.PI) / 180
    const x = CX + Math.cos(angulo) * distancia
    const y = cy + Math.sin(angulo) * distancia
    ctx.globalAlpha = alfa * q
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(0.6 + 0.4 * q, 0.6 + 0.4 * q)
    fotoRedonda(ctx, im.personagens[i], 0, 0, r, { aro: TINTA, largura: 8, cor: v.cor })
    ctx.restore()
  })
  ctx.globalAlpha = alfa
  // o nome, "digitado" (numa linha só quando cabe, até 65% do tamanho; senão, duas)
  const umaLinha = ajustar(ctx, v.voz.nome, UTIL, 104, 1)
  const nome = umaLinha.cabe ? umaLinha : ajustar(ctx, v.voz.nome, UTIL, 104, 2)
  const lh = Math.round(nome.tamanho * 1.05)
  const visivel = letrasVisiveis(v.voz.nome, faixa(lt, 0.6, 1.5))
  ctx.font = nome.fonte
  ctx.fillStyle = CREME
  ctx.textAlign = 'center'
  // quebra igual ao nome inteiro (as linhas não pulam enquanto as letras aparecem)
  let resto = visivel
  const yNome = cy + 200 + 150
  nome.linhas.forEach((linha, i) => {
    const parte = resto.slice(0, linha.length)
    resto = resto.slice(linha.length).trimStart()
    if (parte) ctx.fillText(parte, CX, yNome + i * lh)
  })
  // embaixo, quantos personagens no vídeo
  ctx.font = `600 38px ${FONTE_UI}`
  ctx.fillStyle = APAGADO
  const quantos = ps.length > 1 ? `${ps.length} personagens, uma voz` : 'a voz brasileira'
  linhaQueEntra(ctx, quantos, CX, yNome + (nome.linhas.length - 1) * lh + 76, suave(faixa(lt, 1.6, 2)), alfa)
}

// a linha de cada voz: maior com até 3 (a foto do dublador é o destaque), um pouco menor com 4
const alturaDaLinhaVoz = (n) => (n >= 4 ? 196 : 228)
function cenaVersao(ctx, cena, lt, alfa, v, im) {
  const dur = cena.fim - cena.inicio
  const dx = (1 - suave(faixa(lt, 0, 0.45))) * 260 - suave(faixa(lt, dur - 0.4, dur)) * 260
  // o bloco todo fica centrado na área segura (alturas medidas antes de desenhar)
  const estudioMedido = ajustar(ctx, cena.estudio, UTIL, 96, 2)
  const fundo = 470 + 24 + estudioMedido.linhas.length * Math.round(estudioMedido.tamanho * 1.05) + 64 + Math.min(cena.linhas.length, 4) * alturaDaLinhaVoz(cena.linhas.length) + 48
  ctx.save()
  ctx.translate(dx, centrar(360, fundo))
  ctx.textAlign = 'left'
  ctx.font = `600 38px ${FONTE_UI}`
  ctx.fillStyle = APAGADO
  ctx.fillText(linhasDe(ctx, v.obra.titulo, `600 38px ${FONTE_UI}`, UTIL, 1)[0] || '', ESQ, 400)
  kicker(ctx, `${cena.indice + 1}ª dublagem${cena.ano ? ` · ${cena.ano}` : ''}`, ESQ, 470, v.cor)
  const estudio = estudioMedido
  const lhE = Math.round(estudio.tamanho * 1.05)
  ctx.font = estudio.fonte
  ctx.fillStyle = CREME
  ctx.textAlign = 'left'
  estudio.linhas.forEach((linha, i) => ctx.fillText(linha, ESQ, 470 + 24 + estudio.tamanho + i * lhE))
  // o cartão com personagem → voz
  const linhas = cena.linhas.slice(0, 4)
  const topo = 470 + 24 + estudio.linhas.length * lhE + 64
  const alturaLinha = alturaDaLinhaVoz(linhas.length)
  const alturaCartao = linhas.length * alturaLinha + 48
  ctx.fillStyle = 'rgba(31, 24, 16, 0.92)'
  retanguloArredondado(ctx, ESQ, topo, UTIL, alturaCartao, 40)
  ctx.fill()
  ctx.strokeStyle = 'rgba(244, 237, 224, 0.1)'
  ctx.lineWidth = 2
  ctx.stroke()
  const raio = linhas.length >= 4 ? 72 : 86
  const xTexto = ESQ + 48 + raio * 2 + 40
  const larguraTexto = ESQ + UTIL - 40 - xTexto
  linhas.forEach((li, i) => {
    const q = suave(faixa(lt, 0.45 + i * 0.3, 0.9 + i * 0.3))
    if (q <= 0) return
    ctx.globalAlpha = alfa * q
    const y = topo + 24 + i * alturaLinha
    const cy = y + alturaLinha / 2
    // a foto do dublador e, em cima, a do personagem (em animação, o pôster do título)
    vozComPersonagem(ctx, im.fotos.get(li.foto), im.fotos.get(li.fotoPersonagem) || im.capa, ESQ + 48 + raio + 8, cy + 6, raio, { cor: li.mudou ? v.cor : 'rgba(244, 237, 224, 0.5)', nome: li.dublador })
    ctx.textAlign = 'left'
    ctx.font = `600 34px ${FONTE_UI}`
    ctx.fillStyle = APAGADO
    // o "nova voz" fica à direita, na altura do personagem: o nome dele encurta para caber
    ctx.fillText(linhasDe(ctx, li.personagem, `600 34px ${FONTE_UI}`, larguraTexto - (li.mudou ? 190 : 0), 1)[0] || '', xTexto, cy - 16)
    const voz = ajustar(ctx, li.dublador, larguraTexto, 60, 1, 800, FONTE_TITULO)
    ctx.font = voz.fonte
    ctx.fillStyle = li.mudou ? v.cor : CREME
    ctx.fillText(voz.linhas[0] || '', xTexto, cy + 54)
    if (li.mudou) {
      // "nova voz" em cima do nome do personagem, à direita, pulsando de leve
      const pulso = 1 + 0.06 * Math.sin(lt * 8) * Number(lt > 1 && lt < dur - 0.6)
      ctx.save()
      ctx.translate(ESQ + UTIL - 40 - 84, cy - 26)
      ctx.scale(pulso, pulso)
      pilula(ctx, 'nova voz', 0, -24, { fundo: v.cor, cor: TINTA, fonte: `800 26px ${FONTE_UI}`, altura: 48, respiro: 20 })
      ctx.restore()
      ctx.textAlign = 'left'
    }
    if (i < linhas.length - 1) {
      ctx.fillStyle = 'rgba(244, 237, 224, 0.07)'
      ctx.fillRect(xTexto, y + alturaLinha, ESQ + UTIL - 40 - xTexto, 2)
    }
  })
  ctx.globalAlpha = alfa
  ctx.restore()
}

function cenaPergunta(ctx, cena, lt, alfa, v) {
  const g = ajustar(ctx, v.textos.pergunta || 'Com qual você cresceu?', UTIL, 112, 4)
  const lh = Math.round(g.tamanho * 1.06)
  ctx.save()
  ctx.translate(0, centrar(560, 560 + g.linhas.length * lh + 96 + v.obra.versoes.length * 124 + 64))
  ctx.font = g.fonte
  ctx.textAlign = 'left'
  g.linhas.forEach((linha, i) => {
    ctx.fillStyle = i === g.linhas.length - 1 ? v.cor : CREME
    linhaQueEntra(ctx, linha, ESQ, 560 + g.tamanho + i * lh, suave(faixa(lt, 0.1 + i * 0.25, 0.55 + i * 0.25)), alfa)
  })
  let y = 560 + g.linhas.length * lh + 96
  v.obra.versoes.forEach((ver, i) => {
    const q = suave(faixa(lt, 0.6 + i * 0.2, 1 + i * 0.2))
    if (q <= 0) return
    ctx.globalAlpha = alfa * q
    ctx.fillStyle = 'rgba(244, 237, 224, 0.07)'
    retanguloArredondado(ctx, ESQ, y + (1 - q) * 30, UTIL, 104, 28)
    ctx.fill()
    ctx.font = `800 40px ${FONTE_UI}`
    ctx.fillStyle = v.cor
    ctx.fillText(`${i + 1}ª`, ESQ + 36, y + 66 + (1 - q) * 30)
    ctx.fillStyle = CREME
    const texto = `${ver.estudio}${ver.ano ? ` · ${ver.ano}` : ''}`
    ctx.fillText(linhasDe(ctx, texto, `800 40px ${FONTE_UI}`, UTIL - 160, 1)[0] || '', ESQ + 120, y + 66 + (1 - q) * 30)
    y += 124
  })
  ctx.globalAlpha = alfa
  ctx.font = `600 40px ${FONTE_UI}`
  ctx.fillStyle = APAGADO
  linhaQueEntra(ctx, 'Conta aqui nos comentários ↓', ESQ, y + 64, suave(faixa(lt, 1.2, 1.6)), alfa)
  ctx.restore()
}

function cenaFinal(ctx, cena, lt, alfa, v, im) {
  ctx.textAlign = 'center'
  const p = (i) => suave(faixa(lt, 0.1 + i * 0.22, 0.55 + i * 0.22))
  // a marca
  const lLogo = 640
  const aLogo = Math.round((lLogo * 261) / 600)
  ctx.globalAlpha = alfa * p(0)
  if (im.logo) ctx.drawImage(im.logo, CX - lLogo / 2, 470 + (1 - p(0)) * 40, lLogo, aLogo)
  else { ctx.font = `800 120px ${FONTE_TITULO}`; ctx.fillStyle = v.cor; ctx.fillText('Must Watch', CX, 640) }
  ctx.globalAlpha = alfa
  // a chamada
  const c = ajustar(ctx, v.textos.chamada, UTIL, 76, 3)
  const lh = Math.round(c.tamanho * 1.1)
  ctx.font = c.fonte
  ctx.fillStyle = CREME
  const y0 = 470 + aLogo + 120 + c.tamanho
  c.linhas.forEach((linha, i) => linhaQueEntra(ctx, linha, CX, y0 + i * lh, p(1 + i * 0.5), alfa))
  const yPilula = y0 + (c.linhas.length - 1) * lh + 88
  ctx.globalAlpha = alfa * p(3)
  pilula(ctx, v.dominio, CX, yPilula + (1 - p(3)) * 40, { fundo: v.cor, cor: TINTA, fonte: `800 48px ${FONTE_UI}`, altura: 112, respiro: 56 })
  ctx.globalAlpha = alfa
  ctx.font = `600 38px ${FONTE_UI}`
  ctx.fillStyle = APAGADO
  ctx.textAlign = 'center'
  linhaQueEntra(ctx, 'Beta fechado · peça seu convite no link da bio', CX, yPilula + 112 + 80, p(4), alfa)
  ctx.font = `500 24px ${FONTE_UI}`
  ctx.fillStyle = 'rgba(244, 237, 224, 0.4)'
  linhaQueEntra(ctx, 'Imagens: TMDB · dublagem: créditos públicos', CX, 1560, p(5), alfa)
}

const CENAS = {
  gancho: cenaGancho,
  personagem: cenaPersonagem,
  revelacao: cenaRevelacao,
  versao: cenaVersao,
  pergunta: cenaPergunta,
  final: cenaFinal,
}

/*
 * Carrega as imagens e as fontes e devolve o desenhista do vídeo:
 *   { desenhar(ctx, t), duracao }
 * Pôsteres no tamanho 'c' (o mesmo dos cartões); a foto da voz em 'm'.
 */
export async function prepararVideo(video) {
  const urls = [
    LOGO,
    // a foto da voz aparece grande na revelação: tamanho maior
    video.voz?.foto ? imagem(video.voz.foto, 'g') : null,
    video.obra?.poster ? imagem(video.obra.poster, 'c') : null,
    ...(video.voz?.personagens || []).map((p) => imagem(p.poster, 'c')),
    ...video.posteres.map((p) => imagem(p, 'c')),
  ]
  // dubladores e personagens das dublagens (cada foto uma vez): caminho → imagem
  const caminhos = fotosDoVideo(video)
  const [logo, foto, capaImg, ...resto] = await Promise.all([...[...urls, ...caminhos.map((c) => imagem(c, 'm'))].map(carregarImagem), esperarFontes()])
  const n = video.voz?.personagens.length || 0
  const im = {
    logo, foto, capa: capaImg,
    personagens: resto.slice(0, n),
    posteres: resto.slice(n, n + video.posteres.length),
    fotos: new Map(caminhos.map((c, i) => [c, resto[n + video.posteres.length + i]])),
  }

  const alturaMosaico = A + Math.ceil(video.duracao * SUBIDA) + 400
  const mosaico = montarMosaico(im.posteres.length ? im.posteres : im.personagens, video.cor, alturaMosaico)
  const veu = montarVeu(video.cor)

  function desenhar(ctx, t) {
    ctx.textBaseline = 'alphabetic'
    ctx.globalAlpha = 1
    ctx.drawImage(mosaico, -240, -200 - t * SUBIDA)
    ctx.drawImage(veu, 0, 0)
    const cenas = cenasNoInstante(video, t)
    // a marca pequena no alto, menos na tela final (lá ela aparece grande)
    const final = video.cenas.at(-1)
    const marca = 1 - presenca(t, final.inicio, final.fim + 10)
    if (im.logo && marca > 0) {
      ctx.globalAlpha = 0.9 * marca
      ctx.drawImage(im.logo, ESQ, 190, 140, Math.round((140 * 261) / 600))
      ctx.globalAlpha = 1
    }
    for (const cena of cenas) {
      // a cena final fica até o fim (não some no último quadro)
      const fim = cena === final ? cena.fim + 10 : cena.fim
      // a primeira já começa à vista (o 1º quadro vira a capa do vídeo); as outras entram
      const alfa = cena.inicio === 0 ? 1 - suave(faixa(t, fim - TRANSICAO, fim)) : presenca(t, cena.inicio, fim)
      if (alfa <= 0.001) continue
      ctx.save()
      ctx.globalAlpha = alfa
      CENAS[cena.tipo]?.(ctx, cena, t - cena.inicio, alfa, video, im)
      ctx.restore()
    }
  }
  return { desenhar, duracao: video.duracao }
}

/* ─── a gravação ─── */

/*
 * Como este navegador grava: { via: 'quadros', codec, extensao, mime } (WebCodecs, o melhor),
 * { via: 'tempo-real', mime, extensao } (MediaRecorder) ou null. Ver utils/videoDivulgacao.js.
 */
export async function comoGravar() {
  try {
    const { canEncodeVideo } = await import('mediabunny')
    for (const c of CODECS_QUADRO_A_QUADRO) {
      if (await canEncodeVideo(c.codec, { width: L, height: A })) return { via: 'quadros', ...c }
    }
  } catch { /* sem WebCodecs: tenta o MediaRecorder */ }
  const f = typeof MediaRecorder !== 'undefined' ? formatoDeGravacao((m) => MediaRecorder.isTypeSupported(m)) : null
  return f ? { via: 'tempo-real', ...f } : null
}

/*
 * Grava o vídeo inteiro → Blob (ou null se cancelado pelo `sinal`).
 *   forma: o que comoGravar() devolveu; aoAndar(p): de 0 a 1
 */
export function gravarVideo(canvas, desenhar, duracao, { forma, aoAndar = null, sinal = null } = {}) {
  if (!forma) throw new Error('este navegador não grava vídeo')
  return forma.via === 'quadros'
    ? gravarQuadroAQuadro(canvas, desenhar, duracao, { forma, aoAndar, sinal })
    : gravarEmTempoReal(canvas, desenhar, duracao, { forma, aoAndar, sinal })
}

/*
 * Quadro a quadro (WebCodecs + mediabunny, baixado só aqui): desenha cada quadro no instante exato
 * e entrega ao codificador. 30 quadros por segundo sempre, mesmo em computador lento (só demora
 * mais) e com a aba em segundo plano. MP4 com o índice no começo (o TikTok processa mais rápido).
 */
async function gravarQuadroAQuadro(canvas, desenhar, duracao, { forma, aoAndar, sinal }) {
  const { BufferTarget, CanvasSource, Mp4OutputFormat, Output, QUALITY_HIGH, WebMOutputFormat } = await import('mediabunny')
  const saida = new Output({
    format: forma.extensao === 'mp4' ? new Mp4OutputFormat({ fastStart: 'in-memory' }) : new WebMOutputFormat(),
    target: new BufferTarget(),
  })
  const fonte = new CanvasSource(canvas, { codec: forma.codec, bitrate: QUALITY_HIGH, keyFrameInterval: 2 })
  saida.addVideoTrack(fonte, { frameRate: QUADROS_POR_SEGUNDO })
  await saida.start()
  const ctx = canvas.getContext('2d')
  const total = totalDeQuadros(duracao)
  const passo = 1 / QUADROS_POR_SEGUNDO
  for (let i = 0; i < total; i++) {
    if (sinal?.aborted) { await saida.cancel(); return null }
    desenhar(ctx, Math.min(i * passo, duracao + SEGURAR_NO_FIM))
    await fonte.add(i * passo, passo)
    // de tempos em tempos, deixa a tela respirar (a barra de progresso anda)
    if (i % 10 === 0) {
      aoAndar?.(i / total)
      await new Promise((ok) => setTimeout(ok, 0))
    }
  }
  await saida.finalize()
  aoAndar?.(1)
  return new Blob([saida.target.buffer], { type: forma.mime })
}

/*
 * Tempo real (MediaRecorder), para navegador sem WebCodecs: grava o que o canvas mostra enquanto
 * toca. A aba precisa ficar aberta e à vista: em segundo plano o navegador quase para de desenhar
 * e o vídeo sairia picotado (por isso a tela cancela ao esconder).
 */
async function gravarEmTempoReal(canvas, desenhar, duracao, { forma, aoAndar, sinal }) {
  if (!canvas?.captureStream || typeof MediaRecorder === 'undefined') throw new Error('este navegador não grava vídeo do canvas')
  const ctx = canvas.getContext('2d')
  const fim = duracaoGravada(duracao)
  desenhar(ctx, 0)
  const fluxo = canvas.captureStream(QUADROS_POR_SEGUNDO)
  const gravador = new MediaRecorder(fluxo, { mimeType: forma.mime, videoBitsPerSecond: 10_000_000 })
  const partes = []
  gravador.ondataavailable = (e) => { if (e.data?.size) partes.push(e.data) }
  const parou = new Promise((ok, falhou) => {
    gravador.onstop = ok
    gravador.onerror = (e) => falhou(e.error || new Error('a gravação falhou'))
  })
  gravador.start(1000)
  const inicio = performance.now()
  let cancelado = false
  await new Promise((ok) => {
    const quadro = () => {
      if (sinal?.aborted) { cancelado = true; ok(); return }
      const t = (performance.now() - inicio) / 1000
      desenhar(ctx, Math.min(t, fim))
      aoAndar?.(Math.min(1, t / fim))
      // um respiro no fim: o último quadro precisa chegar ao gravador
      if (t >= fim + 0.25) { ok(); return }
      requestAnimationFrame(quadro)
    }
    requestAnimationFrame(quadro)
  })
  gravador.stop()
  await parou
  fluxo.getTracks().forEach((f) => f.stop())
  if (cancelado) return null
  const blob = new Blob(partes, { type: forma.mime.split(';')[0] })
  if (!blob.size) throw new Error('o vídeo saiu vazio')
  return blob
}
