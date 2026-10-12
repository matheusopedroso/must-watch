/* Listas × Firestore: abrir, trocar de conta, sair, a fila de gravação (stores/sincroniaListas.js), com um banco em memória */
import { test, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { createPinia, setActivePinia } from 'pinia'
import { useListasStore } from '@/stores/listas'
import { useConfigStore } from '@/stores/config'
import { banco, desligarBancoDeTeste, ligarBancoDeTeste } from '@/services/firebase'

const filme = (id) => ({ chave: `filme:${id}`, tipo: 'filme', id, titulo: `Filme ${id}`, poster: `/p${id}.jpg` })
const chaves = (itens) => itens.map((i) => i.chave)
/* o aparelho guarda de qual conta são as listas: entre testes, um aparelho "novo" */
const nova = () => { setActivePinia(createPinia()); return useListasStore() }
const esperar = () => new Promise((ok) => setTimeout(ok, 20))
afterEach(desligarBancoDeTeste)

test('sem Firebase: nada é lido nem gravado', async () => {
  const l = nova()
  await l.inicializarFirebase()
  l.alternarQueroVer(filme(1))
  assert.deepEqual(chaves(l.queroVer), ['filme:1'])
  assert.equal(l.uidDono(), null)
})

test('conta nova: o que está no aparelho sobe e passa a ser dela', async () => {
  ligarBancoDeTeste()
  const l = nova()
  l.alternarQueroVer(filme(1)) // antes de abrir: não grava
  assert.deepEqual(banco.gravacoes, [])
  await l.inicializarFirebase()
  assert.deepEqual(banco.leituras, ['listas'])
  assert.deepEqual(banco.gravacoes, ['salvar listas'])
  assert.deepEqual(chaves(banco.listas.queroVer), ['filme:1'])
  assert.equal(l.uidDono(), 'u1')
})

test('a conta já tem listas no banco: elas valem', async () => {
  ligarBancoDeTeste({ listas: { queroVer: [filme(7)], listas: [{ id: 'a', nome: 'Banco', itens: [filme(8)] }] } })
  const l = nova()
  l.alternarQueroVer(filme(1))
  await l.inicializarFirebase()
  assert.deepEqual(chaves(l.queroVer), ['filme:7'])
  assert.equal(l.listas[0].nome, 'Banco')
  assert.deepEqual(banco.gravacoes, [])
})

test('cada mudança grava a cópia daquele momento, em fila, com o nome do perfil', async () => {
  ligarBancoDeTeste({ listas: { queroVer: [], listas: [] } })
  const l = nova()
  useConfigStore().perfil = { nome: 'Ana', sobrenome: 'Lima' }
  await l.inicializarFirebase()
  const { lista } = l.criarLista('X')
  l.alternarNaLista(lista.id, filme(1))
  l.alternarQueroVer(filme(2))
  await esperar()
  assert.deepEqual(banco.gravacoes, ['salvar listas', 'salvar listas', 'salvar listas'])
  assert.deepEqual(chaves(banco.listas.listas[0].itens), ['filme:1'])
  assert.deepEqual(banco.listas.identidade, { nome: 'Ana Lima' })
})

test('gravação que falha não trava a fila', async () => {
  ligarBancoDeTeste({ listas: { queroVer: [], listas: [] } })
  const l = nova()
  await l.inicializarFirebase()
  banco.falhar = true
  const erro = console.error
  console.error = () => {}
  l.alternarQueroVer(filme(1))
  await esperar()
  console.error = erro
  banco.falhar = false
  l.alternarQueroVer(filme(2))
  await esperar()
  assert.deepEqual(banco.gravacoes, ['salvar listas'])
  assert.deepEqual(chaves(banco.listas.queroVer), ['filme:2', 'filme:1'])
})

test('abrir o título só grava se os detalhes mudaram alguma entrada', async () => {
  ligarBancoDeTeste({ listas: { queroVer: [filme(1)], listas: [] } })
  const l = nova()
  await l.inicializarFirebase()
  l.atualizarComDetalhes({ chave: 'filme:1', poster: '/p1.jpg' }) // igual: nada a gravar
  l.atualizarComDetalhes({ chave: 'filme:9', poster: '/x.jpg' }) // nem está nas listas
  await esperar()
  assert.deepEqual(banco.gravacoes, [])
  l.atualizarComDetalhes({ chave: 'filme:1', poster: '/p1.jpg', generos: ['Drama'] })
  await esperar()
  assert.deepEqual(banco.gravacoes, ['salvar listas'])
  assert.equal(banco.listas.queroVer[0].genero, 'Drama')
})

test('outra conta sem nada no banco começa vazia; sair da conta limpa o aparelho', async () => {
  ligarBancoDeTeste()
  const l = nova()
  await l.inicializarFirebase() // u1 vira dona do aparelho
  l.alternarQueroVer(filme(1))
  await esperar()

  ligarBancoDeTeste({ uid: 'u2' })
  await l.inicializarFirebase(true)
  assert.deepEqual(l.queroVer, [])
  assert.equal(l.uidDono(), 'u2')

  l.alternarQueroVer(filme(3))
  await esperar()
  banco.uid = null
  await l.inicializarFirebase(true)
  assert.deepEqual(l.queroVer, [])
  assert.equal(l.uidDono(), null)
})
