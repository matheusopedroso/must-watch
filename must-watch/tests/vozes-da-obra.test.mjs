/* "Dubladores desta obra": um cartão por pessoa (utils/vozesDaObra.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cartoesPorDublador, vozDe } from '@/utils/vozesDaObra'

const idDe = (d) => d.id || null
const victoria = { id: 'p1', nome: 'Victoria Dias' }
const pedro = { id: 'p2', nome: 'Pedro Augusto' }
const ana = { nome: 'Ana Sem Id' }

test('quem dubla dois personagens aparece uma vez só, com os dois', () => {
  const cartoes = cartoesPorDublador([
    { ator: { personagem: 'Xin Ran' }, dubladores: [victoria] },
    { ator: { personagem: 'Lei Zhen' }, dubladores: [pedro] },
    { ator: { personagem: '彭小苒' }, dubladores: [victoria] },
  ], idDe)
  assert.deepEqual(cartoes.map((c) => [c.id, c.personagens]), [['p1', ['Xin Ran', '彭小苒']], ['p2', ['Lei Zhen']]])
})

test('personagem com duas vozes: um cartão para cada pessoa; sem id, vale o nome', () => {
  const cartoes = cartoesPorDublador([{ ator: { nome: 'Ator', personagem: '' }, dubladores: [pedro, ana] }], idDe)
  assert.deepEqual(cartoes.map((c) => [c.id, c.personagens]), [['p2', ['Ator']], ['Ana Sem Id', ['Ator']]])
})

test('o texto da voz', () => {
  assert.equal(vozDe([]), '')
  assert.equal(vozDe(['A']), 'voz de A')
  assert.equal(vozDe(['A', 'B']), 'voz de A e B')
  assert.equal(vozDe(['A', 'B', 'C', 'D']), 'voz de A, B e mais 2')
})

test('quem faz a si mesmo (reality): "voz de" leva o nome da pessoa, não "Si mesmo"', () => {
  const grupos = [
    { ator: { nome: 'Rick Harrison', personagem: 'Si mesmo' }, dubladores: [{ nome: 'Guilherme Lopes' }] },
    { ator: { nome: 'Corey Harrison', personagem: 'Self' }, dubladores: [{ nome: 'Mauro Castro' }] },
  ]
  assert.deepEqual(cartoesPorDublador(grupos).map((c) => c.personagens), [['Rick Harrison'], ['Corey Harrison']])
})

test('a dica do cartão: os atores que a pessoa dubla (só o nome, sem repetir)', async () => {
  const { dicaDoCartao } = await import('@/utils/vozesDaObra')
  const [c] = cartoesPorDublador([
    { ator: { nome: 'Ian McShane', personagem: 'Shingo' }, dubladores: [victoria] },
    { ator: { nome: 'Outro', personagem: 'Lee' }, dubladores: [victoria] },
    { ator: { nome: 'Ian McShane', personagem: 'Shingo (jovem)' }, dubladores: [victoria] },
  ], idDe)
  assert.equal(dicaDoCartao(c), 'Com a voz de: Ian McShane e Outro')
  assert.equal(dicaDoCartao({ atores: [{ nome: 'Ian McShane' }] }), 'Com a voz de: Ian McShane')
  assert.equal(dicaDoCartao({ atores: [] }), '')
})

test('ordem: a voz principal de cada ator primeiro; a criança e o outro papel do mesmo seiyū depois', async () => {
  const { ordenarPeloDestaque, destaqueParaGravar } = await import('@/utils/vozesDaObra')
  const d = (nome, versoes = []) => ({ nome, versoes })
  const grupos = [
    { ator: { nome: 'Mayumi Tanaka', personagem: 'Luffy' }, dubladores: [d('Carol', ['v2']), d('Ma Zink', ['v2'])] },
    { ator: { nome: 'Kazuya Nakai', personagem: 'Zoro' }, dubladores: [d('Glauco', ['v2']), d('Ricardo', ['v2'])] },
    { ator: { nome: 'Akemi Okamura', personagem: 'Nami' }, dubladores: [d('Tatiane', ['v1']), d('Outra', ['v2'])] }, // uma por dublagem: as duas são principais
    { ator: { nome: 'Sem Versão', personagem: 'X' }, dubladores: [d('Primeiro'), d('Segundo')] },
  ]
  const nomes = cartoesPorDublador(grupos, (x) => x.nome).map((c) => c.dublador.nome)
  assert.deepEqual(nomes, ['Carol', 'Glauco', 'Tatiane', 'Outra', 'Primeiro', 'Ma Zink', 'Ricardo', 'Segundo'])
  const cartoes = cartoesPorDublador(grupos, (x) => x.nome)
  assert.deepEqual(ordenarPeloDestaque(cartoes, ['Ricardo', 'sumiu', 'Tatiane']).map((c) => c.id).slice(0, 4), ['Ricardo', 'Tatiane', 'Carol', 'Glauco'])
  assert.equal(ordenarPeloDestaque(cartoes, []), cartoes)
  assert.deepEqual(destaqueParaGravar(['a', 'b', 'a', '', 3]), ['a', 'b', '3'])
})

test('o papel anotado ("como Saldeath") aparece no cartão no lugar do personagem do ator', async () => {
  const { papelDaObservacao } = await import('@/utils/vozesDaObra')
  assert.equal(papelDaObservacao('como Saldeath'), 'Saldeath')
  assert.equal(papelDaObservacao('criança; como Gonbe'), 'Gonbe')
  assert.equal(papelDaObservacao('criança'), '')
  const grupos = [{ ator: { nome: 'Kazuya Nakai', personagem: 'Roronoa Zoro' }, dubladores: [{ nome: 'Glauco' }, { nome: 'Ricardo', observacao: 'como Saldeath' }] }]
  const [glauco, ricardo] = cartoesPorDublador(grupos, (x) => x.nome)
  assert.deepEqual(glauco.personagens, ['Roronoa Zoro'])
  assert.deepEqual(ricardo.personagens, ['Saldeath'])
})

test('reimportar: o papel ("como Saldeath") completa a anotação antiga; o resto do que foi gravado prevalece', async () => {
  const { observacaoJunta } = await import('@/utils/listaImportacao')
  assert.equal(observacaoJunta('Saldeath', 'como Saldeath'), 'como Saldeath')
  assert.equal(observacaoJunta(null, 'criança'), 'criança')
  assert.equal(observacaoJunta('escrita à mão', 'criança'), 'escrita à mão')
  assert.equal(observacaoJunta('como Pierre', 'como Saldeath'), 'como Pierre')
  assert.equal(observacaoJunta('', null), null)
})

test('comFotoPrimeiro: quem tem foto vem antes, sem mudar a ordem entre si', async () => {
  const { comFotoPrimeiro } = await import('@/utils/vozesDaObra')
  const cartoes = [{ id: 'a' }, { id: 'b', foto: 1 }, { id: 'c' }, { id: 'd', foto: 1 }]
  assert.deepEqual(comFotoPrimeiro(cartoes, (c) => Boolean(c.foto)).map((c) => c.id), ['b', 'd', 'a', 'c'])
  assert.deepEqual(comFotoPrimeiro([], () => true), [])
})

test('principaisSemFoto: só a voz principal sem foto, entre os primeiros da ordem automática', async () => {
  const { principaisSemFoto } = await import('@/utils/vozesDaObra')
  const cartoes = [
    { id: 'a', principal: true }, { id: 'b', principal: true, foto: 1 }, { id: 'c', principal: false }, { id: 'd', principal: true },
  ]
  const semFoto = (c) => !c.foto
  assert.deepEqual(principaisSemFoto(cartoes, semFoto).map((c) => c.id), ['a', 'd'])
  assert.deepEqual(principaisSemFoto(cartoes, semFoto, 2).map((c) => c.id), ['a'])
})
