/* Quem dubla em mais de uma versão fica em mais de um estúdio: app (utils/estudiosDublagem.js) e rotina (functions/estudiosVersoes.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { estudioUnicoDaVersao, estudiosDasVersoes, estudiosParaExibir, nomesDosEstudios } from '@/utils/estudiosDublagem'

const require = createRequire(import.meta.url)
const servidor = require('../functions/estudiosVersoes.js')
const { vinculoDe } = require('../functions/vinculos.js')

const JACK = [
  { id: 'v1', estudio: 'Megassom', ano: '1995' },
  { id: 'v2', estudio: 'Double Sound', ano: '1998' },
  { id: 'v3', estudio: 'Delart', ano: '2011' },
]
const marcelo = { id: 1001, nome: 'Marcelo Coutinho', estudio: 'Double Sound', versoes: ['v2', 'v3'] }
const nelson = { id: 1002, nome: 'Nelson Machado', estudio: 'Megassom', versoes: ['v1'] }

test('estudiosDasVersoes: o estúdio de cada versão do dublador, com o ano, na ordem da ficha', () => {
  assert.deepEqual(estudiosDasVersoes(marcelo, JACK), [{ nome: 'Double Sound', ano: '1998' }, { nome: 'Delart', ano: '2011' }])
  assert.deepEqual(estudiosDasVersoes({ versoes: [] }, JACK), [])
  // o estúdio da versão vem como foi escrito na ficha: só o nome
  assert.deepEqual(estudiosDasVersoes({ versoes: ['v1'] }, [{ id: 'v1', estudio: 'MGE Studios / (1ª-5ª Temporada)' }]).map((e) => e.nome), ['MGE Studios'])
})

test('nomesDosEstudios: com a ficha, soma os das versões; sem ela, como antes', () => {
  assert.deepEqual(nomesDosEstudios(marcelo, JACK), ['Double Sound', 'Delart'])
  assert.deepEqual(nomesDosEstudios(marcelo), ['Double Sound'])
  assert.deepEqual(nomesDosEstudios(nelson, JACK), ['Megassom'])
  // índice do dublador: estudios são só nomes
  assert.deepEqual(nomesDosEstudios({ estudio: 'Double Sound', estudios: ['Double Sound', 'Delart'] }), ['Double Sound', 'Delart'])
  // série: os por temporada continuam na frente
  assert.deepEqual(nomesDosEstudios({ estudio: 'Herbert Richers', estudios: [{ nome: 'Herbert Richers', temporadas: [1] }, { nome: 'Cinevideo', temporadas: [8] }] }), ['Herbert Richers', 'Cinevideo'])
})

test('estudiosParaExibir: um por dublagem com o ano; temporada e estúdio único como antes', () => {
  assert.deepEqual(estudiosParaExibir(marcelo, JACK), [{ nome: 'Double Sound', detalhe: '1998' }, { nome: 'Delart', detalhe: '2011' }])
  assert.deepEqual(estudiosParaExibir(nelson, JACK), [{ nome: 'Megassom', detalhe: '1995' }])
  assert.deepEqual(estudiosParaExibir(marcelo), [{ nome: 'Double Sound', detalhe: '' }])
  assert.deepEqual(estudiosParaExibir({ estudio: 'Delart' }, JACK), [{ nome: 'Delart', detalhe: '' }])
})

test('servidor e app: os mesmos estúdios para o mesmo dublador', () => {
  for (const d of [marcelo, nelson, { estudio: 'Álamo - SP', versoes: ['v3'] }, { estudio: null, versoes: ['v1', 'v3'] }]) {
    assert.deepEqual(servidor.estudiosEsperados(d, JACK), nomesDosEstudios(d, JACK).map((n) => n.replace(/\s*-\s*SP$/, '')))
  }
})

/* documentos como a rotina lê */
const doc = (id, dados) => ({ id, data: () => dados })
const obra = (ficha, lista) => doc('filme:9479', { chave: 'filme:9479', ficha: { versoes: ficha }, atores: { 6384: { lista } } })
const indice = (id, entrada) => doc(String(id), { nome: 'X', obras: { 'filme:9479|6384': { chave: 'filme:9479', id: 9479, titulo: 'Jack', atorId: 6384, ...entrada } } })

test('correcoesDeEstudios: acerta só quem precisa, e só em obra com mais de uma versão', () => {
  const dublagens = [obra(JACK, [nelson, marcelo])]
  const dubladores = [
    indice(1001, { estudio: 'Double Sound', estudios: null }), // salvo antes: faltava a Delart
    indice(1002, { estudio: 'Megassom', estudios: null }), // certo
  ]
  const correcoes = servidor.correcoesDeEstudios(dubladores, dublagens)
  assert.deepEqual(correcoes, [{ dubladorId: '1001', chaveIndice: 'filme:9479|6384', estudio: 'Double Sound', estudios: ['Double Sound', 'Delart'] }])

  // depois de acertar, não há mais nada (não regrava toda semana)
  const corrigidos = servidor.comCorrecoes(dubladores, correcoes)
  assert.deepEqual(servidor.correcoesDeEstudios(corrigidos, dublagens), [])
  // e o vínculo leva os dois estúdios para a página de cada um
  const v = vinculoDe('1001', { nome: 'Marcelo Coutinho' }, 'filme:9479|6384', corrigidos[0].data().obras['filme:9479|6384'])
  assert.deepEqual(v.estudios, ['double-sound', 'delart'])

  // ficha editada: a 3ª dublagem passou a ser de outro estúdio
  const editada = [obra([...JACK.slice(0, 2), { id: 'v3', estudio: 'Wan Mächer' }], [nelson, marcelo])]
  assert.deepEqual(servidor.correcoesDeEstudios(corrigidos, editada).map((c) => c.estudios), [['Double Sound', 'Wan Mächer']])
  // versão removida do dublador: volta a um estúdio só
  const umaSo = [obra(JACK, [nelson, { ...marcelo, versoes: ['v2'] }])]
  assert.deepEqual(servidor.correcoesDeEstudios(corrigidos, umaSo).map((c) => [c.estudio, c.estudios]), [['Double Sound', null]])
  // obra com uma versão: não mexe
  assert.deepEqual(servidor.correcoesDeEstudios(dubladores, [obra([JACK[0]], [marcelo])]), [])
})

test('resumoDasVersoes: obras com 2+ dublagens e quem ainda não tem versão marcada', () => {
  const r = servidor.resumoDasVersoes([obra(JACK, [nelson, marcelo, { id: 9, nome: 'Antigo' }]), obra([JACK[0]], [{ id: 8, nome: 'Só uma' }])])
  assert.deepEqual(r, { obras: 1, dubladores: 3, semVersao: 1, exemplos: ['filme:9479: 1 de 3 sem versão'] })
})

test('estudioUnicoDaVersao: o nome sem o trecho de temporada; dividida entre estúdios, nenhum (app e servidor)', () => {
  const casos = [
    ['Delart', 'Delart'],
    ['[[Delart]] (2011)', 'Delart'],
    ['Rio Art 7ª', 'Rio Art'],
    ['Tecniart 4ª Temporada', 'Tecniart'],
    ['Vox Mundi 4ª em diante', 'Vox Mundi'],
    ['AK Produções 1ª-4ª', 'AK Produções'],
    ['MGE Studios / (1ª-5ª Temporada)', 'MGE Studios'],
    ['AK Produções 1ª-4ª / Tecniart 4ª / Vox Mundi 4ª em diante', null],
    ['Herbert Richers / Em Nome do Pai', null],
    ['', null],
  ]
  for (const [valor, esperado] of casos) {
    assert.equal(estudioUnicoDaVersao(valor), esperado, `app: ${valor}`)
    assert.equal(servidor.estudioUnicoDaVersao(valor.replace(/\[\[|\]\]/g, '')), esperado, `servidor: ${valor}`)
  }
  // série com a versão dividida por temporada: o dublador fica só com o estúdio dele
  const serie = [{ id: 'v1', estudio: 'AK Produções 1ª-4ª / Vox Mundi 4ª em diante' }, { id: 'v2', estudio: 'Delart' }]
  assert.deepEqual(nomesDosEstudios({ estudio: 'Vox Mundi', versoes: ['v1'] }, serie), ['Vox Mundi'])
  assert.deepEqual(servidor.estudiosEsperados({ estudio: 'Vox Mundi', versoes: ['v1', 'v2'] }, serie), ['Vox Mundi', 'Delart'])
})
