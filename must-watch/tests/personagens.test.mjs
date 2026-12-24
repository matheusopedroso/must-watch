/* Busca por personagem: o índice do servidor e a leitura no app */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { juntarPartes, normalizarNome, palavrasDoNome, parteDaBusca, parteDoPrefixo, personagensDaBusca } from '@/utils/personagens'

const require = createRequire(import.meta.url)
const servidor = require('../functions/personagens.js')
const doc = (id, dados) => ({ id, dados })

const dubladores = [
  doc('101', { nome: 'Carlos Alberto', obras: {
    'serie:456|1': { chave: 'serie:456', titulo: 'Os Simpsons', poster: '/s.jpg', ano: 1989, atorNome: 'Dan Castellaneta', personagem: 'Homer Simpson (voz)' },
    'filme:35|1': { chave: 'filme:35', titulo: 'Os Simpsons: O Filme', poster: '/f.jpg', ano: 2007, atorNome: 'Dan Castellaneta', personagem: 'Homer Simpson' },
  } }),
  doc('102', { nome: "Waldyr Sant'anna", obras: {
    'serie:456|1': { chave: 'serie:456', titulo: 'Os Simpsons', poster: '/s.jpg', ano: 1989, atorNome: 'Dan Castellaneta', personagem: 'Homer Simpson' },
  } }),
  doc('103', { nome: 'Wendel Bezerra', obras: {
    'serie:12971|1': { chave: 'serie:12971', titulo: 'Dragon Ball Z', poster: '/d.jpg', ano: 1989, atorNome: 'Masako Nozawa', personagem: 'Goku / Son Goku' },
    'filme:9|1': { chave: 'filme:9', titulo: 'Documentário', atorNome: 'X', personagem: 'Ele mesmo' }, // não é personagem
  } }),
  doc('104', { nome: 'Desativado', desativado: true, obras: { 'filme:1|1': { chave: 'filme:1', titulo: 'X', personagem: 'Homer' } } }),
]

test('app e servidor normalizam e escolhem a parte igual', () => {
  for (const nome of ['Homer Simpson (voz)', 'HÓMER  SIMPSON', 'Son Goku / Kakarotto', "Dra. Ann O'Neil"]) {
    assert.equal(normalizarNome(nome), servidor.normalizarNome(nome))
    assert.deepEqual(palavrasDoNome(nome), servidor.palavrasDoNome(nome))
  }
  for (const pre of ['ho', 'si', 'go', 'zz']) assert.equal(parteDoPrefixo(pre, 7), servidor.parteDoPrefixo(pre, 7))
  assert.deepEqual(palavrasDoNome('O Senhor dos Anéis'), ['senhor', 'aneis'])
})

test('o índice: um papel por personagem × obra × voz, em toda parte de cada palavra; sem "ele mesmo" nem desativado', () => {
  const r = servidor.montarPersonagens(dubladores, 5, 400) // alvo pequeno: força várias partes
  assert.equal(r.principal.total, 4)
  assert.ok(r.principal.partes > 1)
  const todos = r.partes.flatMap((p) => JSON.parse(p.itens).map((i) => i[0]))
  assert.ok(!todos.includes('Ele mesmo'))
  assert.equal(todos.filter((n) => n === 'Homer Simpson').length >= 3, true) // 3 papéis, cada um na parte de "ho" e na de "si"
})

test('no app: a parte certa acha por qualquer palavra, junta as vozes e ordena', () => {
  const r = servidor.montarPersonagens(dubladores, 5, 400)
  const buscar = (texto) => {
    const alvo = parteDaBusca(texto, r.principal.partes)
    return personagensDaBusca(r.partes[alvo.parte], texto)
  }
  const homer = buscar('homer')
  assert.deepEqual(homer.map((p) => [p.obra.titulo, p.vozes.map((v) => v.nome)]), [
    ['Os Simpsons', ['Carlos Alberto', "Waldyr Sant'anna"]], // nome igual; mais vozes primeiro
    ['Os Simpsons: O Filme', ['Carlos Alberto']],
  ])
  assert.equal(homer[0].personagem, 'Homer Simpson')
  assert.deepEqual(homer[0].obra, { chave: 'serie:456', tipo: 'serie', id: 456, titulo: 'Os Simpsons', poster: '/s.jpg', ano: '1989' })
  assert.deepEqual(buscar('simpson').length, 2)          // pela 2ª palavra
  assert.deepEqual(buscar('hom simp').length, 2)          // começos de palavra
  assert.deepEqual(buscar('goku').map((p) => p.vozes[0].nome), ['Wendel Bezerra'])
  assert.deepEqual(buscar('homer flanders'), [])
  assert.equal(parteDaBusca('de a', 3), null)             // só palavras vazias
  assert.deepEqual(personagensDaBusca(null, 'homer'), [])
})

test('no app: sem nada exato, acha com uma letra de diferença (palavras de 4+ letras)', () => {
  const r = servidor.montarPersonagens(dubladores, 5, 400)
  const buscar = (texto) => {
    const alvo = parteDaBusca(texto, r.principal.partes)
    return personagensDaBusca(r.partes[alvo.parte], texto)
  }
  assert.deepEqual(buscar('Homr Simpsom').map((p) => p.obra.titulo), ['Os Simpsons', 'Os Simpsons: O Filme'])
  assert.deepEqual(buscar('simpsom').length, 2)
  assert.deepEqual(buscar('gokuu').map((p) => p.vozes[0].nome), ['Wendel Bezerra'])
  assert.deepEqual(buscar('hom'), buscar('homer')) // o exato continua igual
  assert.deepEqual(buscar('xyzw'), [])
})

test('parte grande demais segue em continuações, e o app junta tudo de volta', () => {
  const inteiro = servidor.montarPersonagens(dubladores, 5, 1_000_000)
  const dividido = servidor.montarPersonagens(dubladores, 5, 1_000_000, 150) // limite minúsculo: força continuações
  assert.equal(dividido.principal.partes, 1)
  assert.ok(dividido.partes[0].extras >= 1)
  assert.equal(dividido.continuacoes[0].length, dividido.partes[0].extras)
  assert.deepEqual(dividido.principal.continuacoes, dividido.continuacoes[0].map((_, k) => `0-${k + 1}`))
  const junto = juntarPartes([dividido.partes[0], ...dividido.continuacoes[0]])
  for (const busca of ['homer', 'goku', 'simpson']) assert.deepEqual(personagensDaBusca(junto, busca), personagensDaBusca(inteiro.partes[0], busca))
  assert.equal(juntarPartes([inteiro.partes[0]]), inteiro.partes[0])
  assert.deepEqual(inteiro.principal.continuacoes, [])
})

test('personagensDaBusca: a parte do índice é lida UMA vez (2 MB de JSON a cada tecla prendia o celular)', async () => {
  const { personagensDaBusca } = await import('@/utils/personagens')
  let leituras = 0
  const itens = JSON.stringify([['Homer Simpson', 's1', 0, 'Dan Castellaneta'], ['Bart Simpson', 's1', 0, 'Nancy Cartwright']])
  const doc = { get itens() { leituras++; return itens }, obras: JSON.stringify({ s1: ['Os Simpsons', null, 1989] }), vozes: JSON.stringify([[7, 'Carlos Alberto']]) }
  assert.equal(personagensDaBusca(doc, 'homer')[0].personagem, 'Homer Simpson')
  assert.equal(personagensDaBusca(doc, 'bart')[0].personagem, 'Bart Simpson')
  assert.equal(personagensDaBusca(doc, 'zzzz').length, 0) // as duas passadas (exato e parecido) sem reler
  assert.equal(leituras, 1)
})
