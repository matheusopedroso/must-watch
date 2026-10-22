import { test } from 'node:test'
import assert from 'node:assert/strict'
import { compactarIndiceDublador, entradaDoIndice, entradaParaGravar } from '../src/utils/indiceCompacto.js'
import { montarGravacoesDublagem } from '../src/utils/gravacoesDublagem.js'

const APAGAR = { apagar: true }
const apagar = () => APAGAR

test('entradaParaGravar: vazio vira apagar, a foto do dublador sai, o resto fica', () => {
  const e = entradaParaGravar({ chave: 'filme:1', titulo: 'X', personagem: null, temporadas: [], estudio: 'Delart', observacao: '', dubladorFoto: '/f.jpg', atualizadoEm: 5 }, apagar)
  assert.deepEqual(e, { chave: 'filme:1', titulo: 'X', personagem: APAGAR, temporadas: APAGAR, estudio: 'Delart', observacao: APAGAR, atualizadoEm: 5, dubladorFoto: APAGAR })
})

test('entradaDoIndice: devolve os padrões e a foto do documento', () => {
  const e = entradaDoIndice({ chave: 'filme:1', titulo: 'X' }, { foto: '/doc.jpg' })
  assert.equal(e.dubladorFoto, '/doc.jpg')
  assert.deepEqual(e.temporadas, [])
  assert.equal(e.estudios, null)
  assert.equal(entradaDoIndice({ dubladorFoto: '/antiga.jpg' }, { foto: '/doc.jpg' }).dubladorFoto, '/doc.jpg')
  assert.equal(entradaDoIndice({ dubladorFoto: '/antiga.jpg' }, {}).dubladorFoto, '/antiga.jpg') // ainda não compactado
})

test('compactarIndiceDublador: tira o vazio e a foto repetida; a mais comum vai para o documento', () => {
  const dados = {
    nome: 'Mauro Ramos',
    obras: {
      'filme:1|9': { chave: 'filme:1', titulo: 'A', dubladorFoto: '/nova.jpg', estudios: null, temporadas: [], estudio: 'Delart' },
      'filme:2|9': { chave: 'filme:2', titulo: 'B', dubladorFoto: '/nova.jpg', observacao: null },
      'filme:3|9': { chave: 'filme:3', titulo: 'C', dubladorFoto: '/velha.jpg' },
    },
  }
  const r = compactarIndiceDublador(dados)
  assert.equal(r.mudou, true)
  assert.equal(r.foto, '/nova.jpg')
  assert.deepEqual(r.obras['filme:1|9'], { chave: 'filme:1', titulo: 'A', estudio: 'Delart' })
  assert.deepEqual(r.obras['filme:3|9'], { chave: 'filme:3', titulo: 'C' })
  // já enxuto: nada a gravar
  assert.equal(compactarIndiceDublador({ foto: '/nova.jpg', obras: r.obras }).mudou, false)
})

test('gravação de dublagem: a obra vai enxuta e a foto do dublador vai para o documento', () => {
  const { gravacoes } = montarGravacoesDublagem('filme:1', [{ ator: { id: 5, nome: 'Ator', foto: null, personagem: 'P' }, lista: [{ id: 9, nome: 'Dub', foto: '/d.jpg' }] }],
    { tipo: 'filme', id: 1, titulo: 'T' }, {}, { apagar, agora: 1 })
  const [, doc] = gravacoes.find(([c]) => c === 'dubladores/9')
  assert.equal(doc.foto, '/d.jpg')
  const entrada = doc.obras['filme:1|5']
  assert.equal(entrada.dubladorFoto, APAGAR)
  assert.equal(entrada.atorFoto, APAGAR)
  assert.equal(entrada.temporadas, APAGAR)
  assert.equal(entrada.personagem, 'P')
  assert.equal(entrada.adicionadoEm, 1)
})

test('rotina: só regrava quem tem obra gorda, com a condição de não ter mudado; o resto da rotina já usa a enxuta', async () => {
  const { createRequire } = await import('node:module')
  const require = createRequire(import.meta.url)
  const { planoDeCompactacao, comCompactacao } = require('../functions/compactarIndices.js')
  const snap = (id, dados) => ({ id, ref: { id }, updateTime: `t-${id}`, data: () => dados })
  const docs = [
    snap('9', { nome: 'Gordo', obras: { a: { chave: 'filme:1', dubladorFoto: '/f.jpg', observacao: null } } }),
    snap('10', { nome: 'Enxuto', foto: '/g.jpg', obras: { b: { chave: 'filme:2' } } }),
  ]
  const plano = planoDeCompactacao(docs)
  assert.deepEqual(plano.map((p) => [p.id, p.updateTime]), [['9', 't-9']])
  assert.deepEqual(plano[0].dados, { obras: { a: { chave: 'filme:1' } }, foto: '/f.jpg' })
  const lidos = comCompactacao(docs, plano)
  assert.deepEqual(lidos[0].data(), { nome: 'Gordo', obras: { a: { chave: 'filme:1' } }, foto: '/f.jpg' })
  assert.equal(lidos[1], docs[1])
})
