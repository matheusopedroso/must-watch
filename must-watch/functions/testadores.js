/*
 * Admin → Testadores: quem entrou no beta e quem usa de fato, pessoa por pessoa (função testadores).
 *
 *   quem      os resgates dos convites (convites/{codigo}.usadoPor), como em functions/convites.js
 *   nome      o Auth (nome, e-mail, foto, quando entrou e a última vez com o app aberto: lastRefreshTime,
 *             que muda a cada hora em que o app fica aberto)
 *   frequência usuarios/{uid}/configuracoes/uso → { dias: ['2026-10-19', …] }: o app anota o dia, 1 gravação
 *             por pessoa por dia (src/services/firebase/uso.js)
 *   o que fez quantos títulos marcou como vistos e quantas listas tem (contagens: 1 leitura a cada 1000)
 * Custo por abertura: os convites + 1 leitura por pessoa (o uso) + 2 contagens por pessoa. Só o admin chama.
 *
 * As contagens vão de POR_VEZ em POR_VEZ: disparar as de todo mundo de uma vez (2 por pessoa) fazia
 * a função estourar a memória/o tempo quando o beta cresceu, e a tela mostrava só "erro de CORS".
 */
const { resgatesDosConvites } = require('./convites')

const DIA = 24 * 60 * 60 * 1000
const JANELA = 30
const POR_VEZ = 15 // pessoas contadas ao mesmo tempo

/* aplica fn a cada item, com no máximo `limite` ao mesmo tempo; a ordem do resultado é a da lista */
async function emLotes(lista, limite, fn) {
  const saida = new Array(lista.length)
  let proximo = 0
  const trabalhar = async () => {
    while (proximo < lista.length) {
      const i = proximo++
      saida[i] = await fn(lista[i], i)
    }
  }
  await Promise.all(Array.from({ length: Math.min(limite, lista.length) }, trabalhar))
  return saida
}

/* 'AAAA-MM-DD' no fuso de São Paulo (o mesmo que o app grava) */
const diaLocal = (ms) => new Date(ms).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' })

/* os últimos 30 dias, do mais antigo ao de hoje: [true, false, …] (usou o app naquele dia?) */
function diasDaJanela(dias = [], agora = Date.now(), janela = JANELA) {
  const usados = new Set(Array.isArray(dias) ? dias : [])
  return Array.from({ length: janela }, (_, i) => usados.has(diaLocal(agora - (janela - 1 - i) * DIA)))
}

/* uma pessoa para a tela (sem nada que não precise) */
function montarPessoa({ resgate, usuario = null, uso = null, vistos = 0, listas = 0, agora = Date.now() }) {
  const meta = usuario?.metadata || {}
  const ultimo = Date.parse(meta.lastRefreshTime || meta.lastSignInTime || '') || null
  const janela = diasDaJanela(uso?.dias, agora)
  return {
    uid: resgate.uid,
    nome: usuario?.displayName || '',
    email: usuario?.email || '',
    foto: usuario?.photoURL || null,
    google: Boolean(usuario?.providerData?.length),
    canal: resgate.canal,
    convite: resgate.codigo,
    entrouEm: resgate.em || Date.parse(meta.creationTime || '') || null,
    ultimoUso: ultimo,
    dias30: janela,
    diasUso30: janela.filter(Boolean).length,
    diasUsoTotal: Array.isArray(uso?.dias) ? uso.dias.length : 0,
    vistos,
    listas,
  }
}

async function contar(db, caminho) {
  try {
    return (await db.collection(caminho).count().get()).data().count
  } catch {
    return 0
  }
}

/* o editor na tela de Testadores: ligado, o limite e quantas obras editou hoje */
function resumoDoEditor(dados, agora = Date.now()) {
  if (!dados) return { ativo: false, limiteDia: 30, hoje: 0 }
  const hoje = dados.uso?.dia === diaLocal(agora) && Array.isArray(dados.uso.obras) ? dados.uso.obras.length : 0
  return { ativo: dados.ativo === true, limiteDia: Number(dados.limiteDia) || 30, hoje }
}

function registrar(exports, { db, REGION_OPTIONS }) {
  const { onCall, HttpsError } = require('firebase-functions/v2/https')
  const { getAuth } = require('firebase-admin/auth')

  exports.testadores = onCall({ ...REGION_OPTIONS, timeoutSeconds: 120, memory: '512MiB' }, async (request) => {
    if (request.auth?.token?.admin !== true) throw new HttpsError('permission-denied', 'Só o admin vê os testadores.')
    const agora = Date.now()
    const resgates = resgatesDosConvites((await db.collection('convites').get()).docs)
    const uids = resgates.map((r) => r.uid)

    // o Auth, de 100 em 100
    const usuarios = new Map()
    for (let i = 0; i < uids.length; i += 100) {
      const { users } = await getAuth().getUsers(uids.slice(i, i + 100).map((uid) => ({ uid })))
      for (const u of users) usuarios.set(u.uid, u)
    }
    // o uso de cada um, numa leitura em lote
    const usos = new Map()
    if (uids.length) {
      const docs = await db.getAll(...uids.map((uid) => db.doc(`usuarios/${uid}/configuracoes/uso`)))
      docs.forEach((d, i) => { if (d.exists) usos.set(uids[i], d.data()) })
    }
    // editores (perfil que sobe dublagens): uma consulta só, a coleção é pequena
    const editores = new Map((await db.collection('editores').get()).docs.map((d) => [d.id, d.data()]))
    const pessoas = await emLotes(resgates, POR_VEZ, async (resgate) => {
      const [vistos, listas] = await Promise.all([
        contar(db, `usuarios/${resgate.uid}/historico`),
        contar(db, `usuarios/${resgate.uid}/listas`),
      ])
      const pessoa = montarPessoa({ resgate, usuario: usuarios.get(resgate.uid), uso: usos.get(resgate.uid), vistos, listas, agora })
      return { ...pessoa, editor: resumoDoEditor(editores.get(resgate.uid), agora) }
    })
    return { pessoas, atualizadoEm: agora }
  })
}

module.exports = { registrar, diasDaJanela, montarPessoa, diaLocal, resumoDoEditor, emLotes }
