/*
 * As peças dos cartões de imagem (compartilhar um título: services/cartaoTitulo.js; o dublador:
 * services/cartaoDublador.js; Retrospectiva e Divulgação): carregar imagem sem sujar o canvas,
 * texto que cabe, etiquetas, o fundo com a cena inteira, o pôster, a marca no rodapé e o PNG.
 * Tudo no navegador: nenhuma função, nenhuma leitura, nenhuma gravação — as imagens já estão no
 * cache do app e a composição é local. Gerar no servidor seria o caminho caro para o mesmo resultado.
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
import { TAMANHOS, quebrarEmLinhas } from '@/utils/cartaoCompartilhar'
import { caminhoPelaPonte, urlCompletaDoTmdb } from '@/utils/imagemPonte'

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
export async function carregarImagem(endereco) {
  if (!endereco) return null
  // o caminho curto do TMDB ("/abc.jpg", como os índices guardam) vira o endereço completo
  const url = urlCompletaDoTmdb(endereco)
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

/* ─── o fundo com a cena inteira (como o topo da página do título) ────────── */

export const CREME = '#f4ede0'
const ESCURO = '#0d0a07'

/*
 * A cor do fundo sai da própria cena: a média dela, escurecida — o cartão fica "da cor do
 * filme", como no topo da página. A imagem vem pela ponte (CORS liberado), então dá para ler
 * os pixels; se o navegador recusar, fica a cor de destaque da pessoa, escurecida.
 */
export function corDoFundo(img, reserva = '#e9b649') {
  if (img) {
    try {
      const c = document.createElement('canvas')
      c.width = 16
      c.height = 16
      const cx = c.getContext('2d', { willReadFrequently: true })
      // só a metade de baixo: é ela que encosta no fundo
      cx.drawImage(img, 0, img.height / 2, img.width, img.height / 2, 0, 0, 16, 16)
      const px = cx.getImageData(0, 0, 16, 16).data
      let r = 0; let g = 0; let b = 0; let n = 0
      for (let i = 0; i < px.length; i += 4) {
        // pixels quase pretos ou quase brancos não dizem a cor da cena
        const soma = px[i] + px[i + 1] + px[i + 2]
        if (soma < 40 || soma > 720) continue
        r += px[i]; g += px[i + 1]; b += px[i + 2]; n++
      }
      if (n) return tomEscuro(r / n, g / n, b / n)
    } catch { /* canvas sujo: fica a reserva */ }
  }
  return misturar(reserva, ESCURO, 0.82)
}

/*
 * A média da cena vira um tom escuro e com cor (o "vinho" do muvy): o mesmo matiz, saturação
 * um pouco mais forte e luz baixa fixa — cena acinzentada não vira fundo cinza, e cena clara
 * não deixa o texto creme sem contraste.
 */
function tomEscuro(r, g, b) {
  const [h, sat] = paraHsl(r, g, b)
  const s2 = Math.min(0.6, sat * 1.5 + 0.08)
  // em rgb(): corComAlfa (o véu) só entende rgb e hex
  const l = 0.13
  const q = l < 0.5 ? l * (1 + s2) : l + s2 - l * s2
  const p = 2 * l - q
  const canal = (t) => {
    const x = t < 0 ? t + 1 : t > 1 ? t - 1 : t
    const v = x < 1 / 6 ? p + (q - p) * 6 * x : x < 1 / 2 ? q : x < 2 / 3 ? p + (q - p) * (2 / 3 - x) * 6 : p
    return Math.round(v * 255)
  }
  return `rgb(${canal(h + 1 / 3)}, ${canal(h)}, ${canal(h - 1 / 3)})`
}
function paraHsl(r, g, b) {
  const [R, G, B] = [r / 255, g / 255, b / 255]
  const max = Math.max(R, G, B)
  const min = Math.min(R, G, B)
  const l = (max + min) / 2
  if (max === min) return [0, 0, l]
  const d = max - min
  const sat = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  const h = max === R ? (G - B) / d + (G < B ? 6 : 0) : max === G ? (B - R) / d + 2 : (R - G) / d + 4
  return [h / 6, sat, l]
}

/*
 * O cartão todo na cor do fundo e a cena ocupando a largura inteira em cima, sumindo no fundo
 * (o mesmo véu do topo da página do título). `altura`: até onde a cena vai.
 */
export function fundoComCena(ctx, img, L, A, altura, base) {
  ctx.fillStyle = base
  ctx.fillRect(0, 0, L, A)
  if (!img) return
  ctx.save()
  ctx.beginPath()
  ctx.rect(0, 0, L, altura)
  ctx.clip() // a imagem mais alta que a área (o mosaico) não vaza para baixo do véu
  desenharCobrindo(ctx, img, 0, 0, L, altura)
  ctx.restore()
  const veu = ctx.createLinearGradient(0, altura * 0.3, 0, altura)
  veu.addColorStop(0, corComAlfa(base, 0))
  veu.addColorStop(0.65, corComAlfa(base, 0.78))
  veu.addColorStop(1, corComAlfa(base, 1))
  ctx.fillStyle = veu
  ctx.fillRect(0, 0, L, altura + 2)
  // um véu leve no alto, para a cena clara não brigar com nada
  const topo = ctx.createLinearGradient(0, 0, 0, 220)
  topo.addColorStop(0, 'rgba(0, 0, 0, 0.35)')
  topo.addColorStop(1, 'rgba(0, 0, 0, 0)')
  ctx.fillStyle = topo
  ctx.fillRect(0, 0, L, 220)
}

/* o pôster (ou a foto) com cantos arredondados, sombra e um fio claro na borda */
export function imagemComMoldura(ctx, img, x, y, l, a, raio = 28) {
  ctx.save()
  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)'
  ctx.shadowBlur = 56
  ctx.shadowOffsetY = 20
  ctx.fillStyle = 'rgba(244, 237, 224, 0.08)'
  retanguloArredondado(ctx, x, y, l, a, raio)
  ctx.fill()
  ctx.restore()
  if (img) {
    ctx.save()
    retanguloArredondado(ctx, x, y, l, a, raio)
    ctx.clip()
    desenharCobrindo(ctx, img, x, y, l, a)
    ctx.restore()
  }
  ctx.strokeStyle = 'rgba(244, 237, 224, 0.16)'
  ctx.lineWidth = 2
  retanguloArredondado(ctx, x, y, l, a, raio)
  ctx.stroke()
}

/* a estrela da nota (desenhada: a fonte do app não tem o ★) */
export function estrela(ctx, cx, cy, raio, cor) {
  ctx.beginPath()
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? raio * 0.45 : raio
    const ang = -Math.PI / 2 + (i * Math.PI) / 5
    ctx[i ? 'lineTo' : 'moveTo'](cx + r * Math.cos(ang), cy + r * Math.sin(ang))
  }
  ctx.closePath()
  ctx.fillStyle = cor
  ctx.fill()
}

/*
 * Para os cartões sem uma cena (dublador, Retrospectiva): um mosaico inclinado dos pôsteres,
 * numa tela à parte, que entra no lugar da cena (fundoComCena e corDoFundo aceitam a tela).
 * null sem pôster nenhum.
 */
export function mosaicoDePosteres(imagens = [], largura = 1080, altura = 720) {
  const posteres = imagens.filter(Boolean)
  if (!posteres.length || typeof document === 'undefined') return null
  const tela = document.createElement('canvas')
  tela.width = largura
  tela.height = altura
  const c = tela.getContext('2d')
  c.fillStyle = '#000'
  c.fillRect(0, 0, largura, altura)
  const l = 220
  const a = 330
  const espaco = 20
  c.translate(largura / 2, altura / 2)
  c.rotate((-8 * Math.PI) / 180)
  const colunas = Math.ceil((largura * 1.4) / (l + espaco)) + 1
  const linhas = Math.ceil((altura * 1.4) / (a + espaco)) + 1
  let i = 0
  for (let lin = 0; lin < linhas; lin++) {
    for (let col = 0; col < colunas; col++) {
      // linhas alternadas deslocadas: parece parede de cartazes, não planilha
      const x = -((colunas * (l + espaco)) / 2) + col * (l + espaco) + (lin % 2 ? (l + espaco) / 2 : 0)
      const y = -((linhas * (a + espaco)) / 2) + lin * (a + espaco)
      c.save()
      retanguloArredondado(c, x, y, l, a, 18)
      c.clip()
      desenharCobrindo(c, posteres[i++ % posteres.length], x, y, l, a)
      c.restore()
    }
  }
  // apagado: é fundo, o texto passa por cima (blur no canvas não existe no Safari)
  c.setTransform(1, 0, 0, 1, 0, 0)
  c.fillStyle = 'rgba(0, 0, 0, 0.5)'
  c.fillRect(0, 0, largura, altura)
  return tela
}

/*
 * Conteúdo ancorado embaixo: desenhar(folga) desenha com a cena `folga` px mais alta e devolve a
 * altura que usou. Sobrando altura no cartão (ele nunca é menor que o quadrado), desenha de novo
 * com a sobra — a cena cresce e não fica buraco embaixo. Devolve a altura que o CONTEÚDO pede.
 */
export function ancorarEmbaixo(alturaDoCartao, desenhar) {
  const conteudo = desenhar(0)
  const folga = Math.max(0, alturaDoCartao - conteudo)
  return folga > 0 ? desenhar(folga) - folga : conteudo
}

/* foto redonda com o aro na cor; sem foto, um círculo vazio */
export function fotoRedonda(ctx, img, cx, cy, raio, cor, aro = 4) {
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

/*
 * O bloco de uma voz: a foto redonda com o aro na cor, o rótulo pequeno, o nome e (opcional) uma
 * linha embaixo — "COM A VOZ DE · WALTER WHITE / Marco Ribeiro", "A VOZ QUE MAIS ME ACOMPANHOU".
 * Devolve a altura.
 */
export function blocoDaVoz(ctx, { img, rotulo: titulo, nome, texto = '' }, x, y, largura, cor) {
  const altura = 168
  cartaoInterno(ctx, x, y, largura, altura)
  const raio = 52
  const cx = x + 40 + raio
  const cy = y + altura / 2
  fotoRedonda(ctx, img, cx, cy, raio, cor)
  const tx = cx + raio + 32
  const livre = largura - (tx - x) - 40
  const sobe = texto ? 18 : 0
  textoComLimite(ctx, titulo, tx, cy - 18 - sobe, livre, { fonte: `700 22px ${FONTE_UI}`, cor: 'rgba(244, 237, 224, 0.55)', maxLinhas: 1, alturaLinha: 26 })
  textoComLimite(ctx, nome, tx, cy + 36 - sobe, livre, { fonte: `800 44px ${FONTE_TITULO}`, cor: CREME, maxLinhas: 1, alturaLinha: 48 })
  if (texto) textoComLimite(ctx, texto, tx, cy + 76 - sobe, livre, { fonte: `600 26px ${FONTE_UI}`, cor: 'rgba(244, 237, 224, 0.65)', maxLinhas: 1, alturaLinha: 30 })
  return altura
}

/* números lado a lado ("812 / TÍTULOS DUBLADOS"), em quadros iguais. Devolve a altura. */
export function numerosLadoALado(ctx, numeros, x, y, largura) {
  if (!numeros?.length) return 0
  const espaco = 24
  const l = (largura - espaco * (numeros.length - 1)) / numeros.length
  const altura = 152
  numeros.forEach((n, i) => {
    const nx = x + i * (l + espaco)
    cartaoInterno(ctx, nx, y, l, altura)
    textoComLimite(ctx, n.valor, nx + 32, y + 80, l - 64, { fonte: `800 56px ${FONTE_TITULO}`, cor: CREME, maxLinhas: 1, alturaLinha: 60 })
    textoComLimite(ctx, n.rotulo, nx + 32, y + 120, l - 64, { fonte: `700 22px ${FONTE_UI}`, cor: 'rgba(244, 237, 224, 0.55)', maxLinhas: 1, alturaLinha: 26 })
  })
  return altura
}

/* texto em caixa-alta espaçada na cor ("2019 · 2H 12MIN", "VOZ DA DUBLAGEM BRASILEIRA") */
export function linhaEspacada(ctx, texto, x, y, cor, tamanho = 30) {
  ctx.font = `800 ${tamanho}px ${FONTE_UI}`
  ctx.fillStyle = cor
  if ('letterSpacing' in ctx) ctx.letterSpacing = '2px'
  ctx.fillText(String(texto).toLocaleUpperCase('pt-BR'), x, y)
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px'
}

/* título grande com sombra leve (passa por cima da cena, que pode ser clara). Devolve as linhas. */
export function tituloGrande(ctx, texto, x, y, largura, { tamanho = 76, alturaLinha = 82, maxLinhas = 3, desenhar = true } = {}) {
  ctx.font = `800 ${tamanho}px ${FONTE_TITULO}`
  const linhas = quebrarEmLinhas(texto, largura, (t) => ctx.measureText(t).width, maxLinhas)
  if (desenhar) {
    ctx.save()
    ctx.shadowColor = 'rgba(0, 0, 0, 0.45)'
    ctx.shadowBlur = 24
    ctx.fillStyle = CREME
    linhas.forEach((l, i) => ctx.fillText(l, x, y + i * alturaLinha))
    ctx.restore()
  }
  return linhas
}

/* o logo do app (na própria origem: não suja o canvas), 600×261 */
export const LOGO_APP = { url: '/must-watch-logo-600.png', largura: 600, altura: 261 }

/*
 * O rodapé: de quem é o cartão à esquerda e, à direita, o logo e o endereço (como o "muvy").
 * `y`: o alto do rodapé. Devolve a altura usada.
 */
export function rodapeDaMarca(ctx, { L, margem, y, pessoa = null, logo = null, cor = CREME, credito = null }) {
  const alturaLogo = 64
  if (pessoa) {
    ctx.textAlign = 'left'
    ctx.font = `600 24px ${FONTE_UI}`
    ctx.fillStyle = 'rgba(244, 237, 224, 0.55)'
    ctx.fillText('Compartilhado por', margem, y + 26)
    textoComLimite(ctx, pessoa, margem, y + 68, L / 2 - margem, { fonte: `800 36px ${FONTE_TITULO}`, cor: CREME, maxLinhas: 1, alturaLinha: 40 })
  }
  ctx.textAlign = 'right'
  if (logo) {
    const l = Math.round((alturaLogo * LOGO_APP.largura) / LOGO_APP.altura)
    ctx.drawImage(logo, L - margem - l, y - 8, l, alturaLogo)
  } else {
    ctx.font = `800 40px ${FONTE_TITULO}`
    ctx.fillStyle = cor
    ctx.fillText('Must Watch', L - margem, y + 40)
  }
  ctx.font = `600 24px ${FONTE_UI}`
  ctx.fillStyle = 'rgba(244, 237, 224, 0.55)'
  ctx.fillText(DOMINIO, L - margem, y + 84)
  ctx.textAlign = 'left'
  // foto do Commons: o autor e a licença (obrigatório), discreto, embaixo de tudo
  if (credito) {
    textoComLimite(ctx, credito, margem, y + 132, L - margem * 2, { fonte: `600 20px ${FONTE_UI}`, cor: 'rgba(244, 237, 224, 0.4)', maxLinhas: 1, alturaLinha: 24 })
    return 132
  }
  return 84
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
