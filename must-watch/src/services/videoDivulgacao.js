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
  CODECS_QUADRO_A_QUADRO, ENTRADA_AUDIO, audiosDoVideo, MAX_VOZES_POR_DUBLAGEM, QUADROS_POR_SEGUNDO, fotosDoVideo, SEGURAR_NO_FIM, TRANSICAO, cenasNoInstante, duracaoGravada, faixa, formatoDeGravacao,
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
 * O card do dublador (o destaque): a foto dele grande, o nome embaixo sobre um degradê e, se for o
 * caso, uma linha menor em cima do nome (o personagem, "voz brasileira"). Sem foto, a inicial na cor.
 */
function cardDublador(ctx, img, x, y, l, a, { nome, sobreNome = '', cor, aro = null, zoom = 1, tamanhoNome = 56 }) {
  ctx.save()
  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)'
  ctx.shadowBlur = 48
  ctx.shadowOffsetY = 18
  retanguloArredondado(ctx, x, y, l, a, 32)
  ctx.fillStyle = TINTA
  ctx.fill()
  ctx.restore()
  ctx.save()
  retanguloArredondado(ctx, x, y, l, a, 32)
  ctx.clip()
  if (img) {
    const zl = l * zoom
    const za = a * zoom
    desenharCobrindo(ctx, img, x - (zl - l) / 2, y - (za - a) / 2, zl, za)
  } else {
    ctx.fillStyle = misturar(cor, TINTA, 0.72)
    ctx.fillRect(x, y, l, a)
    ctx.fillStyle = cor
    ctx.font = `800 ${Math.round(l * 0.42)}px ${FONTE_TITULO}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(nome.charAt(0).toLocaleUpperCase('pt-BR'), x + l / 2, y + a * 0.42)
    ctx.textBaseline = 'alphabetic'
  }
  // o degradê do pé, para o nome ler bem sobre qualquer foto
  const g = ctx.createLinearGradient(0, y + a * 0.5, 0, y + a)
  g.addColorStop(0, 'rgba(20, 16, 11, 0)')
  g.addColorStop(1, 'rgba(20, 16, 11, 0.94)')
  ctx.fillStyle = g
  ctx.fillRect(x, y + a * 0.5, l, a * 0.5)
  ctx.restore()
  // o nome (até 2 linhas, diminui antes de cortar) e, em cima dele, a linha menor
  const respiro = Math.round(l * 0.07)
  const n = ajustar(ctx, nome, l - respiro * 2, tamanhoNome, 2)
  const lh = Math.round(n.tamanho * 1.05)
  ctx.textAlign = 'left'
  ctx.font = n.fonte
  ctx.fillStyle = CREME
  const base = y + a - respiro - (n.linhas.length - 1) * lh
  n.linhas.forEach((linha, i) => ctx.fillText(linha, x + respiro, base + i * lh))
  if (sobreNome) {
    const tamanho = Math.round(tamanhoNome * 0.5)
    ctx.font = `700 ${tamanho}px ${FONTE_UI}`
    ctx.fillStyle = 'rgba(244, 237, 224, 0.78)'
    ctx.fillText(linhasDe(ctx, sobreNome, ctx.font, l - respiro * 2, 1)[0] || '', x + respiro, base - n.tamanho - 8)
  }
  if (aro) {
    ctx.strokeStyle = aro
    ctx.lineWidth = 6
    retanguloArredondado(ctx, x + 3, y + 3, l - 6, a - 6, 30)
    ctx.stroke()
  }
}

/* o personagem pequeno, em cima do card: pôster (retângulo inclinado) ou foto do ator (redonda) */
function personagemEmCima(ctx, img, cx, cy, tamanho, { forma = 'poster', p = 1, cor }) {
  if (p <= 0) return
  ctx.save()
  ctx.translate(cx, cy)
  ctx.scale(0.7 + 0.3 * p, 0.7 + 0.3 * p)
  if (forma === 'redondo') {
    fotoRedonda(ctx, img, 0, 0, tamanho / 2, { aro: TINTA, largura: Math.max(6, Math.round(tamanho / 18)), cor })
  } else {
    ctx.rotate((-7 * Math.PI) / 180)
    const l = tamanho
    const a = Math.round(tamanho * 1.5)
    ctx.fillStyle = TINTA
    retanguloArredondado(ctx, -l / 2 - 8, -a / 2 - 8, l + 16, a + 16, 22)
    ctx.fill()
    capa(ctx, img, -l / 2, -a / 2, l, a, { raio: 16 })
  }
  ctx.restore()
}

/* "ouça": barrinhas que dançam enquanto o trecho de áudio da cena toca */
function ondas(ctx, x, y, cor, lt, tocando) {
  ctx.fillStyle = cor
  for (let i = 0; i < 5; i++) {
    const h = tocando ? 14 + 26 * Math.abs(Math.sin(lt * 9 + i * 1.3)) : 12
    retanguloArredondado(ctx, x + i * 14, y - h / 2, 8, h, 4)
    ctx.fill()
  }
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

/*
 * Um personagem da voz: o card grande do dublador (o destaque) e, em cima, o pôster pequeno do
 * personagem; embaixo, o nome do personagem e a obra. Com trecho de áudio, o "ouça" dança.
 */
function cenaPersonagem(ctx, cena, lt, alfa, v, im) {
  cenaCardDaVoz(ctx, cena, lt, v, {
    imgDublador: im.foto, nomeDublador: v.voz.nome, sobreNome: 'Voz brasileira',
    imgPersonagem: im.personagens[cena.indice], forma: 'poster', titulo: cena.personagem, subtitulo: cena.titulo ? `em ${cena.titulo}` : '',
  })
}

/* "As vozes de um título": a mesma cena, com o dublador de cada personagem */
function cenaVozDoElenco(ctx, cena, lt, alfa, v, im) {
  const fotoAtor = !v.obra.animacao && im.fotos.get(cena.fotoPersonagem)
  cenaCardDaVoz(ctx, cena, lt, v, {
    imgDublador: im.fotos.get(cena.foto), nomeDublador: cena.dublador, sobreNome: `Voz de ${cena.personagem}`,
    imgPersonagem: fotoAtor || im.capa, forma: fotoAtor ? 'redondo' : 'poster', titulo: cena.personagem, subtitulo: `em ${v.obra.titulo}`,
  })
}

/*
 * O card grande do dublador (o destaque) com o personagem pequeno por cima do canto; embaixo, o
 * nome do personagem e a obra. Com trecho de áudio, o "ouça" dança no canto do card.
 */
function cenaCardDaVoz(ctx, cena, lt, v, { imgDublador, nomeDublador, sobreNome, imgPersonagem, forma, titulo, subtitulo }) {
  const dur = cena.fim - cena.inicio
  // entra da direita, sai pela esquerda
  const dx = (1 - suave(faixa(lt, 0, 0.45))) * 260 - suave(faixa(lt, dur - 0.4, dur)) * 260
  ctx.save()
  ctx.translate(dx, 0)
  kicker(ctx, `${cena.indice + 1} de ${cena.total}`, CX, 300, v.cor, 'center')
  const l = 600
  const a = 800
  const x = CX - l / 2 + 40
  const y = 360
  cardDublador(ctx, imgDublador, x, y, l, a, { nome: nomeDublador, sobreNome, cor: v.cor, aro: v.cor, zoom: 1 + 0.04 * (lt / dur), tamanhoNome: 68 })
  // o personagem pequeno, por cima do canto do card
  const pPersonagem = suave(faixa(lt, 0.25, 0.7))
  if (forma === 'redondo') personagemEmCima(ctx, imgPersonagem, x + 40, y + 40, 190, { forma, p: pPersonagem, cor: v.cor })
  else personagemEmCima(ctx, imgPersonagem, x - 6, y + 96, 190, { p: pPersonagem, cor: v.cor })
  if (cena.audio) {
    const tocando = lt >= ENTRADA_AUDIO && lt <= ENTRADA_AUDIO + cena.audio
    ctx.save()
    ctx.fillStyle = 'rgba(20, 16, 11, 0.78)'
    retanguloArredondado(ctx, x + l - 196, y + 28, 168, 64, 32)
    ctx.fill()
    ondas(ctx, x + l - 172, y + 60, v.cor, lt, tocando)
    ctx.font = `800 26px ${FONTE_UI}`
    ctx.fillStyle = CREME
    ctx.textAlign = 'left'
    ctx.fillText('ouça', x + l - 92, y + 69)
    ctx.restore()
  }
  const nome = ajustar(ctx, titulo, UTIL, 76, 2)
  const lh = Math.round(nome.tamanho * 1.08)
  ctx.font = nome.fonte
  ctx.fillStyle = CREME
  ctx.textAlign = 'center'
  const yNome = y + a + 92
  nome.linhas.forEach((linha, i) => ctx.fillText(linha, CX, yNome + i * lh))
  if (subtitulo) {
    // título comprido ("Harry Potter e as Relíquias da Morte - Parte 2") vai em até 2 linhas antes de cortar
    const obra = linhasDe(ctx, subtitulo, `600 38px ${FONTE_UI}`, UTIL, 2)
    ctx.fillStyle = APAGADO
    obra.forEach((linha, i) => ctx.fillText(linha, CX, yNome + (nome.linhas.length - 1) * lh + 60 + i * 50))
  }
  ctx.restore()
}

/*
 * O elenco todo numa tela (antes da chamada): as fotos dos dubladores em grade (3 por fileira), cada
 * uma com o personagem pequeno em cima e o nome embaixo; no topo, o título e a dublagem.
 */
function cenaElencoTodo(ctx, cena, lt, alfa, v, im) {
  const e = v.obra.elenco
  const linhas = e.linhas
  const colunas = linhas.length === 4 ? 2 : Math.min(3, linhas.length)
  const fileiras = Math.ceil(linhas.length / colunas)
  const raio = colunas === 2 ? 130 : 112
  const passoX = UTIL / colunas
  const alturaFileira = raio * 2 + 180
  const topo = 640
  ctx.save()
  ctx.translate(0, centrar(380, topo + fileiras * alturaFileira))
  ctx.textAlign = 'center'
  ctx.font = `700 42px ${FONTE_UI}`
  ctx.fillStyle = APAGADO
  linhaQueEntra(ctx, v.textos.revelacao, CX, 400, suave(faixa(lt, 0, 0.4)), alfa)
  const titulo = ajustar(ctx, v.obra.titulo, UTIL, 80, 1)
  ctx.font = titulo.fonte
  ctx.fillStyle = CREME
  linhaQueEntra(ctx, titulo.linhas[0] || '', CX, 400 + 24 + titulo.tamanho, suave(faixa(lt, 0.1, 0.5)), alfa)
  if (e.estudio) {
    ctx.font = `800 30px ${FONTE_UI}`
    ctx.fillStyle = v.cor
    linhaQueEntra(ctx, `${e.estudio}${e.ano ? ` · ${e.ano}` : ''}`.toLocaleUpperCase('pt-BR'), CX, 400 + 24 + titulo.tamanho + 52, suave(faixa(lt, 0.2, 0.6)), alfa)
  }
  const fotoAtor = (li) => !v.obra.animacao && im.fotos.get(li.fotoPersonagem)
  linhas.forEach((li, i) => {
    const q = suave(faixa(lt, 0.4 + i * 0.15, 0.8 + i * 0.15))
    if (q <= 0) return
    const fileira = Math.floor(i / colunas)
    const naFileira = Math.min(colunas, linhas.length - fileira * colunas)
    const cx = CX + (i % colunas - (naFileira - 1) / 2) * passoX
    const cy = topo + fileira * alturaFileira + raio + 20
    ctx.globalAlpha = alfa * q
    ctx.save()
    ctx.translate(cx, cy + (1 - q) * 30)
    fotoRedonda(ctx, im.fotos.get(li.foto), 0, 0, raio, { aro: v.cor, largura: 6, inicial: li.dublador.charAt(0).toLocaleUpperCase('pt-BR'), cor: v.cor })
    const pequeno = fotoAtor(li)
    if (pequeno) personagemEmCima(ctx, pequeno, -raio * 0.72, -raio * 0.72, raio * 0.8, { forma: 'redondo', cor: v.cor })
    else personagemEmCima(ctx, im.capa, -raio * 0.78, -raio * 0.62, raio * 0.48, { cor: v.cor })
    ctx.textAlign = 'center'
    // o nome em até 2 linhas ("Fernanda / Baronne") antes de diminuir demais
    const umaLinha = ajustar(ctx, li.dublador, passoX - 24, 40, 1, 800, FONTE_TITULO)
    const nome = umaLinha.cabe && umaLinha.tamanho >= 32 ? umaLinha : ajustar(ctx, li.dublador, passoX - 24, 40, 2, 800, FONTE_TITULO)
    const lh = Math.round(nome.tamanho * 1.1)
    ctx.font = nome.fonte
    ctx.fillStyle = CREME
    nome.linhas.forEach((linha, j) => ctx.fillText(linha, 0, raio + 60 + j * lh))
    ctx.font = `600 28px ${FONTE_UI}`
    ctx.fillStyle = APAGADO
    ctx.fillText(linhasDe(ctx, li.personagem, ctx.font, passoX - 24, 1)[0] || '', 0, raio + 60 + (nome.linhas.length - 1) * lh + 42)
    ctx.restore()
  })
  ctx.globalAlpha = alfa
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

/* a grade de cards de cada dublagem: 1 grande; 2 lado a lado; 3 ou 4 em duas linhas */
function gradeDeVozes(n) {
  if (n <= 1) return { colunas: 1, l: 520, a: 700 }
  const l = Math.floor((UTIL - 32) / 2)
  return n === 2 ? { colunas: 2, l, a: 580 } : { colunas: 2, l, a: 440 }
}

/*
 * Uma dublagem: o estúdio e o ano em cima e um card por dublador (a foto dele é o destaque), com o
 * personagem pequeno em cima (foto do ator ou, em animação, o pôster). Quem trocou de voz em relação
 * à dublagem anterior ganha o aro e a etiqueta "nova voz" na cor.
 */
function cenaVersao(ctx, cena, lt, alfa, v, im) {
  const dur = cena.fim - cena.inicio
  const dx = (1 - suave(faixa(lt, 0, 0.45))) * 260 - suave(faixa(lt, dur - 0.4, dur)) * 260
  const linhas = cena.linhas.slice(0, MAX_VOZES_POR_DUBLAGEM)
  const grade = gradeDeVozes(linhas.length)
  const fileiras = Math.ceil(linhas.length / grade.colunas)
  const estudio = ajustar(ctx, cena.estudio, UTIL, 88, 1)
  const topoGrade = 470 + 24 + estudio.tamanho + 56
  const fundo = topoGrade + fileiras * grade.a + (fileiras - 1) * 32
  ctx.save()
  ctx.translate(dx, centrar(360, fundo))
  ctx.textAlign = 'left'
  ctx.font = `600 38px ${FONTE_UI}`
  ctx.fillStyle = APAGADO
  ctx.fillText(linhasDe(ctx, v.obra.titulo, `600 38px ${FONTE_UI}`, UTIL - 200, 1)[0] || '', ESQ, 400)
  kicker(ctx, `${cena.indice + 1}ª dublagem${cena.ano ? ` · ${cena.ano}` : ''}`, ESQ, 470, v.cor)
  ctx.font = estudio.fonte
  ctx.fillStyle = CREME
  ctx.textAlign = 'left'
  ctx.fillText(estudio.linhas[0] || '', ESQ, 470 + 24 + estudio.tamanho)
  if (cena.audio) {
    const tocando = lt >= ENTRADA_AUDIO && lt <= ENTRADA_AUDIO + cena.audio
    ondas(ctx, ESQ + UTIL - 150, 380, v.cor, lt, tocando)
    ctx.font = `800 28px ${FONTE_UI}`
    ctx.fillStyle = CREME
    ctx.fillText('ouça', ESQ + UTIL - 72, 390)
  }
  const forma = v.obra.animacao ? 'poster' : 'redondo'
  linhas.forEach((li, i) => {
    const q = suave(faixa(lt, 0.35 + i * 0.22, 0.8 + i * 0.22))
    if (q <= 0) return
    const fileira = Math.floor(i / grade.colunas)
    const naFileira = Math.min(grade.colunas, linhas.length - fileira * grade.colunas)
    const larguraFileira = naFileira * grade.l + (naFileira - 1) * 32
    const x = ESQ + (UTIL - larguraFileira) / 2 + (i % grade.colunas) * (grade.l + 32)
    const y = topoGrade + fileira * (grade.a + 32) + (1 - q) * 40
    ctx.globalAlpha = alfa * q
    cardDublador(ctx, im.fotos.get(li.foto), x, y, grade.l, grade.a, {
      nome: li.dublador, sobreNome: li.personagem, cor: v.cor, aro: li.mudou ? v.cor : null, tamanhoNome: linhas.length > 2 ? 44 : 52,
    })
    // o personagem pequeno, por cima do canto de cima
    const tamanho = linhas.length > 2 ? 112 : 136
    const img = (forma === 'redondo' && im.fotos.get(li.fotoPersonagem)) || im.capa
    personagemEmCima(ctx, img, x + tamanho / 2 + 20, y + (forma === 'poster' ? tamanho * 0.75 + 20 : tamanho / 2 + 20), forma === 'poster' ? tamanho * 0.7 : tamanho, {
      forma: forma === 'redondo' && !im.fotos.get(li.fotoPersonagem) ? 'poster' : forma, p: suave(faixa(lt, 0.6 + i * 0.22, 1 + i * 0.22)), cor: v.cor,
    })
    if (li.mudou) {
      const pulso = 1 + 0.06 * Math.sin(lt * 8) * Number(lt > 1 && lt < dur - 0.6)
      ctx.save()
      ctx.translate(x + grade.l - 100, y + 52)
      ctx.scale(pulso, pulso)
      pilula(ctx, 'nova voz', 0, -24, { fundo: v.cor, cor: TINTA, fonte: `800 26px ${FONTE_UI}`, altura: 48, respiro: 20 })
      ctx.restore()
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
  const credito = v.comAudio ? 'Imagens: TMDB · áudio: trechos da dublagem brasileira' : 'Imagens: TMDB · dublagem: créditos públicos'
  linhaQueEntra(ctx, credito, CX, 1560, p(5), alfa)
}

const CENAS = {
  gancho: cenaGancho,
  personagem: cenaPersonagem,
  vozDoElenco: cenaVozDoElenco,
  elencoTodo: cenaElencoTodo,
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
  // as fotos das dublagens, cada uma uma vez: dubladores no card (maiores), personagens pequenos
  const { dubladores, personagens } = fotosDoVideo(video)
  const caminhos = [...dubladores, ...personagens]
  const tamanhos = [...dubladores.map(() => 'c'), ...personagens.map(() => 'm')]
  const [logo, foto, capaImg, ...resto] = await Promise.all([
    ...[...urls, ...caminhos.map((c, i) => imagem(c, tamanhos[i]))].map(carregarImagem), esperarFontes(),
  ])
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
      if (await canEncodeVideo(c.codec, { width: L, height: A })) return { via: 'quadros', comAudio: true, ...c }
    }
  } catch { /* sem WebCodecs: tenta o MediaRecorder */ }
  const f = typeof MediaRecorder !== 'undefined' ? formatoDeGravacao((m) => MediaRecorder.isTypeSupported(m)) : null
  return f ? { via: 'tempo-real', comAudio: false, ...f } : null
}

/* ─── o áudio da dublagem ─── */

const TAXA_AUDIO = 48_000
export const MAX_ARQUIVO_AUDIO = 80 * 1024 * 1024

/*
 * Lê o áudio de um arquivo do aparelho (mp3, m4a, wav, ou o som de um vídeo mp4/webm/mov) → AudioBuffer
 * em 48 kHz. Tudo no navegador: o arquivo não vai para lugar nenhum.
 */
export async function lerTrecho(arquivo) {
  if (!arquivo) throw new Error('nenhum arquivo')
  if (arquivo.size > MAX_ARQUIVO_AUDIO) throw new Error('arquivo grande demais (até 80 MB): corte antes o trecho')
  const Contexto = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext
  if (!Contexto) throw new Error('este navegador não lê áudio')
  const ctx = new Contexto(2, 1, TAXA_AUDIO)
  try {
    return await ctx.decodeAudioData(await arquivo.arrayBuffer())
  } catch {
    throw new Error('não deu para ler o som desse arquivo (tente mp3, m4a ou mp4)')
  }
}

/*
 * A trilha do vídeo inteiro: cada trecho no instante da cena dele (utils → audiosDoVideo), com uma
 * entrada e uma saída suaves (sem estalo). trechos: { [chave]: { buffer, inicio, duracao } }
 * → AudioBuffer ou null (sem trecho).
 */
export async function mixarAudio(video, trechos = {}) {
  const duracoes = Object.fromEntries(Object.entries(trechos).map(([k, t]) => [k, t?.buffer ? t.duracao : 0]))
  const audios = audiosDoVideo(video, duracoes)
  if (!audios.length) return null
  const ctx = new OfflineAudioContext(2, Math.ceil(duracaoGravada(video.duracao) * TAXA_AUDIO), TAXA_AUDIO)
  const rampa = 0.06 // s de entrada e de saída do volume
  for (const a of audios) {
    const t = trechos[a.chave]
    const fonte = ctx.createBufferSource()
    fonte.buffer = t.buffer
    const volume = ctx.createGain()
    volume.gain.setValueAtTime(0, a.inicio)
    volume.gain.linearRampToValueAtTime(1, a.inicio + rampa)
    volume.gain.setValueAtTime(1, a.inicio + a.duracao - rampa)
    volume.gain.linearRampToValueAtTime(0, a.inicio + a.duracao)
    fonte.connect(volume).connect(ctx.destination)
    fonte.start(a.inicio, Math.max(0, t.inicio || 0), a.duracao)
  }
  return ctx.startRendering()
}

/*
 * Grava o vídeo inteiro → Blob (ou null se cancelado pelo `sinal`).
 *   forma: o que comoGravar() devolveu; aoAndar(p): de 0 a 1; audio: a trilha (mixarAudio) ou null.
 * O áudio só entra quadro a quadro (o MediaRecorder grava só a imagem do canvas).
 */
export function gravarVideo(canvas, desenhar, duracao, { forma, aoAndar = null, sinal = null, audio = null } = {}) {
  if (!forma) throw new Error('este navegador não grava vídeo')
  return forma.via === 'quadros'
    ? gravarQuadroAQuadro(canvas, desenhar, duracao, { forma, aoAndar, sinal, audio })
    : gravarEmTempoReal(canvas, desenhar, duracao, { forma, aoAndar, sinal })
}

/*
 * O codec do áudio: AAC no MP4 (o que o TikTok espera; sem AAC nativo no navegador, entra o
 * codificador em WebAssembly @mediabunny/aac-encoder, baixado só nessa hora) e Opus no WebM.
 */
async function codecDeAudio(extensao, canEncodeAudio) {
  if (extensao !== 'mp4') return 'opus'
  if (!(await canEncodeAudio('aac', { numberOfChannels: 2, sampleRate: TAXA_AUDIO }))) {
    const { registerAacEncoder } = await import('@mediabunny/aac-encoder')
    registerAacEncoder()
  }
  return 'aac'
}

/*
 * Quadro a quadro (WebCodecs + mediabunny, baixado só aqui): desenha cada quadro no instante exato
 * e entrega ao codificador. 30 quadros por segundo sempre, mesmo em computador lento (só demora
 * mais) e com a aba em segundo plano. MP4 com o índice no começo (o TikTok processa mais rápido).
 */
async function gravarQuadroAQuadro(canvas, desenhar, duracao, { forma, aoAndar, sinal, audio }) {
  // só as peças usadas (o resto da biblioteca fica fora do pedaço baixado)
  const {
    AudioBufferSource, BufferTarget, CanvasSource, Mp4OutputFormat, Output, QUALITY_HIGH, WebMOutputFormat, canEncodeAudio,
  } = await import('mediabunny')
  const saida = new Output({
    format: forma.extensao === 'mp4' ? new Mp4OutputFormat({ fastStart: 'in-memory' }) : new WebMOutputFormat(),
    target: new BufferTarget(),
  })
  const fonte = new CanvasSource(canvas, { codec: forma.codec, bitrate: QUALITY_HIGH, keyFrameInterval: 2 })
  saida.addVideoTrack(fonte, { frameRate: QUADROS_POR_SEGUNDO })
  const fonteAudio = audio ? new AudioBufferSource({ codec: await codecDeAudio(forma.extensao, canEncodeAudio), bitrate: QUALITY_HIGH }) : null
  if (fonteAudio) saida.addAudioTrack(fonteAudio)
  await saida.start()
  // a trilha inteira de uma vez (já vem mixada e do tamanho do vídeo)
  if (fonteAudio) await fonteAudio.add(audio)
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
