import { test } from 'node:test'
import assert from 'node:assert/strict'
import { completudeDaDublagem, principaisDoElenco, completudeParaGravar, completudeMudou, MAX_PRINCIPAIS } from '@/utils/completudeDublagem'
import { urlBuscaDublanet } from '@/utils/fichaDublanet'

const elenco = (n) => Array.from({ length: n }, (_, i) => ({ id: i + 1, nome: `Ator ${i + 1}`, personagem: `Papel ${i + 1}` }))

test('completude: os principais, sem participações como "ele mesmo"', () => {
  const lista = [{ id: 1, nome: 'A', personagem: 'Self' }, { id: 2, nome: 'B', personagem: 'Ele mesmo' }, { id: 3, nome: 'C', personagem: '' },
    { id: 4, nome: 'D', personagem: 'Neo' }, { id: 5, nome: 'E', personagem: 'Guard (uncredited)' }]
  assert.deepEqual(principaisDoElenco(lista).map((a) => a.id), [4])
  assert.equal(principaisDoElenco(elenco(30)).length, MAX_PRINCIPAIS)
})

test('completude: incompleta abaixo de 75% ou sem voz num dos 3 primeiros', () => {
  const todos = completudeDaDublagem(elenco(12), () => true)
  assert.deepEqual([todos.com, todos.total, todos.incompleta], [12, 12, false])
  // 10 de 12 (83%), mas falta o protagonista
  const semProtagonista = completudeDaDublagem(elenco(12), (id) => id !== 1 && id !== 12)
  assert.equal(semProtagonista.incompleta, true)
  assert.deepEqual(semProtagonista.faltam.map((a) => a.id), [1, 12])
  // 10 de 12, faltando só coadjuvantes: completa
  assert.equal(completudeDaDublagem(elenco(12), (id) => id <= 10).incompleta, false)
  // 8 de 12 (67%): incompleta
  assert.equal(completudeDaDublagem(elenco(12), (id) => id <= 8).incompleta, true)
  assert.equal(completudeDaDublagem([], () => true).total, 0)
})

test('completude: grava só quando muda', () => {
  const a = completudeParaGravar({ com: 8, total: 12, incompleta: true }, 'Matrix', 1)
  assert.deepEqual(a, { c: 8, t: 12, i: true, titulo: 'Matrix', em: 1 })
  assert.equal(completudeMudou(null, a), true)
  assert.equal(completudeMudou(a, { ...a, em: 99 }), false)
  assert.equal(completudeMudou(a, { ...a, c: 9 }), true)
})

test('DubLanet: a busca pelos títulos dos tópicos da Dublapédia', () => {
  const url = new URL(urlBuscaDublanet('Psicose'))
  assert.equal(url.searchParams.get('keywords'), 'Psicose')
  assert.equal(url.searchParams.get('postthread'), '2')
  assert.deepEqual(url.searchParams.getAll('forums[]'), ['32', '33', '34', '35', '36', '45'])
})
