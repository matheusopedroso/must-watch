/* Versões da dublagem e quem dubla em cada uma (utils/versoesDublagem.js, ids na ficha) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { comIds, elencoDaVersao, limparVersoesDoDublador, trocarIdsDasVersoes, versaoDaAnotacao, versaoDaColuna, versoesDoDublador } from '@/utils/versoesDublagem'
import { juntarFichas, normalizarFicha, versaoParaEdicao } from '@/utils/fichaDublagem'

const JACK = [
  { id: 'v1', estudio: 'Megassom', ano: '1995' },
  { id: 'v2', estudio: 'Double Sound', ano: '1998' },
  { id: 'v3', estudio: 'Delart', ano: '2011' },
]

test('comIds: mantém os ids, usa o número da wiki e nunca repete', () => {
  assert.deepEqual(comIds([{ numero: 2 }, { id: 'v1' }, {}]).map((v) => v.id), ['v2', 'v1', 'v3'])
  assert.deepEqual(comIds([{ id: 'v1' }, { id: 'v1' }, { id: 'lixo' }]).map((v) => v.id), ['v1', 'v2', 'v3'])
  assert.deepEqual(limparVersoesDoDublador(['v2', 'v2', 'x', 'v10', null]), ['v2', 'v10'])
})

test('normalizarFicha guarda o id (do número da wiki) e o editor não o perde', () => {
  const f = normalizarFicha({ versoes: [{ numero: 1, estudio: 'Megassom' }, { numero: 3, estudio: 'Delart' }, { numero: 2 }] })
  assert.deepEqual(f.versoes.map((v) => [v.id, v.estudio]), [['v1', 'Megassom'], ['v3', 'Delart']]) // vazia sai
  assert.equal('numero' in f.versoes[0], false)
  assert.deepEqual(normalizarFicha({ versoes: [{ estudio: 'A' }, { estudio: 'B' }] }).versoes.map((v) => v.id), ['v1', 'v2'])
  assert.equal(versaoParaEdicao({ id: 'v3', estudio: 'Delart' }).id, 'v3')
})

test('versoesDoDublador: as próprias; com uma versão, ela; senão, pelo estúdio', () => {
  assert.deepEqual(versoesDoDublador({ versoes: ['v2', 'v3', 'v9'] }, JACK), ['v2', 'v3']) // v9 não existe mais
  assert.deepEqual(versoesDoDublador({ estudio: 'Delart' }, JACK), ['v3'])
  assert.deepEqual(versoesDoDublador({ estudio: 'DOUBLE SOUND - 1ª' }, JACK), ['v2'])
  assert.deepEqual(versoesDoDublador({ estudio: 'Outro' }, JACK), [])
  assert.deepEqual(versoesDoDublador({ estudio: 'Outro' }, [JACK[0]]), ['v1'])
  assert.deepEqual(versoesDoDublador({}, []), [])
})

test('versaoDaColuna: estúdio, depois ano, "2ª dublagem" e posição', () => {
  assert.equal(versaoDaColuna({ indice: 0, total: 3, estudio: 'Double Sound' }, JACK), 'v2')
  const delarts = [{ id: 'v1', estudio: 'Delart', ano: '1997' }, { id: 'v2', estudio: 'Delart', ano: '2015' }]
  assert.equal(versaoDaColuna({ indice: 0, total: 2, estudio: 'Delart', cabecalho: 'Delart (2015)' }, delarts), 'v2')
  assert.equal(versaoDaColuna({ indice: 0, total: 1, cabecalho: '2ª Dublagem' }, delarts), 'v2')
  assert.equal(versaoDaColuna({ indice: 1, total: 2, estudio: 'Delart' }, delarts), 'v2')
  assert.equal(versaoDaColuna({ indice: 0, total: 1, estudio: 'Outro' }, delarts), null)
  assert.equal(versaoDaColuna({ indice: 0, total: 1 }, [JACK[0]]), null) // uma versão: não precisa
})

test('elencoDaVersao: só quem dubla naquela versão, na ordem', () => {
  const grupos = [
    { ator: { id: 1 }, dubladores: [{ nome: 'Nelson', versoes: ['v1'] }, { nome: 'Marcelo', versoes: ['v2', 'v3'] }] },
    { ator: { id: 2 }, dubladores: [{ nome: 'Eleu', estudio: 'Megassom' }] },
  ]
  assert.deepEqual(elencoDaVersao(grupos, JACK, 'v3').map((g) => g.dubladores.map((d) => d.nome)), [['Marcelo']])
  assert.deepEqual(elencoDaVersao(grupos, JACK, 'v1').map((g) => g.dubladores.map((d) => d.nome)), [['Nelson'], ['Eleu']])
})

test('versaoDaColuna: "Redublagem" com duas versões é a 2ª; "Dublagem original" a 1ª', () => {
  const duas = [{ id: 'v1', estudio: 'Herbert Richers' }, { id: 'v2', estudio: 'Delart' }]
  assert.equal(versaoDaColuna({ indice: 0, total: 1, cabecalho: 'Redublagem' }, duas), 'v2')
  assert.equal(versaoDaColuna({ indice: 0, total: 1, cabecalho: 'Dublagem Original' }, duas), 'v1')
  assert.equal(versaoDaColuna({ indice: 0, total: 1, cabecalho: 'Redublagem' }, JACK), null) // três: qual?
})

test('versaoDaAnotacao: estúdio, ano, ordem e o trecho da versão', () => {
  const duas = [{ id: 'v1', estudio: 'Herbert Richers', ano: '1980', midia: 'TV' }, { id: 'v2', estudio: 'Delart', ano: '2008', midia: 'DVD / Blu-ray' }]
  assert.deepEqual(versaoDaAnotacao('Delart', duas), { id: 'v2', so: true })
  assert.deepEqual(versaoDaAnotacao('Delart, 2008', duas), { id: 'v2', so: true })
  assert.deepEqual(versaoDaAnotacao('1980', duas), { id: 'v1', so: true })
  assert.deepEqual(versaoDaAnotacao('2ª Dublagem', duas), { id: 'v2', so: true })
  assert.deepEqual(versaoDaAnotacao('Redublagem', duas), { id: 'v2', so: true })
  // a anotação diz mais do que a versão: fica na observação
  assert.deepEqual(versaoDaAnotacao('Delart, só nas canções', duas), { id: 'v2', so: false })
  // "Versão Estendida" → a versão cujo trecho é a estendida (o rótulo também fica)
  const sda = [{ id: 'v1', estudio: 'Marshmallow', midia: 'Versão de Cinema' }, { id: 'v2', estudio: 'Álamo', midia: 'cenas da Versão Estendida' }]
  assert.deepEqual(versaoDaAnotacao('Versão Estendida', sda), { id: 'v2', so: false })
  // sem certeza: nada
  assert.equal(versaoDaAnotacao('canções', duas), null)
  assert.equal(versaoDaAnotacao('jovem', sda), null)
  assert.equal(versaoDaAnotacao('Delart', [duas[1]]), null) // uma versão só
  // dois estúdios Delart: o ano decide
  const delarts = [{ id: 'v1', estudio: 'Delart', ano: '1997' }, { id: 'v2', estudio: 'Delart', ano: '2015' }]
  assert.deepEqual(versaoDaAnotacao('Delart, 2015', delarts), { id: 'v2', so: true })
  assert.equal(versaoDaAnotacao('Delart', delarts), null)
})

test('juntarFichas: a importação soma versões (não troca a ficha) e diz para onde foi cada id', () => {
  const wiki = { versoes: [{ id: 'v1', estudio: 'Delart', ano: '2011', direcao: 'Fulano' }] }
  // ficha colada de outro estúdio: entra como v2; a da wiki fica como estava
  const outra = juntarFichas(wiki, { versoes: [{ id: 'v1', estudio: 'UniDub', traducao: 'Beltrano' }] })
  assert.deepEqual(outra.ficha.versoes.map((v) => [v.id, v.estudio]), [['v1', 'Delart'], ['v2', 'UniDub']])
  assert.deepEqual(outra.mapa, { v1: 'v2' })
  // a mesma versão (estúdio escrito diferente, sem ano): só completa o vazio
  const mesma = juntarFichas(wiki, { versoes: [{ id: 'v1', estudio: 'DELART - 1ª', direcao: 'Outro', midia: 'Cinema' }] })
  assert.deepEqual(mesma.ficha.versoes, [{ id: 'v1', estudio: 'Delart', ano: '2011', direcao: 'Fulano', midia: 'Cinema' }])
  assert.deepEqual(mesma.mapa, { v1: 'v1' })
  // mesmo estúdio, outro ano = outra versão
  assert.equal(juntarFichas(wiki, { versoes: [{ estudio: 'Delart', ano: '2020' }] }).ficha.versoes.length, 2)
  // reimportar a página inteira da wiki: casa cada versão com a sua, mesmo fora de ordem
  const duas = juntarFichas({ versoes: JACK }, { versoes: [{ id: 'v1', estudio: 'Delart' }, { id: 'v2', estudio: 'Megassom' }] })
  assert.deepEqual(duas.mapa, { v1: 'v3', v2: 'v1' })
  assert.equal(duas.ficha.versoes.length, 3)
  // sem estúdio e a obra tem uma versão só: completa ela
  assert.deepEqual(juntarFichas(wiki, { versoes: [{ id: 'v1', traducao: 'X' }] }).ficha.versoes, [{ ...wiki.versoes[0], traducao: 'X' }])
  // obra sem ficha: a importada como veio
  assert.deepEqual(juntarFichas(null, wiki), { ficha: normalizarFicha(wiki), mapa: { v1: 'v1' } })
  assert.deepEqual(trocarIdsDasVersoes(['v1', 'v9'], { v1: 'v2' }), ['v2'])
})
