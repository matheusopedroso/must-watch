/*
 * "Onde assistir" com o link direto de cada streaming, o preço do aluguel/compra, se tem áudio em
 * português e quando sai do catálogo — pela Streaming Availability (Movie of the Night, RapidAPI).
 *
 * A chave (segredo SA_RAPIDAPI_KEY) fica só aqui: no app qualquer um poderia copiá-la.
 *
 * COTA: o plano grátis dá 1.000 consultas POR MÊS. Por isso:
 *   - cada título fica guardado em streamingLinks/{tipo-id} por 14 dias (só a função lê e grava);
 *   - só quem tem acesso ao beta chama (visitante fica com os logos do TMDB, como antes);
 *   - a função anota quantas consultas sobram (o cabeçalho da RapidAPI) e, abaixo de RESERVA,
 *     para de consultar e devolve o que tiver guardado, mesmo vencido.
 *
 * Testes em tests/streaming-links.test.mjs (a parte pura: ler a resposta).
 */
const API = 'https://streaming-availability.p.rapidapi.com'
const HOST = 'streaming-availability.p.rapidapi.com'
const VALIDADE_MS = 14 * 24 * 60 * 60 * 1000
const RESERVA = 50
const TIPO = { subscription: 'assinatura', free: 'gratis', rent: 'aluguel', buy: 'compra', addon: 'canal' }

const dataIso = (segundos) => (Number(segundos) > 0 ? new Date(Number(segundos) * 1000).toISOString().slice(0, 10) : null)

/* "9.90" BRL → "R$ 9,90" */
function precoDe(preco) {
  const valor = Number(preco?.amount)
  if (!Number.isFinite(valor) || valor <= 0) return null
  if (preco.currency && preco.currency !== 'BRL') return String(preco.formatted || '')
  // o Intl separa "R$" do número com um espaço que não quebra (U+00A0): vira espaço comum
  return valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }).replace(/\s/g, ' ')
}

/* tem áudio em português do Brasil? (sem região também vale; o de Portugal, não) */
const dubladoEm = (audios = []) => audios.some((a) => a?.language === 'por' && (!a.region || a.region === 'BRA'))

const servicoDe = (s) => (s?.id ? { id: String(s.id), nome: String(s.name || s.id), logo: s.imageSet?.darkThemeImage || null } : null)

/* a resposta da API (um título) → [{ servico, tipo, canal, link, preco, dublado, saiEm, saiEmBreve }] */
function opcoesDoShow(show, pais = 'br') {
  const vistas = new Set()
  const saida = []
  for (const o of show?.streamingOptions?.[pais] || []) {
    const servico = servicoDe(o?.service)
    const tipo = TIPO[o?.type]
    if (!servico || !tipo || !/^https:\/\//.test(o?.link || '')) continue
    const canal = tipo === 'canal' ? servicoDe(o.addon) : null
    const chave = `${servico.id}:${tipo}:${canal?.id || ''}`
    if (vistas.has(chave)) continue
    vistas.add(chave)
    saida.push({
      servico,
      tipo,
      canal,
      link: o.link,
      preco: precoDe(o.price),
      dublado: dubladoEm(o.audios),
      saiEm: dataIso(o.expiresOn),
      saiEmBreve: Boolean(o.expiresSoon),
    })
  }
  return saida
}

function registrar(exports, { db, REGION_OPTIONS }) {
  const { onCall, HttpsError } = require('firebase-functions/v2/https')
  const { defineSecret } = require('firebase-functions/params')
  const { temAcesso } = require('./acesso')
  const SA_RAPIDAPI_KEY = defineSecret('SA_RAPIDAPI_KEY')
  const refCota = () => db.collection('indices').doc('streamingCota')

  // quantas consultas sobram no mês (o cabeçalho da última resposta); null = ainda não sabe
  let restante = null
  async function lerRestante() {
    if (restante !== null) return restante
    try { restante = Number((await refCota().get()).data()?.restante ?? Infinity) } catch { restante = Infinity }
    return restante
  }

  exports.ondeAssistirLinks = onCall({ ...REGION_OPTIONS, secrets: [SA_RAPIDAPI_KEY], timeoutSeconds: 20 }, async (request) => {
    if (!request.auth?.uid || !temAcesso(request.auth.token)) throw new HttpsError('permission-denied', 'Sem acesso ao Must Watch.')
    const tipo = request.data?.tipo === 'serie' ? 'serie' : request.data?.tipo === 'filme' ? 'filme' : null
    const id = Number(request.data?.id)
    if (!tipo || !Number.isInteger(id) || id <= 0) throw new HttpsError('invalid-argument', 'Título inválido.')

    const ref = db.collection('streamingLinks').doc(`${tipo}-${id}`)
    const salvo = (await ref.get()).data() || null
    if (salvo && Date.now() - Number(salvo.em || 0) < VALIDADE_MS) return { opcoes: salvo.opcoes || [], em: salvo.em }
    // cota no fim: o guardado (mesmo vencido) ou nada — os logos do TMDB continuam na tela
    if ((await lerRestante()) < RESERVA) return { opcoes: salvo?.opcoes || null, em: salvo?.em || null }

    try {
      const r = await fetch(`${API}/shows/${tipo === 'serie' ? 'tv' : 'movie'}/${id}?country=br&output_language=en&series_granularity=show`, {
        headers: { 'x-rapidapi-key': SA_RAPIDAPI_KEY.value(), 'x-rapidapi-host': HOST },
      })
      const sobra = Number(r.headers.get('x-ratelimit-api-request-remaining'))
      if (Number.isFinite(sobra)) {
        restante = sobra
        refCota().set({ restante: sobra, em: Date.now() }).catch(() => {})
      }
      // 404: a API não conhece o título — guarda vazio pelo mesmo prazo, para não perguntar de novo
      if (r.status === 404) {
        await ref.set({ opcoes: [], em: Date.now() })
        return { opcoes: [], em: Date.now() }
      }
      if (!r.ok) throw new Error(`Streaming Availability ${r.status}`)
      const opcoes = opcoesDoShow(await r.json())
      await ref.set({ opcoes, em: Date.now() })
      return { opcoes, em: Date.now() }
    } catch (erro) {
      console.warn('[ondeAssistirLinks]', tipo, id, erro?.message || erro)
      return { opcoes: salvo?.opcoes || null, em: salvo?.em || null }
    }
  })
}

module.exports = { registrar, opcoesDoShow, precoDe, dubladoEm }
