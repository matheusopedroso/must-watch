/* "Quero ver" e listas: regras (utils/listas.js) e a store no aparelho (stores/listas.js), sem Firebase */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createPinia, setActivePinia } from 'pinia'
import {
  MAX_NOME_LISTA, acrescentarSemRepetir, alternarItem, completarEntrada, completarEntradas, copiaDasListas,
  decisaoAoAbrir, nomeExisteEm, novoIdDeLista, validarNomeDeLista,
} from '@/utils/listas'
import { useListasStore } from '@/stores/listas'
import { useContaStore } from '@/stores/conta'

const filme = (id, extra = {}) => ({ chave: `filme:${id}`, tipo: 'filme', id, titulo: `Filme ${id}`, poster: `/p${id}.jpg`, ...extra })
const chaves = (itens) => itens.map((i) => i.chave)
const nova = () => { setActivePinia(createPinia()); return useListasStore() }

/* ─── regras ─────────────────────────────────────────────────────────────────── */

test('nome: "Quero ver" é reservado; repetido não vale (sem diferença de maiúscula), fora a própria lista', () => {
  const listas = [{ id: 'a', nome: 'Terror ' }]
  assert.equal(nomeExisteEm(listas, ' quero VER'), true)
  assert.equal(nomeExisteEm(listas, 'terror'), true)
  assert.equal(nomeExisteEm(listas, 'terror', 'a'), false)
  assert.equal(nomeExisteEm(null, 'x'), false)
  assert.match(novoIdDeLista(), /^l[a-z0-9]+$/)
})

test('validarNomeDeLista: vazio, repetido, teto do plano e o corte em 40 letras', () => {
  const listas = [{ id: 'a', nome: 'A' }, { id: 'b', nome: 'B' }, { id: 'c', nome: 'C' }]
  assert.deepEqual(validarNomeDeLista('  ', listas), { erro: 'Escreva um nome para a lista.' })
  assert.deepEqual(validarNomeDeLista('a', listas), { erro: 'Você já tem uma lista com esse nome.' })
  assert.deepEqual(validarNomeDeLista('a', listas, { ignorarId: 'a' }), { nome: 'a' })
  assert.match(validarNomeDeLista('D', listas, { plano: 'gratis' }).erro, /^O plano Grátis vai até 3 listas\./)
  assert.deepEqual(validarNomeDeLista('D', listas, { plano: 'pro' }), { nome: 'D' })
  assert.equal(validarNomeDeLista('x'.repeat(120), []).nome.length, MAX_NOME_LISTA)
})

test('alternarItem põe no começo ou tira; acrescentarSemRepetir põe no fim, na ordem, sem repetir', () => {
  const itens = alternarItem([{ chave: 'filme:1' }], filme(2))
  assert.deepEqual(chaves(itens), ['filme:2', 'filme:1'])
  assert.equal(itens[0].poster, '/p2.jpg')
  assert.deepEqual(chaves(alternarItem(itens, filme(1))), ['filme:2'])
  assert.deepEqual(chaves(alternarItem(undefined, filme(3))), ['filme:3'])

  const base = [{ chave: 'filme:1' }]
  const r = acrescentarSemRepetir(base, [{ chave: 'filme:1' }, { chave: 'filme:5' }, {}, { chave: 'filme:5' }, { chave: 'filme:4' }])
  assert.equal(r.novas, 2)
  assert.deepEqual(chaves(r.itens), ['filme:1', 'filme:5', 'filme:4'])
  assert.equal(acrescentarSemRepetir(base, [{ chave: 'filme:1' }]).itens, base) // nada novo = a mesma lista
})

test('completarEntrada(s): os detalhes entram; nada mudou = a mesma referência', () => {
  const item = { chave: 'filme:1', poster: null, nota: 6, imdb: null, genero: null }
  const midia = { chave: 'filme:1', poster: '/p.jpg', notaImdb: 7.5, nota: 7, imdb: 'tt1', generos: ['Drama'] }
  assert.deepEqual(completarEntrada(item, midia), { chave: 'filme:1', poster: '/p.jpg', nota: 7.5, imdb: 'tt1', genero: 'Drama' })
  const completo = completarEntrada(item, midia)
  assert.equal(completarEntrada(completo, midia), completo)
  assert.equal(completarEntrada(item, { chave: 'filme:2', poster: 'x' }), item)
  const lista = [completo, { chave: 'filme:9' }]
  assert.equal(completarEntradas(lista, midia), lista)
  assert.notEqual(completarEntradas([item], midia), undefined)
  assert.equal(completarEntradas([item], midia)[0].poster, '/p.jpg')
})

test('decisaoAoAbrir: o banco vale; outra conta sem nada começa vazia; senão o aparelho sobe', () => {
  assert.equal(decisaoAoAbrir({ remotoExiste: true, uidAssociado: 'x', uid: 'u' }), 'banco')
  assert.equal(decisaoAoAbrir({ remotoExiste: false, uidAssociado: 'x', uid: 'u' }), 'limpar')
  assert.equal(decisaoAoAbrir({ remotoExiste: false, uidAssociado: 'u', uid: 'u' }), 'subir')
  assert.equal(decisaoAoAbrir({ remotoExiste: false, uidAssociado: '', uid: 'u' }), 'subir')
})

test('copiaDasListas: mudar depois não altera a cópia', () => {
  const queroVer = [{ chave: 'filme:1' }]
  const listas = [{ id: 'a', itens: [{ chave: 'filme:2' }] }, { id: 'b' }]
  const c = copiaDasListas(queroVer, listas)
  queroVer[0].chave = 'x'
  listas[0].itens[0].chave = 'y'
  assert.equal(c.queroVer[0].chave, 'filme:1')
  assert.equal(c.listas[0].itens[0].chave, 'filme:2')
  assert.deepEqual(c.listas[1].itens, [])
})

/* ─── a store, só no aparelho ────────────────────────────────────────────────── */

test('Quero ver: alternar, remover e importar vários (no fim, sem repetir)', () => {
  const l = nova()
  assert.equal(l.alternarQueroVer(filme(1)), true)
  assert.equal(l.alternarQueroVer(filme(2)), true)
  assert.deepEqual(chaves(l.queroVer), ['filme:2', 'filme:1'])
  assert.equal(l.estaEmQueroVer('filme:1'), true)
  assert.equal(l.alternarQueroVer(filme(1)), false)
  assert.equal(l.estaEmQueroVer('filme:1'), false)
  assert.equal(l.adicionarVariosAoQueroVer([{ chave: 'filme:2' }, { chave: 'filme:3' }, { chave: 'filme:4' }]), 2)
  assert.equal(l.adicionarVariosAoQueroVer([{ chave: 'filme:3' }]), 0)
  assert.deepEqual(chaves(l.queroVer), ['filme:2', 'filme:3', 'filme:4'])
  l.removerDeQueroVer('filme:3')
  assert.deepEqual(chaves(l.queroVer), ['filme:2', 'filme:4'])
})

test('listas: criar (com teto do plano), renomear, pública, itens e excluir', () => {
  const l = nova()
  useContaStore().plano = 'gratis'
  const { lista } = l.criarLista('  Terror  ')
  assert.equal(lista.nome, 'Terror')
  assert.deepEqual(l.criarLista('terror'), { erro: 'Você já tem uma lista com esse nome.' })
  l.criarLista('B')
  l.criarLista('C')
  assert.match(l.criarLista('D').erro, /Grátis vai até 3/)
  assert.deepEqual(l.listas.map((x) => x.nome), ['C', 'B', 'Terror'])
  assert.equal(l.nomeExiste('quero ver'), true)

  assert.deepEqual(l.renomearLista(lista.id, 'b'), { erro: 'Você já tem uma lista com esse nome.' })
  assert.deepEqual(l.renomearLista(lista.id, 'Medo'), {})
  assert.equal(l.listaPorId(lista.id).nome, 'Medo')
  assert.equal(l.listaPorId('nada'), null)

  assert.equal(l.alternarPublica(lista.id), true)
  assert.equal(l.listaPorId(lista.id).publica, true)
  assert.equal(l.alternarPublica(lista.id), false)
  assert.equal(l.alternarPublica('nada'), false)

  assert.equal(l.alternarNaLista(lista.id, filme(1)), true)
  assert.equal(l.alternarNaLista(lista.id, filme(2)), true)
  assert.equal(l.estaNaLista(lista.id, 'filme:1'), true)
  assert.equal(l.estaEmAlgumaLista('filme:2'), true)
  assert.equal(l.alternarNaLista(lista.id, filme(1)), false)
  l.removerDaLista(lista.id, 'filme:2')
  assert.equal(l.estaEmAlgumaLista('filme:2'), false)

  l.excluirLista(lista.id)
  assert.equal(l.listaPorId(lista.id), null)
  assert.equal(l.listas.length, 2)
})

test('capa: escolher, completar a arte e voltar ao automático', () => {
  const l = nova()
  const { lista } = l.criarLista('X')
  l.alternarNaLista(lista.id, filme(1))
  assert.equal(l.definirCapaLista(lista.id, 'filme:1'), 'filme:1')
  l.completarArteDaCapaLista(lista.id, 'filme:1', '/limpa.jpg')
  assert.equal(l.listaPorId(lista.id).capaArte, '/limpa.jpg')
  assert.equal(l.definirCapaLista(lista.id, 'filme:1'), null) // tocar de novo = automático
  assert.equal(l.definirCapaLista(lista.id, 'filme:99'), null) // fora da lista não entra
  assert.equal(l.definirCapaLista('nada', 'filme:1'), null)
})

test('atualizarComDetalhes completa o Quero ver e as listas que têm o título', () => {
  const l = nova()
  const { lista } = l.criarLista('X')
  l.alternarQueroVer(filme(1, { poster: null }))
  l.alternarNaLista(lista.id, filme(1, { poster: null }))
  l.alternarNaLista(lista.id, filme(2))
  const outra = l.listaPorId(lista.id).itens[0] // filme:2 (entrou por último, fica no começo)
  l.atualizarComDetalhes({ chave: 'filme:1', poster: '/novo.jpg', nota: 8, generos: ['Ação'] })
  assert.equal(l.queroVer[0].poster, '/novo.jpg')
  assert.equal(l.listaPorId(lista.id).itens[1].genero, 'Ação')
  assert.equal(l.listaPorId(lista.id).itens[0], outra) // o outro título fica como estava
})

test('decisaoAoAbrir: mudança feita sem internet na mesma conta sobe (não é trocada pelo banco)', () => {
  assert.equal(decisaoAoAbrir({ remotoExiste: true, uidAssociado: 'u', uid: 'u', pendente: true }), 'subir')
  // outra conta: a pendência não vale (não leva as listas de uma conta para outra)
  assert.equal(decisaoAoAbrir({ remotoExiste: true, uidAssociado: 'x', uid: 'u', pendente: true }), 'banco')
  assert.equal(decisaoAoAbrir({ remotoExiste: false, uidAssociado: 'x', uid: 'u', pendente: true }), 'limpar')
  assert.equal(decisaoAoAbrir({ remotoExiste: true, uidAssociado: 'u', uid: 'u', pendente: false }), 'banco')
})

test('tirar com posição e devolver no mesmo lugar (Quero ver ao marcar como visto)', async () => {
  const { tirarComPosicao, devolverNaPosicao } = await import('@/utils/listas')
  const itens = [{ chave: 'a' }, { chave: 'b' }, { chave: 'c' }]
  const { itens: sem, saiu } = tirarComPosicao(itens, 'b')
  assert.deepEqual(sem.map((i) => i.chave), ['a', 'c'])
  assert.deepEqual(saiu, { entrada: { chave: 'b' }, indice: 1 })
  assert.deepEqual(devolverNaPosicao(sem, saiu).map((i) => i.chave), ['a', 'b', 'c'])
  // já voltou: nada muda; lista encolheu: vai para o fim
  assert.equal(devolverNaPosicao(itens, saiu), itens)
  assert.deepEqual(devolverNaPosicao([], { entrada: { chave: 'x' }, indice: 5 }).map((i) => i.chave), ['x'])
  assert.deepEqual(tirarComPosicao(itens, 'z'), { itens, saiu: null })
})
