/*
 * Desenha os cartões de divulgação do Must Watch (Admin → Divulgação) num canvas de tamanho
 * fixo (feed 4:5, story 9:16, quadrado 1:1) e devolve o PNG. Mesmas peças e fontes dos outros
 * cartões (services/cartaoImagem.js); o que entra vem de utils/cartaoDivulgacao.js.
 *
 * Composição: um mosaico de pôsteres inclinado no topo (o mesmo da tela de entrar), que se
 * desfaz no fundo; embaixo, ancorado no rodapé, o conteúdo — marca, título, texto e o bloco do
 * modelo (recursos, números, os personagens da voz, as dublagens ou o QR) — e a chamada com o
 * endereço. O mosaico fica com o espaço que sobrar: o conteúdo nunca é cortado, em nenhum formato.
 * No carrossel, o número do slide ("2/4 →") vai no canto de cima.
 *
 * Prévia do link (1200×630, só a voz): deitada, para o WhatsApp/Facebook/X. À esquerda a marca, a
 * foto, o nome, a linha na cor e a chamada; à direita até 3 personagens com pôster; no fundo o
 * mosaico dos títulos dela, apagado do lado do texto (desenharLink).
 */
import {
  FONTE_TITULO, FONTE_UI, carregarImagem, cartaoInterno, desenharCobrindo, desenharEmPngNoTamanho, esperarFontes,
  etiqueta, misturar, proximoQuadro, retanguloArredondado,
} from '@/services/cartaoImagem'
import { quebrarEmLinhas } from '@/utils/cartaoCompartilhar'

const CREME = '#f4ede0'
const TINTA = '#14100b'
const MARGEM = 72
const LOGO = '/must-watch-logo-600.png' // 600×261, na própria origem

/* tamanhos de letra por formato: o story tem espaço para mais, o quadrado para menos */
const ESCALA = {
  feed: { titulo: 84, texto: 34, item: 32 },
  story: { titulo: 96, texto: 38, item: 36 },
  quadrado: { titulo: 72, texto: 30, item: 30 },
}

const linhasDe = (ctx, texto, fonte, largura, max) => {
  ctx.font = fonte
  return quebrarEmLinhas(texto, largura, (t) => ctx.measureText(t).width, max)
}

/*
 * O maior tamanho (de `base` até 70% dele, de 4 em 4 px) em que o título cabe inteiro em
 * `maxLinhas`; se nem assim couber, o menor tamanho com reticências. → { tamanho, linhas }
 */
function ajustarTitulo(ctx, texto, largura, base, maxLinhas) {
  const minimo = Math.round(base * 0.7)
  for (let tamanho = base; tamanho >= minimo; tamanho -= 4) {
    const todas = linhasDe(ctx, texto, `800 ${tamanho}px ${FONTE_TITULO}`, largura, 99)
    if (todas.length <= maxLinhas) return { tamanho, linhas: todas }
  }
  return { tamanho: minimo, linhas: linhasDe(ctx, texto, `800 ${minimo}px ${FONTE_TITULO}`, largura, maxLinhas) }
}

/* ─── o mosaico do topo ─── */
function mosaico(ctx, imagens, largura, altura, cor) {
  if (altura <= 0) return
  const tela = document.createElement('canvas')
  tela.width = largura
  tela.height = altura
  const c = tela.getContext('2d')
  const posteres = imagens.filter(Boolean)
  if (posteres.length) {
    const l = 200
    const a = 300
    const espaco = 18
    c.save()
    c.translate(largura / 2, altura / 2)
    c.rotate((-8 * Math.PI) / 180)
    const colunas = Math.ceil((largura * 1.5) / (l + espaco)) + 1
    const linhas = Math.ceil((altura * 1.5 + 300) / (a + espaco)) + 1
    let i = 0
    for (let lin = 0; lin < linhas; lin++) {
      for (let col = 0; col < colunas; col++) {
        // linhas alternadas deslocadas: parece parede de cartazes, não planilha
        const x = -((colunas * (l + espaco)) / 2) + col * (l + espaco) + (lin % 2 ? (l + espaco) / 2 : 0)
        const y = -((linhas * (a + espaco)) / 2) + lin * (a + espaco)
        const img = posteres[i++ % posteres.length]
        c.save()
        retanguloArredondado(c, x, y, l, a, 16)
        c.clip()
        desenharCobrindo(c, img, x, y, l, a)
        c.restore()
      }
    }
    c.restore()
    // um véu na cor, para o mosaico conversar com o resto do cartão
    c.fillStyle = misturar(cor, TINTA, 0.55)
    c.globalAlpha = 0.28
    c.fillRect(0, 0, largura, altura)
    c.globalAlpha = 1
  }
  // some aos poucos no fundo (sem linha de corte)
  const veu = c.createLinearGradient(0, 0, 0, altura)
  veu.addColorStop(0, 'rgba(0, 0, 0, 0.75)')
  veu.addColorStop(0.55, 'rgba(0, 0, 0, 0.55)')
  veu.addColorStop(1, 'rgba(0, 0, 0, 0)')
  c.globalCompositeOperation = 'destination-in'
  c.fillStyle = veu
  c.fillRect(0, 0, largura, altura)
  ctx.drawImage(tela, 0, 0)
}

/* o QR (matriz de booleanos do uqr) num quadro claro, com a margem que as câmeras pedem */
function qrCode(ctx, matriz, x, y, lado) {
  ctx.fillStyle = CREME
  retanguloArredondado(ctx, x, y, lado, lado, 28)
  ctx.fill()
  const n = matriz.length
  const respiro = 4 // módulos de margem (a "zona quieta" do QR)
  const modulo = lado / (n + respiro * 2)
  ctx.fillStyle = TINTA
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (!matriz[i][j]) continue
      // um tico maior que o módulo: sem fresta entre os quadradinhos vizinhos
      ctx.fillRect(x + (respiro + j) * modulo, y + (respiro + i) * modulo, modulo + 0.6, modulo + 0.6)
    }
  }
}

/* foto redonda com aro (a voz da semana) */
function fotoRedonda(ctx, img, cx, cy, raio, cor) {
  ctx.save()
  ctx.beginPath()
  ctx.arc(cx, cy, raio, 0, Math.PI * 2)
  ctx.clip()
  if (img) desenharCobrindo(ctx, img, cx - raio, cy - raio, raio * 2, raio * 2)
  else { ctx.fillStyle = 'rgba(244, 237, 224, 0.12)'; ctx.fillRect(cx - raio, cy - raio, raio * 2, raio * 2) }
  ctx.restore()
  ctx.strokeStyle = cor
  ctx.lineWidth = 5
  ctx.beginPath()
  ctx.arc(cx, cy, raio, 0, Math.PI * 2)
  ctx.stroke()
}

/* o logo do estúdio inteiro (sem cortar), centrado num quadro claro com a borda na cor; sem logo, o quadro vazio */
function logoNoQuadro(ctx, img, x, y, lado, cor) {
  ctx.save()
  retanguloArredondado(ctx, x, y, lado, lado, 24)
  ctx.fillStyle = CREME
  ctx.fill()
  ctx.clip()
  if (img) {
    const respiro = lado * 0.12
    const caixa = lado - respiro * 2
    const escala = Math.min(caixa / img.width, caixa / img.height)
    const l = img.width * escala
    const a = img.height * escala
    ctx.drawImage(img, x + (lado - l) / 2, y + (lado - a) / 2, l, a)
  }
  ctx.restore()
  ctx.strokeStyle = cor
  ctx.lineWidth = 5
  retanguloArredondado(ctx, x, y, lado, lado, 24)
  ctx.stroke()
}

/* o "✓" redondo dos recursos */
function marca(ctx, cx, cy, r, cor) {
  ctx.fillStyle = cor
  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = TINTA
  ctx.lineWidth = 5
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.moveTo(cx - r * 0.42, cy + r * 0.02)
  ctx.lineTo(cx - r * 0.1, cy + r * 0.34)
  ctx.lineTo(cx + r * 0.45, cy - r * 0.3)
  ctx.stroke()
}

/*
 * Planeja (mede) cada bloco antes de desenhar: o conteúdo é ancorado no rodapé e o mosaico
 * fica com a sobra. → { blocos: [{ altura, desenhar(y) }], total }
 */
function planejar(ctx, d, im, L) {
  const e = ESCALA[d.formato] || ESCALA.feed
  const interno = L - MARGEM * 2
  const blocos = []
  const bloco = (altura, desenhar) => blocos.push({ altura, desenhar })

  // a marca (e, na voz, a foto do outro lado)
  const logoA = 104
  bloco(logoA + 40, (y) => {
    if (im.logo) ctx.drawImage(im.logo, MARGEM, y, Math.round((logoA * 600) / 261), logoA)
    else { ctx.font = `800 56px ${FONTE_TITULO}`; ctx.fillStyle = d.cor; ctx.fillText('Must Watch', MARGEM, y + 72) }
    if (d.voz) fotoRedonda(ctx, im.foto, L - MARGEM - 60, y + logoA / 2, 60, d.cor)
    // um estúdio: o logo num quadro claro (logo costuma ser escuro ou transparente) do outro lado
    if (d.estudio) logoNoQuadro(ctx, im.foto, L - MARGEM - 132, y + logoA / 2 - 66, 132, d.cor)
    // as dublagens de um título: o pôster dele do outro lado da marca
    if (d.obra) {
      const l = 84
      const a = 126
      const x = L - MARGEM - l
      const yy = y + logoA / 2 - a / 2
      ctx.save()
      retanguloArredondado(ctx, x, yy, l, a, 12)
      ctx.clip()
      if (im.capa) desenharCobrindo(ctx, im.capa, x, yy, l, a)
      else { ctx.fillStyle = 'rgba(244, 237, 224, 0.1)'; ctx.fillRect(x, yy, l, a) }
      ctx.restore()
      ctx.strokeStyle = 'rgba(244, 237, 224, 0.2)'
      ctx.lineWidth = 2
      retanguloArredondado(ctx, x, yy, l, a, 12)
      ctx.stroke()
    }
  })

  // o título: diminui (até 70%) antes de cortar, para nome comprido não virar um bloco; e,
  // embaixo, menor e na cor, a informação (ex.: "3 dublagens brasileiras")
  const maxTitulo = d.formato === 'story' ? 4 : 3
  const titulo = ajustarTitulo(ctx, d.titulo, interno, e.titulo, maxTitulo)
  const lhTitulo = Math.round(titulo.tamanho * 1.08)
  bloco(titulo.linhas.length * lhTitulo + 8, (y) => {
    ctx.font = `800 ${titulo.tamanho}px ${FONTE_TITULO}`
    ctx.fillStyle = CREME
    titulo.linhas.forEach((l, i) => ctx.fillText(l, MARGEM, y + titulo.tamanho + i * lhTitulo))
  })
  if (d.subtitulo) {
    const tamanho = Math.round(e.titulo * 0.5)
    const fonte = `800 ${tamanho}px ${FONTE_TITULO}`
    const linhas = linhasDe(ctx, d.subtitulo, fonte, interno, 2)
    const lh = Math.round(tamanho * 1.15)
    bloco(linhas.length * lh + 12, (y) => {
      ctx.font = fonte
      ctx.fillStyle = d.cor
      linhas.forEach((l, i) => ctx.fillText(l, MARGEM, y + 8 + tamanho + i * lh))
    })
  }

  // o texto (até 3 linhas)
  if (d.texto) {
    const fonteTexto = `600 ${e.texto}px ${FONTE_UI}`
    const linhas = linhasDe(ctx, d.texto, fonteTexto, interno, 3)
    const lh = Math.round(e.texto * 1.38)
    bloco(linhas.length * lh + 40, (y) => {
      ctx.font = fonteTexto
      ctx.fillStyle = 'rgba(244, 237, 224, 0.72)'
      linhas.forEach((l, i) => ctx.fillText(l, MARGEM, y + 24 + e.texto + i * lh))
    })
  }

  // o bloco do modelo
  if (d.recursos.length) {
    const fonte = `700 ${e.item}px ${FONTE_UI}`
    const r = Math.round(e.item * 0.68)
    const lh = Math.round(e.item * 1.3)
    const itens = d.recursos.map((t) => linhasDe(ctx, t, fonte, interno - r * 2 - 28, 2))
    const altura = itens.reduce((s, ls) => s + Math.max(r * 2, ls.length * lh) + 24, 8)
    bloco(altura, (y) => {
      let yy = y + 8
      for (const ls of itens) {
        const h = Math.max(r * 2, ls.length * lh)
        marca(ctx, MARGEM + r, yy + h / 2, r, d.cor)
        ctx.font = fonte
        ctx.fillStyle = CREME
        const topo = yy + (h - ls.length * lh) / 2
        ls.forEach((l, i) => ctx.fillText(l, MARGEM + r * 2 + 28, topo + e.item + i * lh - 4))
        yy += h + 24
      }
    })
  }

  if (d.numeros.length) {
    const empilhado = d.formato === 'story'
    const n = d.numeros.length
    const espaco = 24
    const alturaCartao = empilhado ? 176 : 196
    const altura = empilhado ? n * alturaCartao + (n - 1) * espaco + 16 : alturaCartao + 16
    bloco(altura, (y) => {
      d.numeros.forEach((num, i) => {
        const l = empilhado ? interno : (interno - espaco * (n - 1)) / n
        const x = empilhado ? MARGEM : MARGEM + i * (l + espaco)
        const yy = y + 16 + (empilhado ? i * (alturaCartao + espaco) : 0)
        cartaoInterno(ctx, x, yy, l, alturaCartao)
        ctx.font = `800 ${empilhado ? 84 : 60}px ${FONTE_TITULO}`
        ctx.fillStyle = d.cor
        ctx.fillText(num.valor, x + 36, yy + (empilhado ? 104 : 88))
        const fonteRotulo = `700 ${empilhado ? 26 : 21}px ${FONTE_UI}`
        const ls = linhasDe(ctx, num.rotulo, fonteRotulo, l - 72, 2)
        ctx.fillStyle = 'rgba(244, 237, 224, 0.6)'
        ls.forEach((t, j) => ctx.fillText(t, x + 36, yy + (empilhado ? 144 : 128) + j * 26))
      })
    })
  }

  // a grade de pôsteres: os personagens da voz ou os títulos do estúdio (legenda embaixo de cada um)
  const grade = d.voz || d.estudio
  if (grade) {
    const colunas = d.formato === 'story' ? 3 : d.formato === 'quadrado' ? 5 : 4
    const obras = grade.obras.slice(0, d.formato === 'story' ? 6 : colunas)
    const linhas = Math.ceil(obras.length / colunas)
    const espaco = 16
    const l = (interno - espaco * (colunas - 1)) / colunas
    const a = Math.round(l * 1.5)
    const legenda = d.formato === 'quadrado' ? 56 : 68
    const altura = linhas * (a + legenda) + (linhas - 1) * 16 + 16
    bloco(altura, (y) => {
      obras.forEach((o, i) => {
        const x = MARGEM + (i % colunas) * (l + espaco)
        const yy = y + 16 + Math.floor(i / colunas) * (a + legenda + 16)
        ctx.save()
        retanguloArredondado(ctx, x, yy, l, a, 18)
        ctx.clip()
        if (im.obras[i]) desenharCobrindo(ctx, im.obras[i], x, yy, l, a)
        else { ctx.fillStyle = 'rgba(244, 237, 224, 0.08)'; ctx.fillRect(x, yy, l, a) }
        ctx.restore()
        const fonte = `700 ${d.formato === 'quadrado' ? 20 : 24}px ${FONTE_UI}`
        const ls = linhasDe(ctx, o.personagem, fonte, l, 2)
        ctx.fillStyle = 'rgba(244, 237, 224, 0.8)'
        ls.forEach((t, j) => ctx.fillText(t, x, yy + a + 30 + j * 26))
      })
    })
  }

  if (d.obra) {
    // uma coluna por dublagem: o estúdio e o ano no topo, embaixo personagem → voz. O nome da
    // voz quebra em 2 linhas antes de cortar ("Mário Jorge Andrade" não cabe numa coluna de 3)
    const n = d.obra.versoes.length
    const espaco = 24
    const l = (interno - espaco * (n - 1)) / n
    const dentro = l - 56
    const maxLinhas = d.formato === 'quadrado' ? 2 : 3
    const fonteVoz = `800 ${n >= 3 ? 24 : 26}px ${FONTE_TITULO}`
    const colunas = d.obra.versoes.map((v) => v.linhas.slice(0, maxLinhas).map((li) => ({
      personagem: linhasDe(ctx, li.personagem, `600 20px ${FONTE_UI}`, dentro, 1)[0] || '',
      voz: linhasDe(ctx, li.dublador, fonteVoz, dentro, 2),
    })))
    // a altura de cada linha é a da coluna que mais precisa (as colunas ficam alinhadas)
    const alturas = Array.from({ length: maxLinhas }, (_, j) => {
      const usadas = colunas.map((c) => c[j]?.voz.length || 0)
      return Math.max(...usadas) ? 34 + Math.max(...usadas) * 30 + 10 : 0
    })
    const alturaCartao = 104 + alturas.reduce((a, b) => a + b, 0) + 12
    bloco(alturaCartao + 16, (y) => {
      d.obra.versoes.forEach((v, i) => {
        const x = MARGEM + i * (l + espaco)
        const yy = y + 16
        cartaoInterno(ctx, x, yy, l, alturaCartao)
        const estudio = linhasDe(ctx, v.estudio, `800 28px ${FONTE_UI}`, dentro, 1)[0] || ''
        ctx.font = `800 28px ${FONTE_UI}`
        ctx.fillStyle = d.cor
        ctx.fillText(estudio, x + 28, yy + 52)
        ctx.font = `600 22px ${FONTE_UI}`
        ctx.fillStyle = 'rgba(244, 237, 224, 0.55)'
        ctx.fillText(v.ano ? `${i + 1}ª dublagem · ${v.ano}` : `${i + 1}ª dublagem`, x + 28, yy + 84)
        let ly = yy + 104
        colunas[i].forEach((li, j) => {
          ctx.font = `600 20px ${FONTE_UI}`
          ctx.fillStyle = 'rgba(244, 237, 224, 0.6)'
          ctx.fillText(li.personagem, x + 28, ly + 24)
          ctx.font = fonteVoz
          ctx.fillStyle = CREME
          li.voz.forEach((t, k) => ctx.fillText(t, x + 28, ly + 56 + k * 30))
          ly += alturas[j]
        })
      })
    })
  }

  if ((d.convite || d.lista) && im.qr) {
    // QR num quadro claro (a câmera lê melhor) e, ao lado (embaixo no story), o código — ou, na
    // lista de espera, o endereço do site
    const rotuloQr = d.convite ? 'SEU CÓDIGO' : 'APONTE A CÂMERA'
    const destaqueQr = d.convite ? d.convite.codigo : d.lista.endereco
    const linhaQr = d.convite ? `em ${d.convite.endereco}` : 'ou use o link da bio'
    const empilhado = d.formato === 'story'
    const lado = d.formato === 'story' ? 440 : d.formato === 'quadrado' ? 280 : 380
    const tamanhoCodigo = (empilhado ? 72 : d.formato === 'quadrado' ? 52 : 60) - (d.lista ? 12 : 0)
    const fonteCodigo = `800 ${tamanhoCodigo}px ${FONTE_TITULO}`
    const altura = (empilhado ? lado + 48 + 40 + 84 + 44 : lado) + 24
    bloco(altura, (y) => {
      const x = empilhado ? (L - lado) / 2 : MARGEM
      const yy = y + 24
      qrCode(ctx, im.qr, x, yy, lado)
      ctx.textAlign = empilhado ? 'center' : 'left'
      const tx = empilhado ? L / 2 : MARGEM + lado + 48
      const largura = empilhado ? interno : L - MARGEM - tx
      let ty = empilhado ? yy + lado + 64 : yy + lado / 2 - 56
      ctx.font = `800 ${empilhado ? 26 : 22}px ${FONTE_UI}`
      ctx.fillStyle = d.cor
      ctx.fillText(rotuloQr, tx, ty)
      ty += empilhado ? 84 : 68
      ctx.font = fonteCodigo
      ctx.fillStyle = CREME
      ctx.fillText(destaqueQr, tx, ty, largura)
      ty += empilhado ? 52 : 44
      ctx.font = `600 ${empilhado ? 30 : 24}px ${FONTE_UI}`
      ctx.fillStyle = 'rgba(244, 237, 224, 0.6)'
      ctx.fillText(linhaQr, tx, ty, largura)
      ctx.textAlign = 'left'
    })
  }

  return { blocos, total: blocos.reduce((s, b) => s + b.altura, 0) }
}

/* ─── a prévia do link (1200×630) ─── */
function desenharLink(ctx, d, im, L, A) {
  const M = 56
  const coluna = 600 // a largura do texto (à direita ficam os pôsteres)

  // o mosaico dos títulos dela no fundo, apagado do lado do texto
  mosaico(ctx, im.posteres, L, A, d.cor)
  const lado = ctx.createLinearGradient(0, 0, L, 0)
  lado.addColorStop(0, 'rgba(20, 16, 11, 0.96)')
  lado.addColorStop(0.5, 'rgba(20, 16, 11, 0.88)')
  lado.addColorStop(1, 'rgba(20, 16, 11, 0.45)')
  ctx.fillStyle = lado
  ctx.fillRect(0, 0, L, A)

  // a marca e a foto
  const logoA = 52
  if (im.logo) ctx.drawImage(im.logo, M, M - 8, Math.round((logoA * 600) / 261), logoA)
  else { ctx.font = `800 40px ${FONTE_TITULO}`; ctx.fillStyle = d.cor; ctx.fillText('Must Watch', M, M + 32) }
  const raio = 56
  let y = M + logoA + 32
  fotoRedonda(ctx, im.foto, M + raio, y + raio, raio, d.cor)
  y += raio * 2 + 24

  // o nome (diminui antes de cortar), a linha na cor e o texto
  const titulo = ajustarTitulo(ctx, d.titulo, coluna, 64, 2)
  const lh = Math.round(titulo.tamanho * 1.08)
  ctx.font = `800 ${titulo.tamanho}px ${FONTE_TITULO}`
  ctx.fillStyle = CREME
  titulo.linhas.forEach((l, i) => ctx.fillText(l, M, y + titulo.tamanho + i * lh))
  y += titulo.linhas.length * lh + 8
  if (d.subtitulo) {
    const fonte = `800 30px ${FONTE_TITULO}`
    const linha = linhasDe(ctx, d.subtitulo, fonte, coluna, 1)[0] || ''
    ctx.font = fonte
    ctx.fillStyle = d.cor
    ctx.fillText(linha, M, y + 34)
    y += 48
  }
  const rodape = 56
  const topoRodape = A - M - rodape
  if (d.texto) {
    const fonte = `600 22px ${FONTE_UI}`
    // só as linhas que cabem antes do rodapé
    const cabem = Math.max(0, Math.min(2, Math.floor((topoRodape - 24 - y) / 30)))
    const linhas = cabem ? linhasDe(ctx, d.texto, fonte, coluna, cabem) : []
    ctx.font = fonte
    ctx.fillStyle = 'rgba(244, 237, 224, 0.72)'
    linhas.forEach((l, i) => ctx.fillText(l, M, y + 26 + i * 30))
  }

  // até 3 personagens com pôster, à direita
  const obras = (d.voz?.obras || []).slice(0, 3)
  if (obras.length) {
    const area = L - M - (M + coluna + 40)
    const espaco = 16
    const l = Math.min(150, (area - espaco * 2) / 3)
    const a = Math.round(l * 1.5)
    const total = obras.length * l + (obras.length - 1) * espaco
    const x0 = L - M - total
    const y0 = Math.round((A - a - 56) / 2)
    obras.forEach((o, i) => {
      const x = x0 + i * (l + espaco)
      ctx.save()
      ctx.shadowColor = 'rgba(0, 0, 0, 0.5)'
      ctx.shadowBlur = 24
      ctx.shadowOffsetY = 8
      retanguloArredondado(ctx, x, y0, l, a, 14)
      ctx.fillStyle = TINTA
      ctx.fill()
      ctx.restore()
      ctx.save()
      retanguloArredondado(ctx, x, y0, l, a, 14)
      ctx.clip()
      if (im.obras[i]) desenharCobrindo(ctx, im.obras[i], x, y0, l, a)
      ctx.restore()
      const fonte = `700 18px ${FONTE_UI}`
      const ls = linhasDe(ctx, o.personagem, fonte, l, 2)
      ctx.fillStyle = 'rgba(244, 237, 224, 0.86)'
      ls.forEach((t, j) => ctx.fillText(t, x, y0 + a + 26 + j * 22))
    })
  }

  // rodapé: a chamada na cor e o endereço
  const fonteChamada = `800 22px ${FONTE_UI}`
  const chamada = d.chamada ? linhasDe(ctx, d.chamada, fonteChamada, coluna - 48, 1)[0] : ''
  if (chamada) etiqueta(ctx, chamada, M, topoRodape, { fundo: d.cor, cor: TINTA, fonte: fonteChamada, altura: rodape, raio: rodape / 2, respiro: 24 })
  ctx.font = `600 22px ${FONTE_UI}`
  ctx.fillStyle = 'rgba(244, 237, 224, 0.7)'
  ctx.textAlign = 'right'
  ctx.textBaseline = 'middle'
  ctx.fillText(d.dominio, L - M, topoRodape + rodape / 2 + 1)
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
}

export function desenharDivulgacao(ctx, d, im, tamanho = d.tamanho) {
  const { largura: L, altura: A } = tamanho
  ctx.textBaseline = 'alphabetic'
  ctx.textAlign = 'left'

  const fundo = ctx.createLinearGradient(0, 0, L * 0.4, A)
  fundo.addColorStop(0, TINTA)
  fundo.addColorStop(1, misturar(d.cor, TINTA, 0.78))
  ctx.fillStyle = fundo
  ctx.fillRect(0, 0, L, A)
  if (d.formato === 'link') return desenharLink(ctx, d, im, L, A)

  const rodape = 72
  // no story, o Instagram cobre o fim da tela (responder, curtir): o rodapé sobe para fora dela
  const respiroBaixo = d.formato === 'story' ? 240 : MARGEM
  const topoRodape = A - respiroBaixo - rodape
  const { blocos, total } = planejar(ctx, d, im, L)
  const inicio = Math.max(MARGEM, topoRodape - 48 - total)
  // o mosaico entra por baixo do começo do conteúdo (e some nele)
  mosaico(ctx, im.posteres, L, Math.min(A, inicio + 160), d.cor)

  let y = inicio
  for (const b of blocos) { b.desenhar(y); y += b.altura }

  // carrossel: "2/4 →" no canto de cima (a seta some no último), sobre o mosaico
  if (d.pagina) {
    const texto = `${d.pagina.atual}/${d.pagina.total}${d.pagina.atual < d.pagina.total ? '  →' : ''}`
    const fonte = `800 28px ${FONTE_UI}`
    ctx.font = fonte
    const largura = ctx.measureText(texto).width + 56
    etiqueta(ctx, texto, L - MARGEM - largura, MARGEM, { fundo: 'rgba(20, 16, 11, 0.78)', cor: CREME, fonte, altura: 64, raio: 32, respiro: 28 })
  }

  // rodapé: a chamada na cor e o endereço do outro lado
  ctx.font = `600 30px ${FONTE_UI}`
  const larguraDominio = ctx.measureText(d.dominio).width
  const fonteChamada = `800 30px ${FONTE_UI}`
  const chamada = d.chamada ? linhasDe(ctx, d.chamada, fonteChamada, L - MARGEM * 2 - larguraDominio - 48 - 64, 1)[0] : ''
  if (chamada) etiqueta(ctx, chamada, MARGEM, topoRodape, { fundo: d.cor, cor: TINTA, fonte: fonteChamada, altura: rodape, raio: rodape / 2, respiro: 32 })
  ctx.font = `600 30px ${FONTE_UI}`
  ctx.fillStyle = 'rgba(244, 237, 224, 0.6)'
  ctx.textAlign = 'right'
  ctx.textBaseline = 'middle'
  ctx.fillText(d.dominio, L - MARGEM, topoRodape + rodape / 2 + 1)
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
}

/*
 * dados (utils/cartaoDivulgacao.js) + endereços das imagens → { blob, url }
 *   urls: { posteres: [], foto, obras: [], capa }
 */
export async function gerarCartaoDivulgacao(dados, { posteres = [], foto = null, obras = [], capa = null, aoAndar = null } = {}) {
  const andar = (etapa) => { try { aoAndar?.(etapa) } catch { /* só um aviso */ } }
  andar('imagens')
  const [logo, fotoImg, capaImg, ...resto] = await Promise.all([LOGO, foto, capa, ...posteres, ...obras].map(carregarImagem))
  const im = { logo, foto: fotoImg, capa: capaImg, posteres: resto.slice(0, posteres.length), obras: resto.slice(posteres.length), qr: null }
  const linkQr = dados.convite?.link || dados.lista?.link
  if (linkQr) {
    // o gerador de QR só é baixado para o convite e a lista de espera
    const { encode } = await import('uqr')
    im.qr = encode(linkQr, { ecc: 'M', border: 0 }).data
  }
  andar('fontes')
  await esperarFontes()
  andar('desenho')
  await proximoQuadro()
  return desenharEmPngNoTamanho((ctx, t) => desenharDivulgacao(ctx, dados, im, t), dados.tamanho)
}

/*
 * A prévia do link vai em JPEG: as redes (o WhatsApp principalmente) desistem de imagem pesada, e
 * o PNG com pôsteres passa fácil de 1 MB. 1200×630 a 86% fica perto de 150 KB.
 */
export async function pngParaJpeg(blob, qualidade = 0.86) {
  const bitmap = await createImageBitmap(blob)
  const canvas = document.createElement('canvas')
  canvas.width = bitmap.width
  canvas.height = bitmap.height
  canvas.getContext('2d').drawImage(bitmap, 0, 0)
  bitmap.close?.()
  const jpeg = await new Promise((ok) => canvas.toBlob(ok, 'image/jpeg', qualidade))
  if (!jpeg) throw new Error('não foi possível converter a imagem')
  return jpeg
}
