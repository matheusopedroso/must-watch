/*
 * Amostras de voz do dublador (página da pessoa → "Ouvir", components/pessoa/ModalAmostrasVoz.vue):
 * trechos de vídeos do YouTube (vídeo de voz, entrevista, cena dublada), tocados no player
 * embutido do YouTube (domínio sem cookies). Nada de áudio guardado no app.
 *   pessoas/{id}.amostras → [{ v: código do vídeo, i: início (s), f: fim (s) | null, t: legenda }]
 * Quem grava é o servidor (functions/amostrasVoz.js), para o admin e o editor: o editor só soma
 * (soSomou), o admin também tira. A mesma regra no app e no servidor (paraServidor.js).
 * Só regra; testes em tests/amostras-voz.test.mjs.
 */
import { idDoVideoYoutube, miniaturaYoutube } from './youtube'

export const MAX_AMOSTRAS = 10
export const MAX_DURACAO = 300 // um trecho, não o vídeo inteiro: até 5 minutos
const MAX_INICIO = 6 * 3600
const MAX_LEGENDA = 80

/* "1:30", "01:02:03", "90", "90s", "1m30s", "1h2m" → segundos; null se não der */
export function segundosDe(texto) {
  const valor = String(texto ?? '').trim().toLowerCase()
  if (!valor) return null
  if (/^\d+(:\d{1,2}){1,2}$/.test(valor)) return valor.split(':').reduce((total, parte) => total * 60 + Number(parte), 0)
  const m = valor.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/)
  if (!m || !(m[1] || m[2] || m[3])) return null
  return Number(m[1] || 0) * 3600 + Number(m[2] || 0) * 60 + Number(m[3] || 0)
}

/* o "t=" (ou "start=") do link colado → segundos; null sem */
export function inicioDoLink(texto) {
  try {
    const valor = String(texto || '').trim()
    const url = new URL(/^https?:\/\//i.test(valor) ? valor : `https://${valor}`)
    const t = url.searchParams.get('t') || url.searchParams.get('start')
    return t ? segundosDe(t) : null
  } catch {
    return null
  }
}

const inteiro = (n) => (Number.isFinite(Number(n)) ? Math.floor(Number(n)) : null)

/* uma amostra no formato gravado, ou null (vídeo inválido) */
export function limparAmostra(a = {}) {
  const v = idDoVideoYoutube(a?.v)
  if (!v) return null
  const i = Math.min(Math.max(inteiro(a.i) ?? 0, 0), MAX_INICIO)
  const fim = inteiro(a.f)
  const f = fim !== null && fim > i && fim - i <= MAX_DURACAO ? fim : null
  const t = typeof a.t === 'string' ? a.t.trim().replace(/\s+/g, ' ').slice(0, MAX_LEGENDA) : ''
  return { v, i, f, t }
}

export const chaveDaAmostra = (a) => `${a?.v}|${a?.i}`

/* a lista gravada: sem repetir (mesmo vídeo e mesmo início) e no máximo MAX_AMOSTRAS */
export function limparAmostras(lista) {
  const vistas = new Set()
  const saida = []
  for (const bruta of Array.isArray(lista) ? lista : []) {
    const a = limparAmostra(bruta)
    if (!a || vistas.has(chaveDaAmostra(a))) continue
    vistas.add(chaveDaAmostra(a))
    saida.push(a)
  }
  return saida.slice(0, MAX_AMOSTRAS)
}

/* o editor só soma: toda amostra que já estava continua na lista nova (a legenda pode mudar) */
export function soSomou(antes = [], depois = []) {
  const ficam = new Set(limparAmostras(depois).map(chaveDaAmostra))
  return limparAmostras(antes).every((a) => ficam.has(chaveDaAmostra(a)))
}

/* o formulário do modal → amostra (o início do link vale quando o campo fica vazio) */
export function amostraDoFormulario({ link = '', inicio = '', fim = '', legenda = '' } = {}) {
  return limparAmostra({
    v: idDoVideoYoutube(link),
    i: String(inicio).trim() ? segundosDe(inicio) : (inicioDoLink(link) ?? 0),
    f: String(fim).trim() ? segundosDe(fim) : null,
    t: legenda,
  })
}

/* 75 → "1:15"; 3725 → "1:02:05" */
export function formatarTempo(segundos) {
  const s = Math.max(0, Math.floor(Number(segundos) || 0))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const resto = String(s % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${resto}` : `${m}:${resto}`
}

export const trechoDaAmostra = (a) => (a?.f ? `${formatarTempo(a.i)} – ${formatarTempo(a.f)}` : `a partir de ${formatarTempo(a?.i)}`)

export const capaDaAmostra = (a) => miniaturaYoutube(a?.v)

/* o player embutido, já no trecho (domínio sem cookies, como o trailer) */
export const urlDoPlayer = (a) => `https://www.youtube-nocookie.com/embed/${a.v}?start=${a.i}${a.f ? `&end=${a.f}` : ''}&autoplay=1&rel=0&modestbranding=1&playsinline=1`
