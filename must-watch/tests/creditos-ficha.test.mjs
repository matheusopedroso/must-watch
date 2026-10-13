/* Direção e tradução das dublagens: o índice (functions/creditosFicha.js) e a leitura no app (utils/creditosFicha.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { ROTULO_FUNCAO, chaveDeNome, creditosDoNome, parteDoNome } from '@/utils/creditosFicha'
import { fichaDaPessoa } from '@/utils/detalhesPessoa'
import { abasDaPessoa, rotulosDeCreditos } from '@/utils/pessoa'

const require = createRequire(import.meta.url)
const servidor = require('../functions/creditosFicha.js')

const doc = (id, dados) => ({ id, data: () => dados })
const dublagens = [
  doc('filme:9479', { chave: 'filme:9479', ficha: { versoes: [
    { id: 'v1', estudio: 'Megassom', ano: '1995', direcao: 'Orlando Viggiani' },
    { id: 'v2', estudio: 'Double Sound', ano: '1998', direcao: 'Marlene Costa', traducao: 'Pavlos Euthymiou' },
    { id: 'v3', estudio: 'Delart - 1ª', ano: '2011', direcao: 'Guilherme Briggs', traducao: 'Pavlos Euthymiou' },
  ] } }),
  doc('serie:1', { chave: 'serie:1', ficha: { versoes: [{ direcao: 'Hermes Baroli / Nestor Chiesse / (6ª Temporada) / Guilherme Marques', traducao: 'Sérgio Cantú, Luiz Tavares' }] } }),
  doc('filme:2', { chave: 'filme:2', atores: {} }), // sem ficha
  doc('filme:3', { chave: 'filme:3', ficha: { versoes: [{ direcao: 'Ninguém Conhecido' }] } }), // obra sem título conhecido
]
const dubladores = [
  doc('7', { obras: { 'filme:9479|1': { chave: 'filme:9479', titulo: 'O Estranho Mundo de Jack', poster: '/j.jpg', ano: '1993' } } }),
  doc('8', { obras: { 'serie:1|2': { chave: 'serie:1', titulo: 'Os Simpsons', poster: '/s.jpg', ano: '1989' } } }),
]

test('nomes: normalizados e separados igual nos dois lados', () => {
  assert.equal(chaveDeNome(' Sérgio  CANTÚ '), 'sergio cantu')
  assert.equal(servidor.chaveDeNome(' Sérgio  CANTÚ '), 'sergio cantu')
  assert.deepEqual(servidor.nomesDaFicha('Hermes Baroli / Nestor Chiesse / (6ª Temporada) / Guilherme Marques'), ['Hermes Baroli', 'Nestor Chiesse', 'Guilherme Marques'])
  assert.deepEqual(servidor.nomesDaFicha('Sérgio Cantú, Luiz Tavares (canções)'), ['Sérgio Cantú', 'Luiz Tavares'])
  assert.deepEqual(servidor.nomesDaFicha(''), [])
  assert.equal(parteDoNome('pavlos euthymiou', 3), servidor.parteDoNome('pavlos euthymiou', 3))
})

test('o índice: uma entrada por pessoa e obra/função, com estúdio e ano da versão', () => {
  const r = servidor.montarCreditosFicha(dublagens, dubladores, 10)
  const nomes = JSON.parse(r.principal.nomes)
  assert.deepEqual(nomes['pavlos euthymiou'], [['f9479', 't', 'Double Sound', '1998']]) // a mesma obra não repete
  assert.deepEqual(nomes['guilherme briggs'], [['f9479', 'd', 'Delart', '2011']])
  assert.deepEqual(nomes['guilherme marques'], [['s1', 'd', null, null]])
  assert.deepEqual(JSON.parse(r.principal.obras).f9479, ['O Estranho Mundo de Jack', '/j.jpg', '1993'])
  assert.equal(r.principal.partes, 1)
  assert.deepEqual(r.extras, [])
  assert.deepEqual(servidor.resumoDosCreditos(r), { pessoas: 10, bytes: r.bytes, partes: 1 })
})

test('partes: cada nome na parte do hash, com as obras dele junto', () => {
  const r = servidor.montarCreditosFicha(dublagens, dubladores, 10, 50)
  const docs = [r.principal, ...r.extras]
  assert.equal(docs.length, r.principal.partes)
  const parte = docs[parteDoNome('guilherme briggs', r.principal.partes)]
  assert.equal(creditosDoNome(parte, 'Guilherme Briggs').direcao[0].titulo, 'O Estranho Mundo de Jack')
})

test('creditosDoNome: direção e tradução no formato da lista de créditos', () => {
  const r = servidor.montarCreditosFicha(dublagens, dubladores, 10)
  const pavlos = creditosDoNome(r.principal, 'PAVLOS EUTHYMIOU')
  assert.deepEqual(pavlos.direcao, [])
  assert.deepEqual(pavlos.traducao, [{ chave: 'filme:9479', tipo: 'filme', id: 9479, titulo: 'O Estranho Mundo de Jack', poster: '/j.jpg', ano: '1993', funcoes: ['Double Sound · 1998'] }])
  assert.deepEqual(creditosDoNome(r.principal, 'Ninguém Conhecido'), { direcao: [], traducao: [] }) // obra sem título
  assert.deepEqual(creditosDoNome(null, 'x'), { direcao: [], traducao: [] })
  assert.equal(ROTULO_FUNCAO.d, 'Direção de dublagem')
})

test('página da pessoa: as abas e a ficha contam direção e tradução', () => {
  const abas = abasDaPessoa({ rotulos: rotulosDeCreditos(false), creditos: { atuacao: [{}] }, dublados: 2, dirDublagem: 3, traducao: 1 })
  assert.deepEqual(abas.map((a) => a.id), ['atuacao', 'dublados', 'dirDublagem', 'traducao'])
  const ficha = fichaDaPessoa({ pessoa: { local: true }, creditos: {}, direcaoDublagem: [{}, {}], traducao: [{}] })
  assert.deepEqual(ficha, [{ rotulo: 'Direção de dublagem', valor: '2 títulos' }, { rotulo: 'Tradução', valor: '1 título' }])
})
