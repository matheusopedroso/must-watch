/*
 * "Vamos ver juntos?" contra as regras de verdade (firestore.rules), no emulador do Firestore:
 * quem cria, quem lê, a resposta uma vez só, nos limites e antes de vencer.
 *   npm run teste:juntos     (sobe o emulador, roda e desliga; não toca no banco de verdade)
 */
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const requireApp = createRequire(`${process.cwd()}/package.json`)
const { initializeApp } = requireApp('firebase/app')
const { collection, connectFirestoreEmulator, deleteDoc, doc, getDoc, getDocs, getFirestore, setDoc, updateDoc } = requireApp('firebase/firestore')

const cliente = (uid, token = {}) => {
  const app = initializeApp({ projectId: 'demo-mw', apiKey: 'x' }, `c-${uid}-${Math.random()}`)
  const f = getFirestore(app)
  connectFirestoreEmulator(f, '127.0.0.1', 8080, uid ? { mockUserToken: { user_id: uid, sub: uid, ...token } } : undefined)
  return f
}
const ok = (t) => console.log(`  ✔ ${t}`)
const nega = (p, t) => assert.rejects(p, (e) => /PERMISSION_DENIED|permission/i.test(e.code + e.message)).then(() => ok(t))

const dono = cliente('dono', { testador: true })
const semBeta = cliente('caio')
const visitante = cliente('anon1')
const outro = cliente('anon2')
const ninguem = cliente(null)

const agora = Date.now()
const opcoes = [{ chave: 'filme:1', tipo: 'filme', id: 1, titulo: 'Um', poster: '/1.jpg', ano: '2020' }]
const novo = (extra = {}) => ({ dono: 'dono', nomeDono: 'Matheus', criadoEm: agora, expiraEm: agora + 7 * 86400000, streamingsDono: [8], opcoes, resposta: null, ...extra })

await setDoc(doc(dono, 'juntos/a'), novo()); ok('quem tem acesso ao beta cria')
await nega(setDoc(doc(semBeta, 'juntos/b'), novo({ dono: 'caio' })), 'sem acesso ao beta não cria')
await nega(setDoc(doc(dono, 'juntos/c'), novo({ dono: 'outro' })), 'não cria em nome de outro')
await nega(setDoc(doc(dono, 'juntos/d'), novo({ expiraEm: agora + 30 * 86400000 })), 'não cria com prazo longo')
await nega(setDoc(doc(dono, 'juntos/e'), novo({ resposta: { nome: 'x', streamings: [], topa: [], em: 1 } })), 'não cria já respondido')
await nega(setDoc(doc(dono, 'juntos/f'), novo({ opcoes: [] })), 'não cria sem títulos')
await nega(setDoc(doc(dono, 'juntos/g'), novo({ extra: 1 })), 'não cria com campo a mais')

assert.equal((await getDoc(doc(ninguem, 'juntos/a'))).data().nomeDono, 'Matheus'); ok('qualquer um com o link lê')
await nega(getDocs(collection(dono, 'juntos')), 'ninguém lista a coleção (nem quem tem acesso)')

const resposta = { nome: 'Ana', streamings: [8, 337], topa: ['filme:1'], em: agora }
await nega(updateDoc(doc(ninguem, 'juntos/a'), { resposta }), 'sem conta nenhuma não responde')
await nega(updateDoc(doc(visitante, 'juntos/a'), { resposta, nomeDono: 'Hacker' }), 'não mexe em outro campo')
await nega(updateDoc(doc(visitante, 'juntos/a'), { resposta: { ...resposta, nome: 'x'.repeat(41) } }), 'nome grande demais')
await nega(updateDoc(doc(visitante, 'juntos/a'), { resposta: { ...resposta, topa: Array(25).fill('filme:1') } }), 'topa grande demais')
await nega(updateDoc(doc(visitante, 'juntos/a'), { resposta: { ...resposta, extra: 1 } }), 'campo a mais na resposta')
await updateDoc(doc(visitante, 'juntos/a'), { resposta }); ok('o visitante (conta anônima) responde')
await nega(updateDoc(doc(outro, 'juntos/a'), { resposta: { ...resposta, nome: 'Bia' } }), 'responde uma vez só')

await setDoc(doc(dono, 'juntos/venceu'), novo({ expiraEm: agora - 1000 }))
await nega(updateDoc(doc(visitante, 'juntos/venceu'), { resposta }), 'vencido não aceita resposta')

await nega(deleteDoc(doc(visitante, 'juntos/a')), 'só o dono apaga')
await deleteDoc(doc(dono, 'juntos/a')); ok('o dono apaga')
console.log('Juntos: tudo certo.')
process.exit(0)
