/* Antes de o admin gravar, perto do limite do dia: services/portaoDeGravacao.js + o ponto de toda gravação (contadorFirestore) */
import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { criarPortao, marcarAutomacao, liberadoAte, voltarAPerguntar, LIBERACAO, JANELA_DA_AUTOMACAO, _reiniciarPortao } from '@/services/portaoDeGravacao'
import { definirPortaoDeGravacao, envolverComContagem } from '@/services/contadorFirestore'

const PERTO = { leituras: 0, gravacoes: 15_500, exclusoes: 0 }
const LONGE = { leituras: 100, gravacoes: 300, exclusoes: 0 }

function portao({ uso = PERTO, resposta = true, relogio = { t: 1_000_000 } } = {}) {
  const perguntas = []
  const conferir = criarPortao({
    uso: async () => uso,
    perguntar: async (p) => { perguntas.push(p); return resposta },
    agora: () => relogio.t,
  })
  return { conferir, perguntas, relogio }
}

beforeEach(() => { _reiniciarPortao(); definirPortaoDeGravacao(null) })

test('com cota sobrando, grava sem perguntar', async () => {
  const p = portao({ uso: LONGE })
  assert.equal(await p.conferir(), true)
  assert.equal(p.perguntas.length, 0)
})

test('perto do limite: pergunta; "Continuar" libera por 30 min', async () => {
  const p = portao()
  assert.equal(await p.conferir({ caminhos: ['dublagens/filme:1'] }), true)
  assert.equal(p.perguntas.length, 1)
  assert.match(p.perguntas[0].mensagem, /dublagens\/filme:1/)
  assert.equal(liberadoAte.value, p.relogio.t + LIBERACAO)
  p.relogio.t += LIBERACAO - 1
  assert.equal(await p.conferir(), true)
  assert.equal(p.perguntas.length, 1)
  p.relogio.t += 2
  await p.conferir()
  assert.equal(p.perguntas.length, 2)
})

test('"perguntar de novo" (a barra) desfaz a liberação', async () => {
  const p = portao()
  await p.conferir()
  voltarAPerguntar()
  assert.equal(liberadoAte.value, 0)
  await p.conferir()
  assert.equal(p.perguntas.length, 2)
})

test('gravação pessoal do admin (visto, nota, listas) não pergunta; num lote misto, só o do catálogo aparece', async () => {
  const p = portao()
  assert.equal(await p.conferir({ caminhos: ['usuarios/u1/configuracoes/uso'] }), true)
  assert.equal(await p.conferir({ caminhos: ['avaliacoesPublicas/x', 'listasPublicas/y'] }), true)
  assert.equal(p.perguntas.length, 0)
  await p.conferir({ caminhos: ['usuarios/u1/a', 'dubladores/1', 'dubladores/2'] })
  assert.match(p.perguntas[0].mensagem, /\(dubladores\/1 e mais 1\)/)
})

test('"Agora não": recusa, e as gravações seguintes da mesma ação também (sem nova pergunta)', async () => {
  const p = portao({ resposta: false })
  assert.equal(await p.conferir(), false)
  assert.equal(await p.conferir(), false)
  assert.equal(p.perguntas.length, 1)
  p.relogio.t += 10_000 // outra ação, depois: pergunta de novo
  assert.equal(await p.conferir(), false)
  assert.equal(p.perguntas.length, 2)
})

test('várias gravações juntas esperam a mesma pergunta', async () => {
  const p = portao()
  const r = await Promise.all([p.conferir(), p.conferir(), p.conferir()])
  assert.deepEqual(r, [true, true, true])
  assert.equal(p.perguntas.length, 1)
})

test('ferramenta em lote rodando (marcarAutomacao): passa sem pergunta; parada há 5 min, volta a perguntar', async () => {
  const p = portao()
  marcarAutomacao(p.relogio.t)
  assert.equal(await p.conferir(), true)
  assert.equal(p.perguntas.length, 0)
  p.relogio.t += JANELA_DA_AUTOMACAO + 1
  await p.conferir()
  assert.equal(p.perguntas.length, 1)
})

// um Firestore de mentira: só registra o que foi gravado
function fsDeMentira(gravados) {
  const ref = (path) => ({ path })
  const lote = () => {
    const ops = []
    return { set: (r) => ops.push(r.path), update: (r) => ops.push(r.path), delete: (r) => ops.push(r.path), commit: async () => { gravados.push(...ops) } }
  }
  return {
    ref,
    fs: {
      getDoc: async () => ({}), getDocs: async () => ({ size: 0 }),
      setDoc: async (r) => { gravados.push(r.path) }, updateDoc: async (r) => { gravados.push(r.path) },
      deleteDoc: async (r) => { gravados.push(r.path) }, addDoc: async (r) => { gravados.push(r.path) },
      writeBatch: lote,
      runTransaction: async (_db, fn) => fn({ get: async () => ({}), set() {}, update() {}, delete() {} }),
    },
  }
}

test('toda gravação do app passa pelo portão: recusou, nada é gravado (erro mw/cota); leitura não pergunta', async () => {
  const gravados = []
  const { fs, ref } = fsDeMentira(gravados)
  const c = envolverComContagem(fs)
  const pedidos = []
  definirPortaoDeGravacao(async ({ caminhos }) => { pedidos.push(caminhos); return false })
  await c.getDoc(ref('dublagens/a'))
  assert.equal(pedidos.length, 0)
  await assert.rejects(c.setDoc(ref('dublagens/a'), {}), { code: 'mw/cota' })
  await assert.rejects(c.updateDoc(ref('pessoas/1'), {}), { code: 'mw/cota' })
  const l = c.writeBatch()
  l.set(ref('dubladores/1'), {}); l.update(ref('dubladores/2'), {})
  await assert.rejects(l.commit(), { code: 'mw/cota' })
  assert.deepEqual(gravados, [])
  assert.deepEqual(pedidos, [['dublagens/a'], ['pessoas/1'], ['dubladores/1', 'dubladores/2']])
})

test('sem portão (quem não é admin) ou liberado: grava normalmente', async () => {
  const gravados = []
  const { fs, ref } = fsDeMentira(gravados)
  const c = envolverComContagem(fs)
  await c.setDoc(ref('listas/x'), {})
  definirPortaoDeGravacao(async () => true)
  await c.deleteDoc(ref('dublagens/b'))
  const l = c.writeBatch()
  l.set(ref('dubladores/1'), {})
  await l.commit()
  assert.deepEqual(gravados, ['listas/x', 'dublagens/b', 'dubladores/1'])
})
