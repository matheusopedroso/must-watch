/*
 * Bolão do Oscar de ponta a ponta, no emulador do Firestore: as funções de verdade (functions/bolao.js)
 * e as regras de verdade (firestore.rules), com o relógio andando do "antes dos indicados" até depois
 * da cerimônia. A edição é a do Oscar 2026 (tests/fixtures/oscar-2026.json) fazendo o papel da de 2027.
 *   npm run teste:bolao     (sobe o emulador, roda e desliga; não toca no banco de verdade)
 * Precisa do Java 21 (como o npm run emulador, ver EMULADOR.md).
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { categoriasDoBolao } from '@/utils/bolao'

process.env.GCLOUD_PROJECT = 'demo-mw'
process.env.FIRESTORE_EMULATOR_HOST ||= '127.0.0.1:8080'
const RAIZ = `${process.cwd()}/`
const require = createRequire(`${RAIZ}functions/index.js`)
const requireApp = createRequire(`${RAIZ}package.json`)
const { initializeApp } = requireApp('firebase/app')
const { connectFirestoreEmulator, doc, getDoc, getFirestore, setDoc } = requireApp('firebase/firestore')
const realNow = Date.now.bind(Date)
let relogio = null
Date.now = () => (relogio ?? realNow())
const quando = (iso) => { relogio = Date.parse(iso) }

const fns = require('./index.js')
const { apurar, avisar } = require('./bolao.js')
const { precisaLembrete, mensagemLembrete, mensagemResultado } = require('./gerado/dublagem.cjs')
const { getFirestore: adminDb } = require('firebase-admin/firestore')
const db = adminDb()

const EDICAO = JSON.parse(readFileSync(`${RAIZ}tests/fixtures/oscar-2026.json`, 'utf8'))
const cats = categoriasDoBolao(EDICAO)
const venc = (chave) => cats.find((c) => c.chave === chave).indicados.find((i) => i.venceu).id
const outro = (chave) => cats.find((c) => c.chave === chave).indicados.find((i) => !i.venceu).id

const pessoa = (uid, nome, token = { testador: true }) => ({ uid, token: { ...token, name: nome, picture: `https://foto/${uid}` } })
const A = pessoa('ana', 'Ana'), B = pessoa('bia', 'Bia'), C = pessoa('caio', 'Caio', {}), D = pessoa('duda', 'Duda')
const chamar = (fn, auth, data) => fns[fn].run({ auth, data, rawRequest: {} })
const falha = async (promessa, codigo, texto) => {
  await assert.rejects(promessa, (e) => { assert.equal(e.code, codigo, e.message); if (texto) assert.match(e.message, texto); return true })
}
let passos = 0
const ok = (t) => { passos += 1; console.log('  ✓', t) }

await fetch('http://127.0.0.1:8080/emulator/v1/projects/demo-mw/databases/(default)/documents', { method: 'DELETE' }) // banco limpo

// ── antes dos indicados ──
quando('2026-12-01T12:00:00-03:00')
await falha(chamar('bolaoSalvar', A, { ano: 2027, palpites: { filme: 'x' } }), 'failed-precondition', /abrem quando/); ok('antes dos indicados: não salva')
const { codigo } = await chamar('bolaoGrupo', A, { ano: 2027, acao: 'criar', nome: '  Família   Silva ' })
assert.match(codigo, /^[A-HJ-NP-Z2-9]{6}$/); ok(`grupo criado antes dos indicados (${codigo})`)
assert.equal((await chamar('bolaoGrupo', B, { ano: 2027, acao: 'entrar', codigo: codigo.toLowerCase() })).nome, 'Família Silva'); ok('Bia entra pelo código (minúsculo vale)')
assert.equal((await chamar('bolaoGrupo', B, { ano: 2027, acao: 'entrar', codigo })).jaEstava, true); ok('entrar de novo: "já estava", sem duplicar')
await falha(chamar('bolaoGrupo', C, { ano: 2027, acao: 'entrar', codigo }), 'permission-denied'); ok('sem acesso ao beta: não entra')
await falha(chamar('bolaoGrupo', D, { ano: 2027, acao: 'entrar', codigo: 'ZZZZZZ' }), 'not-found'); ok('código que não existe: não achei')
await falha(chamar('bolaoGrupo', D, { ano: 2027, acao: 'criar', nome: 'x' }), 'invalid-argument'); ok('nome curto: recusa')
await chamar('bolaoGrupo', D, { ano: 2027, acao: 'entrar', codigo })
let g = (await db.doc(`bolaoGrupos/${codigo}`).get()).data()
assert.deepEqual(g.membrosIds.sort(), ['ana', 'bia', 'duda']); assert.equal(g.membros.bia.nome, 'Bia'); ok('grupo com 3, nome e foto de cada um')

// ── aberto ──
quando('2027-02-10T12:00:00-03:00')
const pa = { filme: venc('filme'), direcao: venc('direcao'), atriz: venc('atriz'), som: venc('som'), inventada: 'x', ator: 42 }
const r = await chamar('bolaoSalvar', A, { ano: 2027, palpites: pa })
assert.deepEqual(Object.keys(r.palpites).sort(), ['atriz', 'direcao', 'filme', 'som']); ok('Ana salva; lixo fica de fora')
await chamar('bolaoSalvar', B, { ano: 2027, palpites: { filme: outro('filme'), direcao: venc('direcao'), ator: venc('ator') } }); ok('Bia salva')
await chamar('bolaoSalvar', D, { ano: 2027, palpites: { filme: venc('filme') } }); ok('Duda salva')
await chamar('bolaoSalvar', D, { ano: 2027, palpites: { filme: venc('filme'), 'roteiro-original': venc('roteiro-original') } }); ok('Duda muda o palpite (sobrescreve)')
await chamar('bolaoSalvar', A, { ano: 2027, palpites: { ...pa, som: undefined, roteiro: undefined } })
assert.equal((await db.doc('bolao/2027/palpites/ana').get()).data().palpites.som, undefined); ok('Ana desmarca uma categoria: some do banco')
await chamar('bolaoSalvar', A, { ano: 2027, palpites: pa })
const docA = (await db.doc('bolao/2027/palpites/ana').get()).data()
assert.equal(docA.nome, 'Ana'); assert.deepEqual(docA.grupos, [codigo]); ok('o palpite guarda nome, foto e os grupos')

// ── as regras, pelo SDK do app ──
const cliente = (uid, token) => {
  const app = initializeApp({ projectId: 'demo-mw', apiKey: 'x' }, `c-${uid}-${Math.random()}`)
  const f = getFirestore(app)
  connectFirestoreEmulator(f, '127.0.0.1', 8080, { mockUserToken: { user_id: uid, sub: uid, ...token } })
  return f
}
const fa = cliente('ana', { testador: true }), fc = cliente('caio', {}), fx = cliente('xis', { testador: true })
assert.equal((await getDoc(doc(fa, 'bolao/2027/palpites/ana'))).data().nome, 'Ana'); ok('regras: o dono lê o próprio palpite')
await assert.rejects(getDoc(doc(fa, 'bolao/2027/palpites/bia'))); ok('regras: não lê o palpite dos outros')
await assert.rejects(setDoc(doc(fa, 'bolao/2027/palpites/ana'), { palpites: {} })); ok('regras: ninguém grava o palpite direto (só a função)')
assert.equal((await getDoc(doc(fa, `bolaoGrupos/${codigo}`))).data().nome, 'Família Silva'); ok('regras: o membro lê o grupo')
await assert.rejects(getDoc(doc(fx, `bolaoGrupos/${codigo}`))); ok('regras: quem não é do grupo não lê')
await assert.rejects(setDoc(doc(fa, `bolaoGrupos/${codigo}`), { nome: 'hack' }, { merge: true })); ok('regras: membro não muda o grupo')

// ── 2 h antes: o lembrete no celular (o envio de verdade, ao FCM, fica de fora: um carteiro falso) ──
quando('2027-03-14T19:00:00-03:00')
await db.doc('avisosPush/ana').set({ ativo: true, tipos: {} })
await db.doc('avisosPush/bia').set({ ativo: true, tipos: { bolao: false } })
await db.doc('usuarios/ana/aparelhos/tok-ana').set({ aparelho: 'teste' })
await db.doc('usuarios/bia/aparelhos/tok-bia').set({ aparelho: 'teste' })
const cartas = []
const carteiro = { sendEachForMulticast: async (m) => { cartas.push(m); return { successCount: m.tokens.length, responses: m.tokens.map(() => ({ success: true })) } } }
const todos = (await db.collection('bolao/2027/palpites').get()).docs.map((d) => ({ uid: d.id, ...d.data() }))
const lembrete = (p) => (precisaLembrete(p.palpites) ? mensagemLembrete(p.palpites) : null)
assert.equal((await avisar(db, carteiro, 2027, 'lembrete', todos, lembrete)).enviados, 1)
assert.deepEqual(cartas.map((c) => c.tokens), [['tok-ana']]); assert.match(cartas[0].notification.body, /^Faltam 7 categorias principais/)
ok('lembrete: só a Ana (a Bia desligou o aviso do bolão; a Duda não ligou os avisos)')
assert.equal((await avisar(db, carteiro, 2027, 'lembrete', todos, lembrete)).jaFoi, true); assert.equal(cartas.length, 1); ok('lembrete: a rodada seguinte não repete')

// ── fechou ──
quando('2027-03-14T21:00:00-03:00')
await falha(chamar('bolaoSalvar', A, { ano: 2027, palpites: {} }), 'failed-precondition', /fecharam/); ok('na hora da cerimônia: não salva mais')
await falha(chamar('bolaoApurarAgora', A, { ano: 2027 }), 'permission-denied'); ok('apurar agora: só o admin')
quando('2027-03-14T23:30:00-03:00')
const { participantes, apuradas, grupos } = await apurar(db, 2027, 'x', async () => EDICAO)
const res = { participantes, apuradas, grupos }
assert.deepEqual(res, { participantes: 3, apuradas: Object.keys(EDICAO.categorias.filter((c) => c.indicados.some((i) => i.v))).length, grupos: 1 }); ok(`apuração: ${res.participantes} participantes, ${res.apuradas} categorias`)
const placar = (await db.doc('bolao/2027').get()).data()
assert.deepEqual(placar.ranking.map((l) => [l.nome, l.pontos, l.acertos, l.posicao]), [['Ana', 12, 4, 1], ['Duda', 7, 2, 2], ['Bia', 6, 2, 3]]); ok('placar geral: Ana 12, Duda 7, Bia 6')
const rank = (await db.doc('bolao/2027').get()).data().ranking
await avisar(db, carteiro, 2027, 'resultado', rank, (l) => mensagemResultado(l, rank.length))
assert.equal(cartas.at(-1).notification.body, 'Você ficou em 1º lugar, com 12 pontos!'); assert.equal(cartas.at(-1).data.link, '/bolao/2027'); ok('resultado: "Você ficou em 1º lugar, com 12 pontos!"')
assert.equal((await getDoc(doc(fa, 'bolao/2027'))).data().participantes, 3); ok('regras: quem tem acesso lê o placar geral')
await assert.rejects(getDoc(doc(fc, 'bolao/2027'))); ok('regras: sem acesso, não lê o placar')
assert.deepEqual((({ pontos, posicao }) => ({ pontos, posicao }))((await db.doc('bolao/2027/palpites/bia').get()).data()), { pontos: 6, posicao: 3 }); ok('a posição de cada um no próprio palpite')
g = (await getDoc(doc(fa, `bolaoGrupos/${codigo}`))).data()
assert.deepEqual(g.placar.map((l) => l.nome), ['Ana', 'Duda', 'Bia']); assert.equal(g.placar[2].palpites.ator, venc('ator')); ok('placar do grupo com os palpites de todos (lido pelo membro)')
const res2 = await apurar(db, 2027, 'x', async () => EDICAO)
assert.equal(res2.participantes, 3); ok('apurar de novo: o mesmo resultado (sem regravar quem não mudou)')

// ── sair ──
await chamar('bolaoGrupo', B, { ano: 2027, acao: 'sair', codigo })
assert.deepEqual((await db.doc(`bolaoGrupos/${codigo}`).get()).data().membrosIds.sort(), ['ana', 'duda']); ok('Bia sai do grupo')
assert.deepEqual((await db.doc('bolao/2027/palpites/bia').get()).data().grupos, []); ok('e o grupo sai da lista dela')
await chamar('bolaoGrupo', A, { ano: 2027, acao: 'sair', codigo }); await chamar('bolaoGrupo', D, { ano: 2027, acao: 'sair', codigo })
assert.equal((await db.doc(`bolaoGrupos/${codigo}`).get()).exists, false); ok('o último a sair apaga o grupo')

console.log(`\n${passos} passos ok`)
process.exit(0)
