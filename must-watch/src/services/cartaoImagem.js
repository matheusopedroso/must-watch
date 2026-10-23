/*
 * Desenha o cartão de compartilhar num canvas e devolve o PNG. Tudo no navegador: nenhuma
 * função, nenhuma leitura, nenhuma gravação — as imagens já estão no cache do app e a
 * composição é local. Gerar no servidor seria o caminho caro para o mesmo resultado.
 *
 * O que entra no cartão está em utils/cartaoCompartilhar.js, que é a parte testável.
 *
 * ─── Imagem de outro domínio no canvas ───────────────────────────────────────
 * Desenhar uma imagem de outra origem "suja" o canvas, e aí o navegador recusa exportar o
 * PNG — o erro só aparece no fim, na hora de salvar.
 *
 * O `image.tmdb.org` NÃO manda o cabeçalho de CORS. Isso deixou de ser suspeita e virou
 * medição, no console do app no ar:
 *   "Access to image at 'https://image.tmdb.org/...' has been blocked by CORS policy:
 *    No 'Access-Control-Allow-Origin' header is present on the requested resource."
 *
 * Por isso a ordem muda conforme a origem:
 *   - TMDB: vai DIRETO para a ponte (functions/imagemProxy.js). Tentar antes era gastar duas
 *     viagens de rede que já se sabe que vão falhar, por imagem, em todo cartão.
 *   - qualquer outra origem (foto de dublador no Firebase, por exemplo): tenta direto, que é
 *     de graça e aproveita o cache do navegador, e só cai na ponte se precisar.
 * Em último caso, desiste daquela imagem: o cartão sai sem a cena, com a cor e o texto.
 */
import { DOMINIO } from '@/utils/dominio'
import { TAMANHOS, quebrarEmLinhas, textoDaMedia } from '@/utils/cartaoCompartilhar'
import { caminhoPelaPonte } from '@/utils/imagemPonte'

// "Archivo Variable": a fonte do app (main.js, @fontsource-variable/archivo), com o 800 de verdade
export const FONTE_TITULO = '"Archivo Black", "Archivo Variable", "Archivo", system-ui, sans-serif'
export const FONTE_UI = '"Archivo Variable", "Archivo", system-ui, sans-serif'

/* ─── carregar imagem sem sujar o canvas ──────────────────────────────────── */

function porTag(url) {
  return new Promise((ok, falhou) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => ok(img)
    img.onerror = () => falhou(new Error('imagem recusou o cross-origin'))
    img.src = url
  })
}

async function porFetch(url, cache = 'default') {
  const resposta = await fetch(url, { mode: 'cors', cache })
  if (!resposta.ok) throw new Error(`imagem ${resposta.status}`)
  const blob = await resposta.blob()
  if (typeof createImageBitmap === 'function') return createImageBitmap(blob)
  const objeto = URL.createObjectURL(blob)
  try { return await porTag(objeto) } finally { URL.revokeObjectURL(objeto) }
}

/*
 * A mesma imagem, pela nossa origem (ver firebase.json e functions/imagemProxy.js). Vale para as
 * três origens de foto do app, que não mandam CORS para o canvas: o TMDB, a Dublagem Wiki e o
 * Storage do projeto (as fotos enviadas pelo admin). Qualquer outro endereço devolve null e vai direto.
 * A regra fica em utils/imagemPonte.js (com teste).
 */
export const urlPelaPonte = (url) => (typeof window === 'undefined' ? null : caminhoPelaPonte(url, window.location.origin))

/* null quando não dá — quem desenha trata a ausência, não quebra */
export async function carregarImagem(url) {
  if (!url) return null
  const ponte = urlPelaPonte(url)

  /*
   * TMDB: a ponte é o único caminho que funciona, então é por onde se começa.
   *
   * Duas tentativas, e a segunda existe por um motivo concreto: num deploy em que o hosting
   * sobe antes da função, a ponte responde 404 — e o navegador GUARDA esse 404. Aí a imagem
   * continuaria falhando mesmo depois de a função existir, até o cache vencer. A segunda
   * tentativa usa `cache: 'reload'`, que ignora o que está guardado e pergunta de novo.
   */
  if (ponte) {
    try { return await porTag(ponte) } catch { /* talvez seja um 404 guardado */ }
    try { return await porFetch(ponte, 'reload') } catch { /* ponte fora do ar mesmo */ }
  }

  try { return await porTag(url) } catch { /* tenta o próximo */ }
  try { return await porFetch(url) } catch { return null }
}

/* ─── peças de desenho ────────────────────────────────────────────────────── */

export const retanguloArredondado = (ctx, x, y, l, a, r) => {
  ctx.beginPath()
  ctx.roundRect(x, y, l, a, r)
}

/* desenha a imagem preenchendo a área, cortando o excesso (como object-fit: cover) */
export function desenharCobrindo(ctx, img, x, y, l, a) {
  const escala = Math.max(l / img.width, a / img.height)
  const il = img.width * escala
  const ia = img.height * escala
  ctx.drawImage(img, x + (l - il) / 2, y + (a - ia) / 2, il, ia)
}

export function textoComLimite(ctx, texto, x, y, largura, { fonte, cor, maxLinhas = 1, alturaLinha }) {
  ctx.font = fonte
  ctx.fillStyle = cor
  const linhas = quebrarEmLinhas(texto, largura, (t) => ctx.measureText(t).width, maxLinhas)
  linhas.forEach((linha, i) => ctx.fillText(linha, x, y + i * alturaLinha))
  return linhas.length * alturaLinha
}

export function etiqueta(ctx, texto, x, y, { fundo, cor, fonte, altura = 56, raio = 28, respiro = 28 }) {
  ctx.font = fonte
  const largura = ctx.measureText(texto).width + respiro * 2
  ctx.fillStyle = fundo
  retanguloArredondado(ctx, x, y, largura, altura, raio)
  ctx.fill()
  ctx.fillStyle = cor
  ctx.textBaseline = 'middle'
  ctx.fillText(texto, x + respiro, y + altura / 2 + 1)
  ctx.textBaseline = 'alphabetic'
  return largura
}

/* ─── o cartão ────────────────────────────────────────────────────────────── */

/*
 * `dados` vem de dadosDoEpisodio(), dadosDoFilme(), dadosDaTemporada() ou dadosDaSerie() — o
 * desenho não sabe de qual deles, só recebe selo/linha/título e os blocos. `imagens` traz o
 * que já foi carregado:
 * { cena, dublador } — qualquer um pode ser null, e o cartão se ajusta.
 */
export function desenharCartao(ctx, dados, imagens = {}, tamanho = TAMANHOS.cartao) {
  const { largura: L, altura: A } = tamanho
  const cor = dados.cor || '#e9b649'
  const margem = 72
  const interno = L - margem * 2

  // fundo: do escuro do app para a cor escolhida, como o degradê das telas
  const fundo = ctx.createLinearGradient(0, 0, L * 0.4, A)
  fundo.addColorStop(0, '#14100b')
  fundo.addColorStop(1, misturar(cor, '#14100b', 0.78))
  ctx.fillStyle = fundo
  ctx.fillRect(0, 0, L, A)

  let y = margem + 40

  // topo: a marca do app e, do outro lado, de quem é o cartão
  ctx.textBaseline = 'alphabetic'
  const larguraSelo = etiqueta(ctx, 'MUST WATCH', margem, y, {
    fundo: 'rgba(244, 237, 224, 0.1)', cor, fonte: `700 28px ${FONTE_UI}`, altura: 64, raio: 32,
  })
  if (dados.pessoa) {
    ctx.font = `600 30px ${FONTE_UI}`
    ctx.fillStyle = 'rgba(244, 237, 224, 0.75)'
    ctx.textAlign = 'right'
    ctx.fillText(dados.pessoa, L - margem, y + 42)
    ctx.textAlign = 'left'
  }
  y += 64 + 56
  void larguraSelo

  // a cena: 16:9, cantos arredondados, com véu embaixo para o texto respirar
  const alturaCena = Math.round(interno * 9 / 16)
  ctx.save()
  retanguloArredondado(ctx, margem, y, interno, alturaCena, 40)
  ctx.clip()
  if (imagens.cena) {
    desenharCobrindo(ctx, imagens.cena, margem, y, interno, alturaCena)
  } else {
    ctx.fillStyle = 'rgba(244, 237, 224, 0.08)'
    ctx.fillRect(margem, y, interno, alturaCena)
  }
  const veu = ctx.createLinearGradient(0, y + alturaCena * 0.35, 0, y + alturaCena)
  veu.addColorStop(0, 'rgba(10, 8, 5, 0)')
  veu.addColorStop(1, 'rgba(10, 8, 5, 0.92)')
  ctx.fillStyle = veu
  ctx.fillRect(margem, y, interno, alturaCena)
  ctx.restore()

  /*
   * O selo (nome da série, ou gênero do filme) fica no alto, à esquerda da cena: é o que
   * identifica, e no pé ele disputava espaço com o título — que é o que tem de puxar o olho.
   */
  ctx.textAlign = 'left'
  const xTexto = margem + 48
  const larguraTexto = interno - 96
  if (dados.selo) {
    etiqueta(ctx, dados.selo.toLocaleUpperCase('pt-BR'), xTexto, y + 40, {
      fundo: 'rgba(10, 8, 5, 0.78)', cor: '#f4ede0', fonte: `700 28px ${FONTE_UI}`, altura: 62, raio: 31, respiro: 28,
    })
  }

  /*
   * No pé da cena, de BAIXO para cima: título e, acima dele, o código do episódio. A ordem
   * importa porque o título pode ter duas linhas, e só depois de medi-lo dá para saber onde
   * começa a linha de cima — era aqui que o título de duas linhas escapava do quadro.
   */
  const alturaLinhaTitulo = 82
  ctx.font = `800 72px ${FONTE_TITULO}`
  const linhasTitulo = dados.titulo
    ? quebrarEmLinhas(dados.titulo, larguraTexto, (t) => ctx.measureText(t).width, 2)
    : []

  let base = y + alturaCena - 56 // linha de base da ÚLTIMA linha do título
  ctx.fillStyle = '#f4ede0'
  linhasTitulo.forEach((linha, i) => {
    ctx.fillText(linha, xTexto, base - (linhasTitulo.length - 1 - i) * alturaLinhaTitulo)
  })
  // 66: o título tem 72px, então menos que isso faz o código encostar na letra de cima
  base -= (linhasTitulo.length ? (linhasTitulo.length - 1) * alturaLinhaTitulo + 66 : 0)

  if (dados.linha) {
    ctx.font = `800 34px ${FONTE_UI}`
    ctx.fillStyle = cor
    ctx.fillText(dados.linha, xTexto, base)
  }
  y += alturaCena + 32

  /*
   * Dois blocos lado a lado, e cada um aceita uma de duas coisas:
   *   esquerda   a nota do episódio/filme, OU a média das notas dos episódios (temporada, série)
   *   direita    as tags que a pessoa escreveu, OU o progresso (temporada, série)
   * Faltando um dos dois, o outro ocupa a linha inteira; faltando os dois, não há linha.
   */
  const alturaBloco = 208
  const temEsquerda = dados.nota !== null || Boolean(dados.media)
  const temDireita = dados.tags.length > 0 || Boolean(dados.progresso)
  const larguraEsquerda = 324

  if (temEsquerda) {
    const largura = temDireita ? larguraEsquerda : interno
    cartaoInterno(ctx, margem, y, largura, alturaBloco)
    const x = margem + 44
    if (dados.nota !== null) {
      rotulo(ctx, 'MINHA NOTA', x, y + 60)
      notaGrande(ctx, String(dados.nota), x, y + 164, 96, 34)
    } else {
      // "DE 12 EPISÓDIOS" e não "12 EPISÓDIOS AVALIADOS": a frase longa estourava o bloco
      rotulo(ctx, 'MINHA MÉDIA', x, y + 56)
      // o número sobe 6px: a vírgula de "8,2" desce abaixo da linha e encostava no rótulo
      notaGrande(ctx, textoDaMedia(dados.media.media), x, y + 144, 82, 30)
      rotulo(ctx, `DE ${dados.media.quantos} ${dados.media.quantos === 1 ? 'EPISÓDIO' : 'EPISÓDIOS'}`, x, y + 190, 22)
    }
  }

  if (temDireita) {
    const x = temEsquerda ? margem + larguraEsquerda + 24 : margem
    const largura = temEsquerda ? interno - larguraEsquerda - 24 : interno
    cartaoInterno(ctx, x, y, largura, alturaBloco)
    if (dados.tags.length) {
      rotulo(ctx, 'O QUE EU ACHEI', x + 44, y + 60)
      let tx = x + 44
      for (const tag of dados.tags) {
        const l = etiqueta(ctx, tag, tx, y + 102, {
          fundo: `${corComAlfa(cor, 0.16)}`, cor, fonte: `700 30px ${FONTE_UI}`, altura: 66, raio: 33, respiro: 28,
        })
        tx += l + 16
        if (tx > x + largura - 60) break
      }
    } else {
      const interior = largura - 88
      rotulo(ctx, 'MEU PROGRESSO', x + 44, y + 60)
      // à direita do rótulo, a mesma leitura da barra do app: "Em dia" ou a porcentagem
      ctx.font = `800 26px ${FONTE_UI}`
      ctx.fillStyle = cor
      ctx.textAlign = 'right'
      ctx.fillText(dados.progresso.completo ? 'EM DIA' : `${dados.progresso.pct}%`, x + 44 + interior, y + 60)
      ctx.textAlign = 'left'
      textoComLimite(ctx, dados.progresso.texto, x + 44, y + 126, interior, {
        fonte: `800 46px ${FONTE_TITULO}`, cor: '#f4ede0', maxLinhas: 1, alturaLinha: 50,
      })
      barra(ctx, x + 44, y + 154, interior, dados.progresso.pct, cor)
    }
  }
  if (temEsquerda || temDireita) y += alturaBloco + 32

  // a carta da casa: o dublador
  if (dados.dublador) {
    const alturaDub = 192
    cartaoInterno(ctx, margem, y, interno, alturaDub)
    const foto = imagens.dublador
    const raioFoto = 58
    const cxFoto = margem + 44 + raioFoto
    const cyFoto = y + alturaDub / 2
    ctx.save()
    ctx.beginPath()
    ctx.arc(cxFoto, cyFoto, raioFoto, 0, Math.PI * 2)
    ctx.clip()
    if (foto) desenharCobrindo(ctx, foto, cxFoto - raioFoto, cyFoto - raioFoto, raioFoto * 2, raioFoto * 2)
    else { ctx.fillStyle = 'rgba(244, 237, 224, 0.12)'; ctx.fillRect(cxFoto - raioFoto, cyFoto - raioFoto, raioFoto * 2, raioFoto * 2) }
    ctx.restore()
    ctx.strokeStyle = cor
    ctx.lineWidth = 4
    ctx.beginPath()
    ctx.arc(cxFoto, cyFoto, raioFoto, 0, Math.PI * 2)
    ctx.stroke()

    const tx = cxFoto + raioFoto + 36
    rotulo(ctx, dados.dublador.personagem ? `COM A VOZ DE · ${dados.dublador.personagem.toLocaleUpperCase('pt-BR')}` : 'COM A VOZ DE', tx, cyFoto - 22)
    textoComLimite(ctx, dados.dublador.nome, tx, cyFoto + 34, interno - (tx - margem) - 44, {
      fonte: `800 44px ${FONTE_TITULO}`, cor: '#f4ede0', maxLinhas: 1, alturaLinha: 48,
    })
    y += alturaDub + 32
  }

  // rodapé, logo abaixo do último bloco (a altura do cartão acompanha o conteúdo)
  ctx.font = `600 28px ${FONTE_UI}`
  ctx.fillStyle = 'rgba(244, 237, 224, 0.45)'
  ctx.fillText(`Dublagem brasileira, episódio a episódio · ${DOMINIO}`, margem, y + 52)

  return y + 52 + margem // a altura que o conteúdo pediu
}

/*
 * A altura que o cartão deve ter: a do conteúdo, presa entre o quadrado e o 4:5.
 *
 * Fixar 4:5 deixava um buraco embaixo quando o episódio não tem nota, nem tags, nem dublador
 * — e é justamente o cartão mais comum de quem acabou de instalar o app. Entre 1:1 e 4:5 toda
 * altura é aceita inteira no feed e entra centralizada no story, então dá para seguir o
 * conteúdo sem perder nenhum dos dois lugares.
 */
export function alturaDoCartao(conteudo, largura) {
  const minimo = largura // 1:1
  const maximo = Math.round(largura * 5 / 4) // 4:5
  return Math.round(Math.min(maximo, Math.max(minimo, conteudo)))
}

export function cartaoInterno(ctx, x, y, l, a) {
  ctx.fillStyle = 'rgba(244, 237, 224, 0.06)'
  retanguloArredondado(ctx, x, y, l, a, 32)
  ctx.fill()
  ctx.strokeStyle = 'rgba(244, 237, 224, 0.1)'
  ctx.lineWidth = 2
  ctx.stroke()
}

/* o número grande com o "/10" discreto ao lado — serve para a nota e para a média */
function notaGrande(ctx, texto, x, y, tamanho, tamanhoDe10) {
  ctx.font = `800 ${tamanho}px ${FONTE_TITULO}`
  ctx.fillStyle = '#f4ede0'
  ctx.fillText(texto, x, y)
  const largura = ctx.measureText(texto).width
  ctx.font = `700 ${tamanhoDe10}px ${FONTE_UI}`
  ctx.fillStyle = 'rgba(244, 237, 224, 0.5)'
  ctx.fillText('/10', x + largura + 10, y)
}

/* a barra de progresso da tela, do mesmo jeito: trilho fraco e preenchimento na cor da pessoa */
function barra(ctx, x, y, largura, pct, cor) {
  const altura = 14
  ctx.fillStyle = 'rgba(244, 237, 224, 0.14)'
  retanguloArredondado(ctx, x, y, largura, altura, altura / 2)
  ctx.fill()
  const cheio = Math.round((largura * Math.max(0, Math.min(100, pct))) / 100)
  if (cheio < 2) return
  ctx.fillStyle = cor
  retanguloArredondado(ctx, x, y, cheio, altura, altura / 2)
  ctx.fill()
}

export function rotulo(ctx, texto, x, y, tamanho = 24) {
  ctx.font = `700 ${tamanho}px ${FONTE_UI}`
  ctx.fillStyle = 'rgba(244, 237, 224, 0.5)'
  ctx.fillText(texto, x, y)
}

/* ─── cores ───────────────────────────────────────────────────────────────── */

const paraRgb = (cor) => {
  const hex = String(cor || '').trim()
  const m = /^#?([0-9a-f]{6})$/i.exec(hex)
  if (m) return [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16))
  const rgb = /rgba?\(([^)]+)\)/i.exec(hex)
  if (rgb) return rgb[1].split(',').slice(0, 3).map((n) => Number(n.trim()) || 0)
  return [233, 182, 73]
}
export const corComAlfa = (cor, alfa) => `rgba(${paraRgb(cor).join(', ')}, ${alfa})`
export function misturar(a, b, peso) {
  const [ar, ag, ab] = paraRgb(a)
  const [br, bg, bb] = paraRgb(b)
  const m = (x, y) => Math.round(x * (1 - peso) + y * peso)
  return `rgb(${m(ar, br)}, ${m(ag, bg)}, ${m(ab, bb)})`
}

/* ─── a função que a tela usa ─────────────────────────────────────────────── */

/* deixa o navegador pintar antes de voltar (dois quadros: o primeiro só agenda o desenho) */
export const proximoQuadro = () => new Promise((ok) => {
  if (typeof requestAnimationFrame !== 'function') { setTimeout(ok, 0); return }
  requestAnimationFrame(() => requestAnimationFrame(ok))
})

/* sem esperar as fontes o canvas desenha com a do sistema e o cartão sai com outra cara */
export async function esperarFontes() {
  if (!document.fonts?.ready) return
  try {
    await Promise.all([
      document.fonts.load(`800 76px ${FONTE_TITULO}`),
      document.fonts.load(`700 28px ${FONTE_UI}`),
    ])
  } catch { /* sem a fonte certa o cartão ainda sai */ }
}

/*
 * Desenha em duas passadas — a primeira só mede a altura que o conteúdo pede, a segunda no
 * tamanho certo (entre 1:1 e 4:5) — e devolve o PNG { blob, url }.
 */
export async function desenharEmPng(desenhar, tamanho = TAMANHOS.cartao) {
  const regua = document.createElement('canvas')
  regua.width = tamanho.largura
  regua.height = tamanho.altura
  const conteudo = desenhar(regua.getContext('2d'), tamanho)

  const canvas = document.createElement('canvas')
  canvas.width = tamanho.largura
  canvas.height = alturaDoCartao(conteudo, tamanho.largura)
  desenhar(canvas.getContext('2d'), { largura: canvas.width, altura: canvas.height })

  const blob = await new Promise((ok) => canvas.toBlob(ok, 'image/png'))
  if (!blob) throw new Error('não foi possível gerar a imagem')
  return { blob, url: URL.createObjectURL(blob) }
}

/* um desenho de tamanho fixo (story, feed, quadrado), numa passada só → { blob, url } */
export async function desenharEmPngNoTamanho(desenhar, tamanho) {
  const canvas = document.createElement('canvas')
  canvas.width = tamanho.largura
  canvas.height = tamanho.altura
  desenhar(canvas.getContext('2d'), tamanho)
  const blob = await new Promise((ok) => canvas.toBlob(ok, 'image/png'))
  if (!blob) throw new Error('não foi possível gerar a imagem')
  return { blob, url: URL.createObjectURL(blob) }
}

/*
 * Monta o cartão e devolve { blob, url }. As fontes são esperadas antes de desenhar: sem
 * isso o canvas desenha com a fonte do sistema e o cartão sai com outra cara.
 */
export async function gerarCartao(dados, {
  cenaUrl = null, dubladorUrl = null, tamanho = TAMANHOS.cartao, aoAndar = null,
} = {}) {
  /* a tela acompanha em que passo está; um aviso que falhe não pode derrubar a geração */
  const andar = (etapa) => { try { aoAndar?.(etapa) } catch { /* só um aviso */ } }

  andar('imagens')
  const [cena, dublador] = await Promise.all([carregarImagem(cenaUrl), carregarImagem(dubladorUrl)])

  andar('fontes')
  await esperarFontes()

  /*
   * Daqui em diante é tudo síncrono e trava a tela: sem esperar um quadro, o aviso de
   * "montando a imagem" nunca chegaria a ser pintado. Um quadro custa ~16ms.
   */
  andar('desenho')
  await proximoQuadro()

  /*
   * Duas passadas: a primeira só para saber de quanta altura este cartão precisa (desenhar
   * é a maneira mais confiável de medir, porque o texto quebra conforme a fonte de verdade),
   * e a segunda no tamanho certo. Custa alguns milissegundos e evita cartão com buraco.
   */
  const png = await desenharEmPng((ctx, t) => desenharCartao(ctx, dados, { cena, dublador }, t), tamanho)
  return { ...png, semCena: Boolean(cenaUrl) && !cena }
}
