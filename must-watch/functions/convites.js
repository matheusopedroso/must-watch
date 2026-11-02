/*
 * Admin → Convites: quem entrou por convite continua usando? (função resumoDosConvites)
 *
 * O resgate (resgatarConvite, functions/index.js) grava em convites/{codigo}.usadoPor quem
 * entrou e quando. A "última vez no app" vem do próprio Auth: o lastRefreshTime da conta muda
 * a cada hora em que o app fica aberto (é quando o token renova). Nada é gravado e nenhuma
 * coleção de usuário é lida: só os convites (poucos) e os metadados do Auth, de 100 em 100.
 *   ativos7   usaram o app nos últimos 7 dias
 *   voltaram  usaram o app 7 dias ou mais depois de entrar (não foi só curiosidade)
 */
const DIA = 24 * 60 * 60 * 1000
const slugCanal = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40)

/* quem resgatou o quê: [{ uid, canal, codigo, em }] (a mesma conta conta uma vez, pelo primeiro convite) */
function resgatesDosConvites(docs = []) {
  const porUid = new Map()
  for (const d of docs) {
    const dados = (typeof d.data === 'function' ? d.data() : d.dados) || {}
    const canal = slugCanal(dados.canal) || 'sem-canal'
    for (const [uid, em] of Object.entries(dados.usadoPor || {})) {
      const atual = porUid.get(uid)
      if (!atual || Number(em) < atual.em) porUid.set(uid, { uid, canal, codigo: d.id || null, em: Number(em) || 0 })
    }
  }
  return [...porUid.values()]
}

/* ultimoUso: Map(uid → ms) → { [canal]: { resgates, ativos7, voltaram } } */
function atividadePorCanal(resgates = [], ultimoUso = new Map(), agora = Date.now()) {
  const porCanal = {}
  for (const r of resgates) {
    const c = (porCanal[r.canal] ||= { resgates: 0, ativos7: 0, voltaram: 0 })
    c.resgates++
    const ultimo = Number(ultimoUso.get(r.uid) || 0)
    if (ultimo && agora - ultimo <= 7 * DIA) c.ativos7++
    if (ultimo && r.em && ultimo - r.em >= 7 * DIA) c.voltaram++
  }
  return porCanal
}

/* o último uso de cada conta, pelo Auth (lastRefreshTime; sem ele, o último login) */
async function ultimoUsoDasContas(auth, uids) {
  const mapa = new Map()
  for (let i = 0; i < uids.length; i += 100) {
    const { users } = await auth.getUsers(uids.slice(i, i + 100).map((uid) => ({ uid })))
    for (const u of users) {
      const quando = Date.parse(u.metadata?.lastRefreshTime || u.metadata?.lastSignInTime || '')
      if (Number.isFinite(quando)) mapa.set(u.uid, quando)
    }
  }
  return mapa
}

function registrar(exports, { db, REGION_OPTIONS }) {
  const { onCall, HttpsError } = require('firebase-functions/v2/https')
  const { getAuth } = require('firebase-admin/auth')

  exports.resumoDosConvites = onCall(REGION_OPTIONS, async (request) => {
    if (request.auth?.token?.admin !== true) throw new HttpsError('permission-denied', 'Só o admin vê o resumo dos convites.')
    const snap = await db.collection('convites').get()
    const resgates = resgatesDosConvites(snap.docs)
    const ultimoUso = await ultimoUsoDasContas(getAuth(), resgates.map((r) => r.uid))
    return { porCanal: atividadePorCanal(resgates, ultimoUso), contas: resgates.length, atualizadoEm: Date.now() }
  })
}

module.exports = { registrar, resgatesDosConvites, atividadePorCanal, slugCanal }
