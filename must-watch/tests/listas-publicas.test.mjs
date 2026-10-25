import { test } from 'node:test'
import assert from 'node:assert/strict'
import { idPublico, linkListaPublica, copiaPublica, planoPublicas, resumoParaSalvas, ordenarPopulares, MAX_ITENS_PUBLICOS } from '@/utils/listasPublicas'

const item = (i, poster = true) => ({ chave: `filme:${i}`, tipo: 'filme', id: i, titulo: `Filme ${i}`, poster: poster ? `/p${i}.jpg` : null, ano: 2000 + i, nota: 7, genero: 'Ação', adicionado: 1 })

test('id e link públicos', () => {
  assert.equal(idPublico('abc', 'l1'), 'abc_l1')
  assert.equal(linkListaPublica('abc_l1', 'https://mustwatch.com.br'), 'https://mustwatch.com.br/lista/abc_l1')
})

test('cópia pública: enxuta, com capas e sem salvos', () => {
  const lista = { id: 'l1', nome: 'Terror dos anos 80', publica: true, itens: [item(1, false), item(2), item(3), item(4), item(5), item(6)] }
  const c = copiaPublica(lista, 'abc', { nome: 'Matheus', foto: 'https://f/1.jpg' }, 99)
  assert.deepEqual(Object.keys(c.itens[0]).sort(), ['ano', 'chave', 'id', 'poster', 'tipo', 'titulo'])
  assert.deepEqual(c.capas, ['/p2.jpg', '/p3.jpg', '/p4.jpg', '/p5.jpg'])
  assert.equal(c.total, 6)
  assert.equal('salvos' in c, false)
  assert.deepEqual(c.dono, { nome: 'Matheus', foto: 'https://f/1.jpg' })
  assert.equal(copiaPublica({ id: 'x', itens: [] }, 'u').dono.nome, 'Alguém')
  const grande = copiaPublica({ id: 'g', itens: Array.from({ length: 400 }, (_, i) => item(i)) }, 'u')
  assert.equal(grande.itens.length, MAX_ITENS_PUBLICOS)
  assert.equal(grande.total, 400)
})

test('plano: cria ao tornar pública, atualiza se já era, apaga ao tornar privada ou excluir', () => {
  const atual = new Map([
    ['a', { tipo: 'lista', id: 'a', publica: false }],
    ['b', { tipo: 'lista', id: 'b', publica: true }],
    ['c', { tipo: 'lista', id: 'c', publica: true }],
    ['d', { tipo: 'lista', id: 'd', publica: true }],
    ['qv', { tipo: 'quero-ver', id: 'quero-ver' }],
  ])
  const desejados = new Map([
    ['a', { tipo: 'lista', id: 'a', publica: true }],
    ['b', { tipo: 'lista', id: 'b', publica: true }],
    ['c', { tipo: 'lista', id: 'c', publica: false }],
    ['qv', { tipo: 'quero-ver', id: 'quero-ver' }],
  ])
  const plano = planoPublicas(atual, desejados, ['a', 'b', 'c', 'qv'])
  assert.deepEqual(plano.gravar, [{ listaId: 'a', nova: true }, { listaId: 'b', nova: false }])
  assert.deepEqual(plano.apagar.sort(), ['c', 'd'])
})

test('salvas e populares', () => {
  const r = resumoParaSalvas({ nome: 'X', dono: { nome: 'A' }, capas: ['/1', '/2', '/3', '/4', '/5'], total: 9 }, 5)
  assert.deepEqual(r, { nome: 'X', dono: { nome: 'A' }, capa: null, capas: ['/1', '/2', '/3', '/4'], total: 9, salvoEm: 5 })
  // a capa escolhida pelo dono viaja para as Salvas de quem guardou a lista
  const comCapa = resumoParaSalvas({ nome: 'X', capa: '/escolhida', capas: ['/escolhida', '/2'], total: 2 }, 5)
  assert.equal(comCapa.capa, '/escolhida')
  const pop = ordenarPopulares([
    { id: 'a', total: 10, salvos: 2, atualizadoEm: 1 },
    { id: 'b', total: 2, salvos: 50 },
    { id: 'c', total: 5, salvos: 2, atualizadoEm: 9 },
    { id: 'd', total: 5, salvos: 7 },
  ])
  assert.deepEqual(pop.map((l) => l.id), ['d', 'c', 'a'])
})

test('copiaPublica: o banner escolhido vai junto; sem ele, o campo nem existe', () => {
  const sem = copiaPublica({ id: 'x', itens: [] }, 'u')
  assert.equal('banner' in sem, false)
  assert.equal(copiaPublica({ id: 'x', itens: [], banner: '/cena.jpg' }, 'u').banner, '/cena.jpg')
})
