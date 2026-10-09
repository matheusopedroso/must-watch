/*
 * Aviso de episódio novo no celular (etapa 2 dos Avisos; a etapa 1 é dentro do app).
 *
 * Como funciona, e por que é barato:
 *   - Só quem LIGOU as notificações tem um documento em `avisosPush/{uid}`, com a lista
 *     enxuta do que acompanha. A rotina diária lê só esses — quem não ligou não custa nada.
 *   - As séries de todo mundo são juntadas num conjunto só: UMA consulta ao TMDB por série,
 *     não por pessoa. Mil pessoas acompanhando a mesma série = 1 consulta.
 *   - O que já foi avisado fica em `indices/avisosEnviados`: um documento, 1 leitura e
 *     1 gravação por dia, para o mesmo episódio não ser avisado duas vezes.
 *   - Os aparelhos ficam em `usuarios/{uid}/aparelhos/{token}`; token recusado pelo FCM
 *     é apagado na hora (aparelho trocado, app desinstalado).
 *
 * Roda uma vez por dia, de manhã (horário de São Paulo) — nunca de madrugada.
 */
const TMDB_API = 'https://api.themoviedb.org/3'
const DOC_ENVIADOS = 'avisosEnviados'
const JANELA_DIAS = 2 // episódio que saiu hoje ou ontem (cobre uma falha isolada da rotina)
const MAX_SERIES_POR_RODADA = 400
const VALIDADE_ENVIADOS_MS = 30 * 86_400_000

const soData = (iso) => String(iso || '').slice(0, 10)

/* dias entre a data do episódio e hoje (0 = hoje, -1 = ontem); null se não der para saber */
function diasDesde(iso, agora) {
  const data = soData(iso)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) return null
  const alvo = Date.UTC(+data.slice(0, 4), +data.slice(5, 7) - 1, +data.slice(8, 10))
  const hoje = new Date(agora)
  const hojeUtc = Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth(), hoje.getUTCDate())
  return Math.round((alvo - hojeUtc) / 86_400_000)
}

/*
 * Quem acompanha o quê → { series: Map<serieId, [{ uid, tipo, temporada }]> }
 * `tipo` é 'serie' (a série inteira) ou 'temporada' (só aquela). Pausadas ficam de fora.
 */
function juntarInteressados(docs) {
  const series = new Map()
  for (const doc of docs) {
    const d = doc.data() || {}
    if (d.ativo === false) continue
    const pausadas = new Set((d.pausadas || []).map(Number))
    for (const item of d.series || []) {
      const id = Number(item?.id || item)
      if (!id || pausadas.has(id)) continue
      const lista = series.get(id) || []
      lista.push({
        uid: doc.id,
        tipo: item?.temporada ? 'temporada' : 'serie',
        temporada: item?.temporada ? Number(item.temporada) : null,
        tipos: d.tipos || {},
      })
      series.set(id, lista)
    }
  }
  return series
}

/* último episódio que já foi ao ar, se foi nos últimos `janela` dias */
async function ultimoEpisodio(serieId, chaveTmdb, agora, janela = JANELA_DIAS) {
  const url = `${TMDB_API}/tv/${serieId}?api_key=${chaveTmdb}&language=pt-BR`
  const resposta = await fetch(url)
  if (!resposta.ok) throw new Error(`TMDB ${resposta.status} na série ${serieId}`)
  const d = await resposta.json()
  const ep = d.last_episode_to_air
  if (!ep?.air_date) return null
  const dias = diasDesde(ep.air_date, agora)
  if (dias === null || dias > 0 || dias < -janela) return null
  const temporadaInteira = (d.seasons || [])
    .some((t) => Number(t.season_number) === Number(ep.season_number) && soData(t.air_date) === soData(ep.air_date))
  return {
    serieId,
    serie: d.name || d.original_name || `Série ${serieId}`,
    temporada: Number(ep.season_number),
    episodio: Number(ep.episode_number),
    nome: ep.name || '',
    data: soData(ep.air_date),
    imagem: ep.still_path || d.backdrop_path || d.poster_path || null,
    // streaming que solta a temporada toda: o "último episódio" saiu junto com o primeiro
    estreia: Number(ep.episode_number) === 1 || (Number(ep.episode_number) > 1 && temporadaInteira),
    temporadaInteira: Number(ep.episode_number) > 1 && temporadaInteira,
  }
}

/* o texto que chega no celular */
function montarMensagem(ep) {
  if (ep.temporadaInteira) return { titulo: ep.serie, corpo: `Temporada ${ep.temporada} completa já está no ar.` }
  if (ep.estreia) {
    return {
      titulo: ep.serie,
      corpo: ep.temporada === 1 ? 'A série estreou.' : `A temporada ${ep.temporada} estreou.`,
    }
  }
  const nome = ep.nome ? ` · ${ep.nome}` : ''
  return { titulo: ep.serie, corpo: `Episódio novo: T${ep.temporada} · E${ep.episodio}${nome}` }
}

/* quem deve receber este episódio: respeita a temporada acompanhada e os tipos ligados */
function destinatarios(ep, interessados) {
  const tipoDoAviso = ep.estreia ? 'estreia' : 'episodio'
  return interessados
    .filter((i) => i.tipo !== 'temporada' || Number(i.temporada) === ep.temporada)
    .filter((i) => i.tipos?.[tipoDoAviso] !== false)
    .map((i) => i.uid)
}

/* aparelhos ligados de uma pessoa: [{ token, aparelho, criadoEm }] */
async function aparelhosDoUsuario(db, uid) {
  const snap = await db.collection('usuarios').doc(uid).collection('aparelhos').get()
  return snap.docs.map((d) => ({ token: d.id, ...(d.data() || {}) }))
}
const soOsTokens = (aparelhos) => aparelhos.map((a) => a.token)
/* para o relatório do admin, sem expor o token inteiro */
const resumirAparelho = (a) => ({
  aparelho: a.aparelho || 'desconhecido',
  criadoEm: a.criadoEm || null,
  token: String(a.token || '').slice(0, 12) + '…',
})

/* envia e apaga os tokens que o FCM recusou (aparelho trocado, app desinstalado) */
async function enviar(db, messaging, tokens, { titulo, corpo, link, imagem }, logger) {
  if (!tokens.length) return { enviados: 0, removidos: 0, porToken: [] }
  const resultado = await messaging.sendEachForMulticast({
    tokens,
    notification: { title: titulo, body: corpo, ...(imagem ? { imageUrl: imagem } : {}) },
    data: { link: link || '/' },
    webpush: {
      fcmOptions: { link: link || '/' },
      notification: { icon: '/icon-192.png', badge: '/icon-192.png', tag: link || 'must-watch' },
    },
  })
  const invalidos = []
  // o resultado de cada token, para o relatório do admin dizer QUAL aparelho falhou e por quê
  const porToken = resultado.responses.map((r, i) => ({
    token: tokens[i],
    ok: Boolean(r.success),
    erro: r.error?.code || (r.success ? '' : 'falhou'),
  }))
  resultado.responses.forEach((r, i) => {
    const codigo = r.error?.code || ''
    if (codigo.includes('registration-token-not-registered') || codigo.includes('invalid-argument')) invalidos.push(tokens[i])
  })
  for (const token of invalidos) {
    await db.collectionGroup('aparelhos').where('token', '==', token).get()
      .then((s) => Promise.all(s.docs.map((d) => d.ref.delete())))
      .catch((e) => logger?.warn?.(`Não deu para apagar o token recusado: ${e.message}`))
  }
  return { enviados: resultado.successCount, removidos: invalidos.length, porToken }
}

/* chave de um episódio no registro do que já foi avisado */
const chaveEpisodio = (ep) => `${ep.serieId}:s${ep.temporada}e${ep.episodio}`

/*
 * A rotina em si. Sem `enviar`, só calcula e devolve o relatório (para o botão do admin
 * conferir o que sairia antes de sair de verdade).
 * `repetir` ignora o registro do que já foi avisado — só para o admin testar de novo o mesmo
 * episódio; a rotina de todo dia nunca usa isso.
 */
async function executarAvisos(db, messaging, logger, { chaveTmdb, agora = Date.now(), enviarDeVerdade = false, repetir = false } = {}) {
  const inscritos = await db.collection('avisosPush').get()
  if (inscritos.empty) return { inscritos: 0, series: 0, episodios: 0, enviados: 0, removidos: 0, avisos: [] }

  const series = juntarInteressados(inscritos.docs)
  const ids = [...series.keys()].slice(0, MAX_SERIES_POR_RODADA)

  const refEnviados = db.collection('indices').doc(DOC_ENVIADOS)
  const jaEnviados = repetir ? {} : ((await refEnviados.get()).data()?.episodios || {})

  const relatorio = []
  const dispositivos = [] // aparelhos atingidos (ou não) nesta rodada, para o admin conferir
  let enviados = 0
  let removidos = 0
  const novosEnviados = {}

  for (const serieId of ids) {
    let ep = null
    try {
      ep = await ultimoEpisodio(serieId, chaveTmdb, agora)
    } catch (erro) {
      logger?.warn?.(`Avisos: série ${serieId} falhou (${erro.message})`)
      continue
    }
    if (!ep) continue

    const chave = chaveEpisodio(ep)
    if (jaEnviados[chave]) continue // já avisado numa rodada anterior

    const uids = destinatarios(ep, series.get(serieId) || [])
    if (!uids.length) continue

    const { titulo, corpo } = montarMensagem(ep)
    const link = ep.estreia
      ? `/serie/${ep.serieId}/temporada/${ep.temporada}`
      : `/episodio/${ep.serieId}/${ep.temporada}/${ep.episodio}`
    relatorio.push({ serie: ep.serie, titulo, corpo, pessoas: uids.length, link })

    if (!enviarDeVerdade) {
      // sem enviar, ainda assim mostra QUAIS aparelhos receberiam
      for (const uid of uids) {
        for (const a of await aparelhosDoUsuario(db, uid)) dispositivos.push({ ...resumirAparelho(a), ok: null, erro: '' })
      }
      continue
    }

    for (const uid of uids) {
      const aparelhos = await aparelhosDoUsuario(db, uid)
      const r = await enviar(db, messaging, soOsTokens(aparelhos), { titulo, corpo, link, imagem: ep.imagem ? `https://image.tmdb.org/t/p/w500${ep.imagem}` : null }, logger)
      enviados += r.enviados
      removidos += r.removidos
      // relatório por aparelho: mostra QUAL recebeu e qual falhou
      for (const a of aparelhos) {
        const resultado = (r.porToken || []).find((t) => t.token === a.token)
        dispositivos.push({ ...resumirAparelho(a), ok: Boolean(resultado?.ok), erro: resultado?.erro || '' })
      }
    }
    novosEnviados[chave] = agora
  }

  if (enviarDeVerdade && Object.keys(novosEnviados).length) {
    // guarda o que acabou de sair e descarta o que é velho demais para repetir
    const limite = agora - VALIDADE_ENVIADOS_MS
    const episodios = Object.fromEntries(
      Object.entries({ ...jaEnviados, ...novosEnviados }).filter(([, quando]) => Number(quando) > limite),
    )
    await refEnviados.set({ episodios, atualizadoEm: agora }, { merge: true })
  }

  return {
    inscritos: inscritos.size,
    series: ids.length,
    episodios: relatorio.length,
    enviados,
    removidos,
    avisos: relatorio,
    dispositivos,
  }
}

function registrar(exports, { db, REGION_OPTIONS }) {
  const { onSchedule } = require('firebase-functions/v2/scheduler')
  const { onCall, HttpsError } = require('firebase-functions/v2/https')
  const { defineSecret } = require('firebase-functions/params')
  const { getMessaging } = require('firebase-admin/messaging')
  const { logger } = require('firebase-functions')
  const TMDB_KEY = defineSecret('TMDB_KEY') // a mesma do app e da grade da Pluto
  const opcoes = { ...REGION_OPTIONS, secrets: [TMDB_KEY], timeoutSeconds: 540, memory: '512MiB' }

  // uma vez por dia, de manhã — ninguém quer o celular apitando às 3h
  exports.avisosEpisodios = onSchedule(
    { ...opcoes, schedule: '0 9 * * *', timeZone: 'America/Sao_Paulo' },
    async () => {
      try {
        const r = await executarAvisos(db, getMessaging(), logger, { chaveTmdb: TMDB_KEY.value(), enviarDeVerdade: true })
        logger.info(`Avisos: ${r.episodios} episódio(s), ${r.enviados} aparelho(s), ${r.removidos} token(s) recusado(s)`)
      } catch (erro) {
        logger.error(`Avisos: rotina falhou (${erro.message})`)
      }
    },
  )

  // admin: mostra o que sairia agora (sem enviar), ou envia na hora com { enviar: true }
  exports.avisosTeste = onCall(opcoes, async (request) => {
    if (request.auth?.token?.admin !== true) throw new HttpsError('permission-denied', 'Só o admin pode testar os avisos.')
    try {
      return await executarAvisos(db, getMessaging(), logger, {
        chaveTmdb: TMDB_KEY.value(),
        enviarDeVerdade: request.data?.enviar === true,
        repetir: request.data?.repetir === true,
      })
    } catch (erro) {
      throw new HttpsError('unavailable', erro.message)
    }
  })
}

module.exports = {
  executarAvisos,
  juntarInteressados,
  aparelhosDoUsuario,
  ultimoEpisodio,
  montarMensagem,
  destinatarios,
  diasDesde,
  chaveEpisodio,
  registrar,
}
