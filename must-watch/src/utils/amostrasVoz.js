/*
 * Amostras de voz do dublador (página da pessoa → "Ouvir", components/pessoa/ModalAmostrasVoz.vue).
 * Dois tipos na mesma lista (pessoas/{id}.amostras):
 *   ÁUDIO   { c: caminho no Storage, a: link, d: duração (s), t: legenda, w? } — o principal: só a voz.
 *           w = o arquivo de origem na Dublagem Wiki ("Puxar da wiki"): crédito e não puxar duas vezes.
 *           O app corta o trecho no navegador e guarda só o áudio, em mp3 (services/audioAmostra.js):
 *           amostras/{pessoa}/{código}.mp3, até MAX_DURACAO_AUDIO s (~180 KB a cada 30 s).
 *   YOUTUBE { v: código do vídeo, i: início (s), f: fim (s) | null, t: legenda } — toca no player do
 *           YouTube (domínio sem cookies), com o vídeo: o YouTube não deixa esconder a imagem.
 * Quem grava é o servidor (functions/amostrasVoz.js), para o admin e o editor: o editor só soma
 * (soSomou), o admin também tira (e o áudio sai do Storage junto). A mesma regra no app e no
 * servidor (paraServidor.js). Só regra; testes em tests/amostras-voz.test.mjs.
 */
import { idDoVideoYoutube, miniaturaYoutube } from './youtube'

export const MAX_AMOSTRAS = 10
export const MAX_DURACAO = 300 // um trecho, não o vídeo inteiro: até 5 minutos
export const MAX_DURACAO_AUDIO = 45 // a amostra que fica guardada no app: curta
// o "Puxar da Dublagem Wiki" (no modal e em lote): até 2 por dublador, 20 s cada (~160 KB) —
// o bastante para reconhecer a voz, e o Storage cresce devagar
export const MAX_DA_WIKI = 2
export const MAX_DURACAO_WIKI = 20
// amostras/{id do TMDB ou "mw-nome"}/{código}.mp3
const CAMINHO_AUDIO = /^amostras\/(\d{1,10}|mw-[a-z0-9-]{1,140})\/[a-z0-9]{8,40}\.mp3$/
// o link do Storage (ou do emulador, em teste) daquele caminho
const LINK_AUDIO = /^(https:\/\/firebasestorage\.googleapis\.com|http:\/\/(localhost|127\.0\.0\.1):\d+)\/v0\/b\//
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

export const ehAudio = (a) => Boolean(a?.c)
/*
 * O que entra no índice de vozes (indices/amostrasVoz → ids: { [pessoaId]: tipo }), para o filtro
 * "Com voz" / "Sem voz" de Dubladores: 'a' = tem áudio, 'y' = só YouTube, null = nenhuma (sai).
 */
export const tipoDeVoz = (amostras = []) => {
  const lista = Array.isArray(amostras) ? amostras : []
  if (lista.some(ehAudio)) return 'a'
  return lista.length ? 'y' : null
}
/*
 * Quais amostras da wiki ainda puxar: as que não estão na lista (pelo arquivo, a.w), até
 * MAX_DA_WIKI vindas da wiki por dublador e sem passar de MAX_AMOSTRAS. daWiki: [{ arquivo, rotulo }]
 */
export function amostrasDaWikiQueFaltam(amostras = [], daWiki = []) {
  const lista = Array.isArray(amostras) ? amostras : []
  const jaTem = new Set(lista.map((a) => a?.w).filter(Boolean))
  const vagas = Math.max(0, Math.min(MAX_DA_WIKI - jaTem.size, MAX_AMOSTRAS - lista.length))
  return (Array.isArray(daWiki) ? daWiki : []).filter((x) => x?.arquivo && !jaTem.has(x.arquivo)).slice(0, vagas)
}

/* a primeira amostra em áudio com link (o "ouvir" rápido dos cartões de dublador), ou null */
export const primeiroAudio = (amostras) => (Array.isArray(amostras) ? amostras : []).find((a) => ehAudio(a) && a.a) || null
export const pessoaDoCaminho = (c) => String(c || '').match(CAMINHO_AUDIO)?.[1] || null

/* um áudio no formato gravado, ou null (caminho ou link que não são do app) */
function limparAudio(a) {
  const c = String(a.c || '')
  const link = String(a.a || '')
  if (!CAMINHO_AUDIO.test(c) || !LINK_AUDIO.test(link) || !link.includes(encodeURIComponent(c)) || link.length > 600) return null
  const d = Math.round(Number(a.d) * 10) / 10
  const t = typeof a.t === 'string' ? a.t.trim().replace(/\s+/g, ' ').slice(0, MAX_LEGENDA) : ''
  const audio = { c, a: link, d: Number.isFinite(d) && d > 0 && d <= MAX_DURACAO_AUDIO + 1 ? d : null, t }
  const w = typeof a.w === 'string' ? a.w.trim().slice(0, 200) : ''
  return w ? { ...audio, w } : audio
}

/* uma amostra no formato gravado, ou null (vídeo inválido) */
export function limparAmostra(a = {}) {
  if (a?.c) return limparAudio(a)
  const v = idDoVideoYoutube(a?.v)
  if (!v) return null
  const i = Math.min(Math.max(inteiro(a.i) ?? 0, 0), MAX_INICIO)
  const fim = inteiro(a.f)
  const f = fim !== null && fim > i && fim - i <= MAX_DURACAO ? fim : null
  const t = typeof a.t === 'string' ? a.t.trim().replace(/\s+/g, ' ').slice(0, MAX_LEGENDA) : ''
  return { v, i, f, t }
}

export const chaveDaAmostra = (a) => (a?.c ? a.c : `${a?.v}|${a?.i}`)

/*
 * A lista gravada: sem repetir (o mesmo áudio; o mesmo vídeo e o mesmo início) e no máximo
 * MAX_AMOSTRAS. Com `pessoaId`, áudio guardado na pasta de OUTRA pessoa fica de fora.
 */
export function limparAmostras(lista, { pessoaId = null } = {}) {
  const vistas = new Set()
  const saida = []
  for (const bruta of Array.isArray(lista) ? lista : []) {
    const a = limparAmostra(bruta)
    if (!a || vistas.has(chaveDaAmostra(a))) continue
    if (pessoaId !== null && ehAudio(a) && pessoaDoCaminho(a.c) !== String(pessoaId)) continue
    vistas.add(chaveDaAmostra(a))
    saida.push(a)
  }
  return saida.slice(0, MAX_AMOSTRAS)
}

/* os áudios que estavam e saíram da lista: o servidor apaga do Storage */
export function audiosQueSairam(antes = [], depois = []) {
  const ficam = new Set(limparAmostras(depois).filter(ehAudio).map((a) => a.c))
  return limparAmostras(antes).filter((a) => ehAudio(a) && !ficam.has(a.c)).map((a) => a.c)
}

/* o caminho de um áudio novo: amostras/{pessoa}/{código aleatório}.mp3 */
export function caminhoDeAudioNovo(pessoaId, aleatorio = Math.random) {
  const codigo = Array.from({ length: 16 }, () => Math.floor(aleatorio() * 36).toString(36)).join('')
  return `amostras/${pessoaId}/${codigo}.mp3`
}

/* o trecho escolhido no arquivo: início e fim dentro do áudio e até MAX_DURACAO_AUDIO s → { inicio, fim } | null */
export function trechoDoAudio(inicio, fim, total) {
  const i = segundosDe(inicio) ?? 0
  const f = String(fim ?? '').trim() ? segundosDe(fim) : Math.min(total, i + MAX_DURACAO_AUDIO)
  if (f === null || !(total > 0) || i < 0 || i >= total || f <= i) return null
  return { inicio: i, fim: Math.min(f, total, i + MAX_DURACAO_AUDIO) }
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

export function trechoDaAmostra(a) {
  if (ehAudio(a)) return a.d ? formatarTempo(a.d) : 'Áudio'
  return a?.f ? `${formatarTempo(a.i)} – ${formatarTempo(a.f)}` : `a partir de ${formatarTempo(a?.i)}`
}

export const capaDaAmostra = (a) => (ehAudio(a) ? '' : miniaturaYoutube(a?.v))

/* o player embutido, já no trecho (domínio sem cookies, como o trailer) */
export const urlDoPlayer = (a) => `https://www.youtube-nocookie.com/embed/${a.v}?start=${a.i}${a.f ? `&end=${a.f}` : ''}&autoplay=1&rel=0&modestbranding=1&playsinline=1`
