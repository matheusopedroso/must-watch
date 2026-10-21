/*
 * Trailer dublado pelo YouTube, para o título que não tem trailer dublado no TMDB (a maioria).
 * O app só pede quando a seção de trailers aparece na tela (components/TrailerTitulo.vue).
 *
 * Custo: a busca do YouTube gasta 100 da cota grátis de 10.000 por dia (~100 títulos novos/dia).
 * Por isso cada resposta fica guardada em trailersDublados/{chave}: achou → 90 dias; não achou →
 * 21 dias. Cota estourada não é guardada (tenta de novo amanhã). Sem regra no Firestore: só o
 * servidor lê e grava; o app guarda a resposta no aparelho (30 dias).
 *
 * Para não mostrar trailer errado, o vídeo precisa: dizer "dublado/dublagem" no título, ter o
 * nome do filme (o brasileiro ou o original) e não ser paródia, fandub, reação, análise etc.
 * Canal oficial (distribuidora/streaming no Brasil) e "oficial" no nome pesam a favor.
 * Segredo: YOUTUBE_KEY (Google Cloud → APIs → YouTube Data API v3 → credencial de chave).
 *
 * Trailer colado pelo admin (definirTrailerDublado, o cartão "Adicionar trailer dublado" da página
 * do título): fica no mesmo documento com `manual: true`, não vence e a busca automática não troca.
 * Remover grava "sem trailer" também como manual: serve para tirar um automático errado sem que a
 * busca o ponha de volta. O nome e o canal do vídeo vêm do oEmbed do YouTube (grátis, sem chave).
 */
const YOUTUBE_API = 'https://www.googleapis.com/youtube/v3/search'
const DIA = 24 * 60 * 60 * 1000
const VALIDADE_ACHOU = 90 * DIA
const VALIDADE_NAO_ACHOU = 21 * DIA

const normalizar = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/&amp;/g, '&').replace(/&#39;|&quot;/g, ' ').replace(/[^a-z0-9& ]+/g, ' ').replace(/\s+/g, ' ').trim()

// Portugal ("dobrado", "pt-pt") também fica de fora: para o público brasileiro soa como erro
const PROIBIDAS = /\b(fan ?dub|fandub|redublagem|parodia|react|reacao|reagindo|review|analise|critica|resumo|explicad|easter|teoria|gameplay|amv|edit|legendado|dobrado|dobragem|portugal|pt pt|ptpt)\b/
const CANAIS_OFICIAIS = /(warner|sony pictures|universal|paramount|disney|pixar|marvel|netflix|prime video|amazon|hbo|max brasil|star\+|apple tv|crunchyroll|diamond films|paris filmes|imagem filmes|california filmes|playarte|synapse|elo company|o2 play|telecine|globoplay|lionsgate|20th century|dreamworks|illumination)/

/* o nome do filme está no título do vídeo? (todas as palavras com 3+ letras, ou o nome inteiro) */
function temONome(videoNorm, nome) {
  const n = normalizar(nome)
  if (!n) return false
  if (videoNorm.includes(n)) return true
  const palavras = n.split(' ').filter((p) => p.length >= 3)
  return palavras.length > 0 && palavras.every((p) => videoNorm.includes(p))
}

/* resultados do search.list do YouTube → o melhor { videoId, titulo, canal } ou null */
function escolherTrailerDublado(itens = [], { titulo = '', tituloOriginal = '', ano = '' } = {}) {
  let melhor = null
  for (const item of itens) {
    const videoId = item?.id?.videoId
    const nomeVideo = item?.snippet?.title || ''
    const canal = item?.snippet?.channelTitle || ''
    const v = normalizar(nomeVideo)
    if (!videoId || !/\bdublad|\bdublagem/.test(v) || !/trailer|teaser/.test(v) || PROIBIDAS.test(v)) continue
    if (!temONome(v, titulo) && !temONome(v, tituloOriginal)) continue
    const pontos = (CANAIS_OFICIAIS.test(normalizar(canal)) ? 3 : 0) + (/oficial/.test(v) ? 2 : 0)
      + (ano && v.includes(String(ano)) ? 1 : 0) + (/\bteaser\b/.test(v) ? -1 : 0)
    if (!melhor || pontos > melhor.pontos) melhor = { videoId, titulo: nomeVideo.slice(0, 200), canal: canal.slice(0, 120), pontos }
  }
  if (!melhor) return null
  const { pontos: _pontos, ...resto } = melhor
  return resto
}

const chaveValida = (chave) => /^(filme|serie):\d{1,10}$/.test(String(chave || ''))
const valido = (salvo, agora) => Boolean(salvo) && (salvo.manual === true
  || agora - Number(salvo.em || 0) < (salvo.videoId ? VALIDADE_ACHOU : VALIDADE_NAO_ACHOU))
const resposta = (d = {}) => ({ videoId: d.videoId || null, titulo: d.titulo || '', canal: d.canal || '', manual: d.manual === true })

/* nome e canal de um vídeo pelo oEmbed (sem chave); falhou, volta vazio */
async function dadosDoVideo(videoId) {
  try {
    const r = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}`)
    if (!r.ok) return { existe: r.status !== 404 && r.status !== 400, titulo: '', canal: '' }
    const j = await r.json()
    return { existe: true, titulo: String(j.title || '').slice(0, 200), canal: String(j.author_name || '').slice(0, 120) }
  } catch {
    return { existe: true, titulo: '', canal: '' }
  }
}

function registrar(exports, { db, REGION_OPTIONS }) {
  const { onCall, HttpsError } = require('firebase-functions/v2/https')
  const { defineSecret } = require('firebase-functions/params')
  const { logger } = require('firebase-functions')
  const { temAcesso } = require('./acesso')
  const { idDoVideoYoutube } = require('./gerado/dublagem.cjs')
  const YOUTUBE_KEY = defineSecret('YOUTUBE_KEY')

  exports.trailerDublado = onCall({ ...REGION_OPTIONS, secrets: [YOUTUBE_KEY] }, async (request) => {
    if (!request.auth?.uid || !temAcesso(request.auth.token)) throw new HttpsError('permission-denied', 'Sem acesso ao Must Watch.')
    const d = request.data || {}
    if (!chaveValida(d.chave)) throw new HttpsError('invalid-argument', 'Título inválido.')
    const titulo = String(d.titulo || '').slice(0, 200)
    const tituloOriginal = String(d.tituloOriginal || '').slice(0, 200)
    const ano = /^\d{4}$/.test(String(d.ano || '')) ? String(d.ano) : ''
    if (!titulo) throw new HttpsError('invalid-argument', 'Falta o nome do título.')

    const agora = Date.now()
    const ref = db.collection('trailersDublados').doc(d.chave)
    const salvo = (await ref.get()).data()
    if (valido(salvo, agora)) return resposta(salvo)

    const url = new URL(YOUTUBE_API)
    Object.entries({
      part: 'snippet', type: 'video', maxResults: '10', regionCode: 'BR', relevanceLanguage: 'pt',
      videoEmbeddable: 'true', q: `${titulo}${ano ? ` ${ano}` : ''} trailer dublado`, key: YOUTUBE_KEY.value(),
    }).forEach(([k, v]) => url.searchParams.set(k, v))
    const r = await fetch(url)
    if (!r.ok) {
      // cota do dia acabou (403) ou YouTube fora: não guarda nada, tenta de novo outro dia
      logger.warn(`Trailer dublado: YouTube ${r.status} para ${d.chave}`)
      return { videoId: null, titulo: '', canal: '' }
    }
    const escolhido = escolherTrailerDublado((await r.json()).items, { titulo, tituloOriginal, ano })
    const novo = { videoId: escolhido?.videoId || null, titulo: escolhido?.titulo || '', canal: escolhido?.canal || '', em: agora }
    await ref.set(novo)
    return resposta(novo)
  })

  /* admin: { chave, url } cola o trailer dublado; { chave, url: null } tira (e a busca automática não volta) */
  exports.definirTrailerDublado = onCall(REGION_OPTIONS, async (request) => {
    if (request.auth?.token?.admin !== true) throw new HttpsError('permission-denied', 'Só o admin.')
    const d = request.data || {}
    if (!chaveValida(d.chave)) throw new HttpsError('invalid-argument', 'Título inválido.')
    const ref = db.collection('trailersDublados').doc(d.chave)
    if (d.url == null || d.url === '') {
      const nenhum = { videoId: null, titulo: '', canal: '', em: Date.now(), manual: true }
      await ref.set(nenhum)
      return resposta(nenhum)
    }
    const videoId = idDoVideoYoutube(d.url)
    if (!videoId) throw new HttpsError('invalid-argument', 'Esse link não é de um vídeo do YouTube.')
    const video = await dadosDoVideo(videoId)
    if (!video.existe) throw new HttpsError('not-found', 'Esse vídeo não existe ou é privado.')
    const novo = { videoId, titulo: video.titulo || 'Trailer dublado', canal: video.canal, em: Date.now(), manual: true }
    await ref.set(novo)
    return resposta(novo)
  })
}

module.exports = { registrar, escolherTrailerDublado, normalizar, chaveValida, valido }
