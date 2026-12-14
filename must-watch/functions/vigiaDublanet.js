/*
 * O vigia do DubLanet (dez/2026). O fórum cai muito, e a hospedagem bane por horas o IP que pede demais: o
 * servidor e a borda passaram dias barrados enquanto o site abria normal para outras pessoas.
 *
 * De hora em hora, 1 pedido à página inicial do arquivo do fórum:
 *   - fora (ou barrado): anota e para (1 leitura; 1 gravação só quando muda de "no ar" para "fora");
 *   - no ar: guarda na borda (cloudflare/borda.js, 30 dias) as fichas das obras da fila "Esperando o DubLanet"
 *     (dublagens com faltaDublanet == true), DEVAGAR (PAUSA entre pedidos que vão ao fórum; para no primeiro
 *     que falhar), e avisa no celular do admin. Com as fichas guardadas, o "Completar com o DubLanet" funciona
 *     mesmo se o site cair de novo (o app usa a cópia: services/importarDublagem.js → soCopia).
 *     No máximo a cada INTERVALO_GUARDAR, para não repetir enquanto o site fica de pé.
 * Custo quando guarda: até MAX_OBRAS leituras da fila + até 11 do índice do DubLanet (indices/dublanet*),
 * 1 consulta ao TMDB por obra; nenhuma gravação além do estado (indices/vigiaDublanet). Testes em
 * tests/vigia-dublanet.test.mjs.
 */
const {
  topicosDoTitulo, topicosParaAutomatico, entradasDoIndiceDublanet, GENERO_ANIMACAO,
} = require('./gerado/dublagem.cjs')
const { CABECALHOS, BORDA } = require('./dublanet')

const ESTADO = 'indices/vigiaDublanet'
const PAGINA_DE_TESTE = 'https://www.dublanet.com.br/comunidade/archive/index.php'
const PAUSA = 6000
const MAX_OBRAS = 25
const MAX_TOPICOS = 40
const INTERVALO_GUARDAR = 6 * 3600 * 1000
const INTERVALO_AVISO = 24 * 3600 * 1000
const TMDB_API = 'https://api.themoviedb.org/3'
const dormirDeVerdade = (ms) => new Promise((r) => setTimeout(r, ms))

/* o fórum respondeu? (1 pedido, 15 s) */
async function noAr(buscar) {
  try {
    const r = await buscar(PAGINA_DE_TESTE, { headers: CABECALHOS, signal: AbortSignal.timeout(15000) })
    return r.ok
  } catch {
    return false
  }
}

/* o título como o índice do DubLanet procura (o mesmo que o app manda: services/importarDublagem.js) */
async function midiaDoTmdb(chave, chaveTmdb, buscar) {
  const [tipo, id] = String(chave).split(':')
  const serie = tipo === 'serie'
  const r = await buscar(`${TMDB_API}/${serie ? 'tv' : 'movie'}/${id}?api_key=${chaveTmdb}&language=pt-BR`, { signal: AbortSignal.timeout(8000) })
  if (!r.ok) return null
  const d = await r.json()
  return {
    tipo,
    titulo: serie ? d.name : d.title,
    tituloOriginal: serie ? d.original_name : d.original_title,
    ano: serie ? d.first_air_date : d.release_date,
    animacao: Array.isArray(d.genres) && d.genres.length ? d.genres.some((g) => g.id === GENERO_ANIMACAO) : null,
  }
}

async function lerIndiceDublanet(db) {
  const meta = (await db.doc('indices/dublanet').get()).data() || {}
  const partes = Math.min(Number(meta.partes) || 0, 10)
  if (!partes) return []
  const docs = await Promise.all(Array.from({ length: partes }, (_, i) => db.doc(`indices/dublanet-${i}`).get()))
  return entradasDoIndiceDublanet(docs.map((d) => d.data()))
}

/*
 * deps: { buscar, chaveTmdb, avisar(mensagem), agora, dormir, simular (o Completar no servidor, só contando: completarDublanet.js) }
 * → { noAr, guardadas?, jaGuardadas?, obras?, parou?, avisou?, pulou? }
 */
async function rodarVigia(db, { buscar = (...a) => fetch(...a), chaveTmdb = '', avisar = async () => 0, agora = Date.now(), dormir = dormirDeVerdade, simular = false } = {}) {
  const ref = db.doc(ESTADO)
  const estado = (await ref.get()).data() || {}
  if (!(await noAr(buscar))) {
    if (estado.noAr !== false) await ref.set({ noAr: false, foraDesde: agora, verificadoEm: agora }, { merge: true })
    return { noAr: false }
  }
  const voltou = estado.noAr === false
  if (!voltou && agora - (Number(estado.guardouEm) || 0) < INTERVALO_GUARDAR) return { noAr: true, pulou: true }

  const fila = await db.collection('dublagens').where('faltaDublanet', '==', true).limit(MAX_OBRAS).get()
  let guardadas = 0
  let jaGuardadas = 0
  let parou = false
  if (!fila.empty) {
    const indice = await lerIndiceDublanet(db)
    const vistos = new Set()
    for (const d of fila.docs) {
      if (parou || vistos.size >= MAX_TOPICOS) break
      const midia = chaveTmdb ? await midiaDoTmdb(d.id, chaveTmdb, buscar).catch(() => null) : null
      if (!midia?.titulo) continue
      for (const topico of topicosParaAutomatico(topicosDoTitulo(indice, midia, 5))) {
        if (vistos.has(topico.tid) || vistos.size >= MAX_TOPICOS) continue
        vistos.add(topico.tid)
        let r = null
        try {
          r = await buscar(`${BORDA}/${topico.tid}`, { headers: CABECALHOS, signal: AbortSignal.timeout(30000) })
        } catch { r = null }
        if (!r?.ok) { parou = true; break } // o fórum caiu (ou barrou) de novo: para por aqui
        if (r.headers.get('x-da-copia') === '1') { jaGuardadas++; continue }
        guardadas++
        await dormir(PAUSA) // devagar: só o que foi ao fórum espera
      }
    }
  }
  const obras = fila.size
  /*
   * O "Completar com o DubLanet" no servidor (completarDublanet.js), FASE 2: simula com as obras que já foram lidas
   * aqui (0 leituras da fila a mais) e relata o que gravaria — nada é gravado. A fase 3 liga a gravação.
   */
  let simulacao = null
  if (!parou && obras && chaveTmdb && simular) {
    try {
      const { contextoDoServidor, simularRodada } = require('./completarDublanet')
      const ctx = contextoDoServidor(db, { chaveTmdb, buscar, agora })
      simulacao = await simularRodada(ctx, fila.docs.map((d) => ({ chave: d.id, dados: d.data() })))
    } catch (erro) {
      simulacao = { erro: String(erro?.message || erro).slice(0, 300) }
    }
  }
  const avisou = obras > 0 && (voltou || agora - (Number(estado.avisadoEm) || 0) > INTERVALO_AVISO)
  if (avisou) {
    await avisar({
      titulo: 'O DubLanet voltou',
      corpo: `${obras}${obras >= MAX_OBRAS ? '+' : ''} ${obras === 1 ? 'obra esperando' : 'obras esperando'} o DubLanet; ${guardadas + jaGuardadas} ${guardadas + jaGuardadas === 1 ? 'ficha guardada' : 'fichas guardadas'}. Complete em Importar dublagens.`,
      link: '/admin/dublagens?aba=dublanet', // a aba do "Completar com o DubLanet" (ImportacaoLoteView)
      tag: 'dublanet',
    }).catch(() => 0)
  }
  await ref.set({
    noAr: true, voltouEm: voltou ? agora : (estado.voltouEm || agora), verificadoEm: agora, guardouEm: agora,
    fila: obras, guardadas, jaGuardadas, parou, ...(avisou ? { avisadoEm: agora } : {}),
    ...(simulacao ? { simulacao: { ...simulacao, em: agora } } : {}),
  }, { merge: true })
  return { noAr: true, obras, guardadas, jaGuardadas, parou, avisou, simulacao }
}

function registrar(exports, { db, REGION_OPTIONS, TMDB_KEY }) {
  const { onSchedule } = require('firebase-functions/v2/scheduler')
  const { logger } = require('firebase-functions')
  // 15 min: até 40 fichas com 6 s de pausa (~4 min) + o TMDB + a simulação do Completar (o motor consulta o TMDB por dublador)
  // o token do disparo dos workflows (disparoGithub.js): o Secret Manager recebe do segredo do repositório (ci.yml)
  const { defineSecret } = require('firebase-functions/params')
  const DISPARO_GITHUB = defineSecret('DISPARO_GITHUB')
  exports.vigiarDublanet = onSchedule({ ...REGION_OPTIONS, secrets: [TMDB_KEY, DISPARO_GITHUB], schedule: '17 * * * *', timeZone: 'America/Sao_Paulo', timeoutSeconds: 900, memory: '512MiB' }, async () => {
    const { avisarAdmins } = require('./avisosAdmin')
    // primeiro, o disparo do lote e (às 04h) da publicação: os agendamentos do GitHub pararam (dez/2026)
    try {
      const { dispararWorkflows, avisarSeRecusado } = require('./disparoGithub')
      const disparos = await dispararWorkflows({ token: DISPARO_GITHUB.value() })
      logger.info(`Disparo dos workflows: ${disparos.map((d) => `${d.workflow} ${d.status || 'sem resposta'}`).join(', ')}`)
      await avisarSeRecusado(db, disparos, (m) => avisarAdmins(db, 'dublanet', m))
    } catch (erro) {
      logger.warn(`Disparo dos workflows falhou: ${erro?.message || erro}`)
    }
    const r = await rodarVigia(db, { chaveTmdb: TMDB_KEY.value(), avisar: (m) => avisarAdmins(db, 'dublanet', m), simular: true })
    if (!r.noAr) logger.info('DubLanet: fora (ou barrado)')
    else if (!r.pulou) logger.info(`DubLanet no ar: ${r.obras} na fila, ${r.guardadas} fichas guardadas agora, ${r.jaGuardadas} já guardadas${r.parou ? ' (parou: caiu de novo)' : ''}${r.avisou ? ', avisado' : ''}`)
    // a simulação do Completar no servidor (fase 2: nada gravado) — o Diagnóstico mostra esta linha
    if (r.simulacao) logger.info(`Completar no servidor (simulação, nada gravado): ${JSON.stringify(r.simulacao)}`)
  })
}

module.exports = { registrar, rodarVigia, lerIndiceDublanet, PAUSA, MAX_OBRAS, MAX_TOPICOS }
