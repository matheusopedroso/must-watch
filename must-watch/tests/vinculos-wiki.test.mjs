/* Vínculos com a wiki: o índice da rotina (servidor) e a conferência dos anos (app) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { comAnos, lerVinculos, paginasSemAno, resumoDosVinculos, vinculoSuspeito } from '@/utils/vinculosWiki'

const require = createRequire(import.meta.url)
const servidor = require('../functions/vinculosWiki.js')
const doc = (id, dados) => ({ id, dados })

const dublagens = [
  doc('filme:2019', { chave: 'filme:2019', fonte: { url: 'https://dublagem.fandom.com/wiki/Aladdin', titulo: 'Aladdin', revid: 9, importadoEm: 77 } }),
  doc('filme:1992', { chave: 'filme:1992', fonte: { url: 'https://dublagem.fandom.com/wiki/Aladdin_(filme_de_1992)' } }),
  doc('filme:1', { chave: 'filme:1', fonte: { url: 'https://dublagem.fandom.com/wiki/Duna', titulo: 'Duna', anoPagina: '2021', anoObra: '2021' } }),
  doc('filme:2', { chave: 'filme:2', fonte: { url: 'https://outro.site/x', titulo: 'X' } }), // não é da wiki
  doc('filme:3', { chave: 'filme:3' }), // sem fonte (manual)
]
const dubladores = [
  doc('7339', { obras: { a: { chave: 'filme:2019', ano: '2019' }, b: { chave: 'filme:1992', ano: 1992 } } }),
]

test('servidor: índice com a página e os dois anos (ano da obra pelos dubladores, da página pelo nome)', () => {
  const r = servidor.montarVinculosWiki(dublagens, dubladores, 5)
  assert.equal(r.versao, 1)
  assert.equal(r.total, 3)
  assert.deepEqual(JSON.parse(r.itens), [
    ['filme:1', 'Duna', '2021', '2021', null, null],
    ['filme:1992', 'Aladdin (filme de 1992)', '1992', '1992', null, null],
    ['filme:2019', 'Aladdin', '2019', null, 9, 77],
  ])
  assert.equal(servidor.anoNoTitulo('O Rei Leão (2019)'), '2019')
  assert.equal(servidor.anoNoTitulo('Heroes (série)'), null)
  // muito grande: corta e avisa
  const muitos = Array.from({ length: 50 }, (_, i) => doc(`filme:${i}`, { chave: `filme:${i}`, fonte: { url: `https://dublagem.fandom.com/wiki/T${i}`, titulo: `Título comprido número ${i}` } }))
  const cortado = servidor.montarVinculosWiki(muitos, [], 5, 600)
  assert.ok(cortado.cortado > 0 && cortado.itens.length <= 600)
})

test('app: lê o índice, pede só as páginas sem ano e acusa o ano errado', () => {
  const vinculos = lerVinculos(servidor.montarVinculosWiki(dublagens, dubladores, 5))
  assert.deepEqual(vinculos[2], { chave: 'filme:2019', tipo: 'filme', id: 2019, pagina: 'Aladdin', anoObra: '2019', anoPagina: null, revid: 9, importadoEm: 77 })
  assert.deepEqual(paginasSemAno(vinculos), ['Aladdin'])
  assert.deepEqual(paginasSemAno(vinculos, { Aladdin: '1992' }), [])
  // o infobox da página "Aladdin" diz 1992: o vínculo do de 2019 está errado
  const conferidos = comAnos(vinculos, { Aladdin: '1992' })
  const r = resumoDosVinculos(conferidos)
  assert.deepEqual(r.suspeitos.map((v) => v.chave), ['filme:2019'])
  assert.equal(r.conferidos, 3)
  assert.equal(r.semAnoPagina, 0)
  // diferença de 1 ano não acusa (estreia no fim do ano, ano da dublagem)
  assert.equal(vinculoSuspeito({ anoObra: '2019', anoPagina: '2020' }), false)
  assert.equal(vinculoSuspeito({ anoObra: '2019', anoPagina: null }), false)
  assert.deepEqual(lerVinculos(null), [])
  assert.deepEqual(lerVinculos({ versao: 1, itens: 'quebrado' }), [])
})

test('rotina: as importadas sozinhas antes do campo entram como "automatica" (uma vez só)', () => {
  const { semRevisao } = require('../functions/revisaoDublagem.js')
  const docs = [
    { id: 'a', dados: { autoImport: { status: 'importado' } } },
    { id: 'b', dados: { autoImport: { status: 'importado' }, revisao: { status: 'conferida' } } },
    { id: 'c', dados: { autoImport: { status: 'sem-pagina' } } },
    { id: 'd', dados: {} },
  ]
  assert.deepEqual(semRevisao(docs).map((d) => d.id), ['a'])
})
