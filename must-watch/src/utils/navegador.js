/*
 * Qual aparelho e qual navegador abriu o app, pelo user agent. Serve para mostrar o passo a passo
 * certo de instalar (utils/instalacao.js → passosParaInstalar). Só regra, sem rede.
 * Testes em tests/navegador.test.mjs.
 *
 * O que mais trava a instalação é abrir o link de dentro de outro app (Instagram, WhatsApp...):
 * esses navegadores embutidos não instalam nada, então `app` diz qual é, para pedir que a
 * pessoa abra no navegador de verdade.
 */

/* apps com navegador embutido: [id, nome mostrado, como aparece no user agent] */
const APPS = [
  ['instagram', 'Instagram', /Instagram/i],
  ['facebook', 'Facebook', /FBAN|FBAV|FB_IAB|FBIOS/],
  ['threads', 'Threads', /Barcelona/],
  ['tiktok', 'TikTok', /musical_ly|BytedanceWebview|TikTok/i],
  ['whatsapp', 'WhatsApp', /WhatsApp/i],
  ['telegram', 'Telegram', /Telegram/i],
  ['linkedin', 'LinkedIn', /LinkedInApp/i],
  ['snapchat', 'Snapchat', /Snapchat/i],
  ['twitter', 'X', /Twitter/i],
]

export const NOMES_NAVEGADOR = {
  safari: 'Safari', chrome: 'Chrome', samsung: 'Samsung Internet', firefox: 'Firefox',
  opera: 'Opera', edge: 'Edge', xiaomi: 'Navegador Mi', outro: 'outro navegador',
}

function navegadorNoIOS(ua) {
  if (/CriOS/.test(ua)) return 'chrome'
  if (/FxiOS/.test(ua)) return 'firefox'
  if (/EdgiOS/.test(ua)) return 'edge'
  if (/OPiOS|OPT\//.test(ua)) return 'opera'
  return /Version\/[\d.]+.*Safari\//.test(ua) ? 'safari' : 'outro'
}

function navegadorNoResto(ua) {
  if (/SamsungBrowser/.test(ua)) return 'samsung'
  if (/MiuiBrowser|XiaoMi/i.test(ua)) return 'xiaomi'
  if (/Firefox\//.test(ua)) return 'firefox'
  if (/OPR\/|Opera/.test(ua)) return 'opera'
  if (/Edg(A|iOS)?\//.test(ua)) return 'edge'
  if (/Chrome\//.test(ua)) return 'chrome'
  if (/Version\/[\d.]+.*Safari\//.test(ua)) return 'safari'
  return 'outro'
}

/*
 * → { sistema: 'ios' | 'android' | 'outro', navegador, app: { id, nome } | null, versaoSafari }
 * plataforma/toques: o iPad se apresenta como Mac ("MacIntel" com tela de toque).
 * versaoSafari: o "Version/26" do Safari (o iOS 26 congelou a versão do sistema no user agent).
 */
export function lerNavegador(ua = '', { plataforma = '', toques = 0 } = {}) {
  const texto = String(ua || '')
  const ios = /iPhone|iPad|iPod/i.test(texto) || (plataforma === 'MacIntel' && toques > 1)
  const android = !ios && /Android/i.test(texto)
  const sistema = ios ? 'ios' : android ? 'android' : 'outro'

  const achado = APPS.find(([, , re]) => re.test(texto))
  let app = achado ? { id: achado[0], nome: achado[1] } : null
  // embutido sem nome conhecido: WebView do Android ("; wv)") ou, no iPhone, sem o "Safari/" no fim
  if (!app && android && /; wv\)/.test(texto)) app = { id: 'outro', nome: '' }
  if (!app && ios && texto && !/Safari\//.test(texto)) app = { id: 'outro', nome: '' }

  const navegador = ios ? navegadorNoIOS(texto) : navegadorNoResto(texto)
  const versaoSafari = navegador === 'safari' ? Number(texto.match(/Version\/(\d+)/)?.[1]) || 0 : 0
  return { sistema, navegador, app, versaoSafari }
}

/* "iPhone · Safari", "Android · dentro do Instagram" */
export function descricaoDoAparelho({ sistema, navegador, app } = {}) {
  const aparelho = sistema === 'ios' ? 'iPhone ou iPad' : sistema === 'android' ? 'Android' : 'Computador'
  if (app) return `${aparelho} · dentro ${app.nome ? `do ${app.nome}` : 'de outro app'}`
  return `${aparelho} · ${NOMES_NAVEGADOR[navegador] || NOMES_NAVEGADOR.outro}`
}

/*
 * Abrir um endereço direto no Chrome a partir de um app do Android (Instagram, WhatsApp...).
 * Sem o Chrome instalado, o próprio Android cai no browser_fallback_url.
 */
export function linkChromeAndroid(endereco) {
  const url = new URL(endereco)
  const caminho = `${url.host}${url.pathname}${url.search}`
  return `intent://${caminho}#Intent;scheme=${url.protocol.replace(':', '')};package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(url.href)};end`
}
