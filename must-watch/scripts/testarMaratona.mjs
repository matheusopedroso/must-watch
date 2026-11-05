/*
 * Plano de maratona no emulador do Firestore: as regras de verdade (firestore.rules) e a rotina
 * do aviso de verdade (functions/maratona.js), com o relógio parado em dias escolhidos.
 *   npm run teste:maratona     (sobe o emulador, roda e desliga; não toca no banco de verdade)
 */
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

process.env.GCLOUD_PROJECT = 'demo-mw'
process.env.FIRESTORE_EMULATOR_HOST ||= '127.0.0.1:8080'
const RAIZ = `${process.cwd()}/`
const require = createRequire(`${RAIZ}functions/index.js`)
const requireApp = createRequire(`${RAIZ}package.json`)
const { initializeApp: iniciarAdmin } = require('firebase-admin/app')
const { getFirestore: adminDb } = require('firebase-admin/firestore')
const { executarMaratonas } = require('./maratona.js')
const { initializeApp } = requireApp('firebase/app')
const { connectFirestoreEmulator, deleteDoc, doc, getDoc, getFirestore, setDoc } = requireApp('firebase/firestore')

iniciarAdmin({ projectId: 'demo-mw' })
const db = adminDb()
const ok = (t) => console.log(`  ✔ ${t}`)
const cliente = (uid, token = {}) => {
  const app = initializeApp({ projectId: 'demo-mw', apiKey: 'x' }, `c-${uid}-${Math.random()}`)
  const f = getFirestore(app)
  connectFirestoreEmulator(f, '127.0.0.1', 8080, { mockUserToken: { user_id: uid, sub: uid, ...token } })
  return f
}
const nega = (p, t) => assert.rejects(p, (e) => /PERMISSION_DENIED|permission/i.test(e.code + e.message)).then(() => ok(t))

const ana = cliente('ana', { testador: true })
const bia = cliente('bia', { testador: true })
const semBeta = cliente('caio')
const eps = [1, 2, 3, 4, 5, 6].map((e) => ({ t: 2, e, nome: `E${e}`, min: 55 }))
const plano = { uid: 'ana', serieId: 95396, serieChave: 'serie:95396', nome: 'Ruptura', poster: '/r.jpg', alvo: 't2', rotulo: 'Terminar a temporada 2', episodios: eps, ate: '2026-11-07', hora: 20, criadoEm: 1, ultimoAviso: '' }

// ── regras ──
await setDoc(doc(ana, 'maratonas/ana_95396'), plano); ok('quem tem acesso cria o próprio plano')
await nega(setDoc(doc(bia, 'maratonas/ana_95396'), plano), 'não grava o plano de outro')
await nega(setDoc(doc(semBeta, 'maratonas/caio_1'), { ...plano, uid: 'caio', serieId: 1 }), 'sem acesso ao beta não cria')
await nega(setDoc(doc(ana, 'maratonas/ana_2'), { ...plano, serieId: 2, hora: 3 }), 'hora fora das opções')
await nega(setDoc(doc(ana, 'maratonas/ana_3'), { ...plano, serieId: 3, episodios: [] }), 'plano sem episódios')
await nega(setDoc(doc(ana, 'maratonas/ana_9'), { ...plano, serieId: 4 }), 'id que não bate com a série')
await nega(getDoc(doc(bia, 'maratonas/ana_95396')), 'ninguém lê o plano dos outros')
assert.equal((await getDoc(doc(ana, 'maratonas/ana_95396'))).data().nome, 'Ruptura'); ok('o dono lê')

// ── a rotina ──
const enviados = []
const messaging = { sendEachForMulticast: async (m) => { enviados.push(m); return { successCount: m.tokens.length, responses: m.tokens.map(() => ({ success: true })) } } }
await db.doc('usuarios/ana/aparelhos/token-ana').set({ aparelho: 'teste', criadoEm: 1 })
const visto = (e, quando) => db.doc(`usuarios/ana/episodiosVistos/${encodeURIComponent(`serie:95396:s2e${e}`)}`).set({ chave: `serie:95396:s2e${e}`, quando, removido: false })
const em = (iso) => Date.parse(iso) // horário de Brasília: -03:00

let r = await executarMaratonas(db, messaging, console, em('2026-11-05T19:00:00-03:00'))
assert.equal(r.planos, 0); ok('fora da hora do plano: nada')

r = await executarMaratonas(db, messaging, console, em('2026-11-05T20:00:00-03:00'))
assert.equal(r.avisados, 1)
assert.equal(enviados.at(-1).notification.title, 'Ruptura · hoje: T2E1 e E2')
assert.equal(enviados.at(-1).data.link, 'https://mustwatch.com.br/episodio/95396/2/1'); ok('às 20h, o aviso do dia: 2 por dia (6 em 3 dias)')
r = await executarMaratonas(db, messaging, console, em('2026-11-05T20:30:00-03:00'))
assert.equal(r.avisados, 0); ok('não avisa duas vezes no mesmo dia')

// viu 3 na quinta; na sexta, faltam 3 em 2 dias → 2 hoje
await visto(1, em('2026-11-05T21:00:00-03:00')); await visto(2, em('2026-11-05T22:00:00-03:00')); await visto(3, em('2026-11-05T23:00:00-03:00'))
await executarMaratonas(db, messaging, console, em('2026-11-06T20:00:00-03:00'))
assert.equal(enviados.at(-1).notification.title, 'Ruptura · hoje: T2E4 e E5'); ok('na sexta, conta o que viu: E4 e E5')

// sábado: já viu os de hoje → não avisa
await visto(4, em('2026-11-07T10:00:00-03:00')); await visto(5, em('2026-11-07T11:00:00-03:00'))
const antes = enviados.length
await executarMaratonas(db, messaging, console, em('2026-11-07T20:00:00-03:00'))
assert.equal(enviados.length, antes + 1)
assert.equal(enviados.at(-1).notification.title, 'Ruptura · hoje: T2E6'); ok('último dia: avisa o que falta (E6)')

await visto(6, em('2026-11-07T21:00:00-03:00'))
await db.doc('maratonas/ana_95396').update({ ultimoAviso: '' })
await executarMaratonas(db, messaging, console, em('2026-11-08T20:00:00-03:00'))
assert.match(enviados.at(-1).notification.title, /plano cumprido/)
assert.equal((await db.doc('maratonas/ana_95396').get()).exists, false); ok('terminou: avisa e apaga o plano')

await deleteDoc(doc(ana, 'usuarios/ana')).catch(() => {})
console.log('Maratona: tudo certo.')
process.exit(0)
