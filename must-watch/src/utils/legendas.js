/*
 * Legendas dos clássicos em domínio público (utils/dominioPublico.js): o arquivo .srt (o formato
 * em que as legendas circulam) vira o .vtt que o <video> do app entende, com um ajuste de tempo
 * opcional para encaixar na cópia do Internet Archive. Sem rede; testes em tests/legendas.test.mjs.
 * Usado pelo admin na página do filme (titulo/ModalLegendaClassico.vue): a legenda vai para o
 * Firestore (services/firebase/legendas.js).
 */

/* "00:01:02,345" ou "01:02.345" → segundos */
export function lerTempo(texto) {
  const m = /^(?:(\d+):)?(\d{1,2}):(\d{1,2})[,.](\d{1,3})$/.exec(String(texto || '').trim())
  if (!m) return null
  const [, h = '0', min, s, ms] = m
  return Number(h) * 3600 + Number(min) * 60 + Number(s) + Number(ms.padEnd(3, '0')) / 1000
}

/* segundos → "00:01:02.345" (o formato do WebVTT) */
export function escreverTempo(segundos) {
  const total = Math.max(0, Math.round(Number(segundos || 0) * 1000))
  const h = Math.floor(total / 3_600_000)
  const min = Math.floor((total % 3_600_000) / 60_000)
  const s = Math.floor((total % 60_000) / 1000)
  const ms = total % 1000
  const dois = (n) => String(n).padStart(2, '0')
  return `${dois(h)}:${dois(min)}:${dois(s)}.${String(ms).padStart(3, '0')}`
}

/* tira as marcas que o <track> não precisa (cor, fonte, posição do .ass), mantendo itálico/negrito */
const limparTexto = (t) => String(t || '')
  .replace(/\{\\[^}]*\}/g, '')
  .replace(/<(?!\/?[ib]>)[^>]+>/gi, '')
  .split('\n').map((l) => l.trim()).filter(Boolean).join('\n')

/*
 * O texto de um .srt (ou .vtt) → [{ inicio, fim, texto }] em segundos, em ordem.
 * Bloco sem tempo válido ou sem texto é pulado; aceita CRLF, BOM e numeração ausente.
 */
export function lerLegenda(texto) {
  const blocos = String(texto || '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split(/\n{2,}/)
  const falas = []
  for (const bloco of blocos) {
    const linhas = bloco.split('\n')
    const i = linhas.findIndex((l) => l.includes('-->'))
    if (i < 0) continue
    const [a, b] = linhas[i].split('-->').map((x) => x.trim().split(/\s+/)[0])
    const inicio = lerTempo(a)
    const fim = lerTempo(b)
    const fala = limparTexto(linhas.slice(i + 1).join('\n'))
    if (inicio == null || fim == null || fim <= inicio || !fala) continue
    falas.push({ inicio, fim, texto: fala })
  }
  return falas.sort((x, y) => x.inicio - y.inicio)
}

/* desloca tudo `atraso` segundos (negativo adianta); o que cair antes do 0 sai */
export const deslocar = (falas, atraso = 0) => (atraso
  ? falas.map((f) => ({ ...f, inicio: f.inicio + atraso, fim: f.fim + atraso })).filter((f) => f.fim > 0).map((f) => ({ ...f, inicio: Math.max(0, f.inicio) }))
  : falas)

/* [{ inicio, fim, texto }] → o texto do .vtt */
export function escreverVtt(falas) {
  const corpo = falas.map((f, i) => `${i + 1}\n${escreverTempo(f.inicio)} --> ${escreverTempo(f.fim)}\n${f.texto}`)
  return `WEBVTT\n\n${corpo.join('\n\n')}\n`
}

export const srtParaVtt = (texto, atraso = 0) => escreverVtt(deslocar(lerLegenda(texto), atraso))
