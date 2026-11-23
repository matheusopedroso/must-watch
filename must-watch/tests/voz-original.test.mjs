import { test } from 'node:test'
import assert from 'node:assert/strict'
import { comVozOriginal, ehObraBrasileira, ehPapelDeVoz, titulosDaVozOriginal, vozOriginalDoAtor } from '@/utils/vozOriginal'
import { personagensDoDublador } from '@/utils/personagensDaObra'

const sitio = { chave: 'serie:1', tipo: 'serie', id: 1, titulo: 'Sítio do Picapau Amarelo', ano: '2001', poster: '/s.jpg', personagem: 'Quindim (voz)', idioma: 'pt', paises: ['BR'], generoIds: [10762] }
const aba = { chave: 'serie:2', tipo: 'serie', id: 2, titulo: 'Abá e Sua Banda', ano: '2015', poster: '/a.jpg', personagem: 'Rei Caxi', idioma: 'pt', paises: ['BR'], generoIds: [16] }
const novela = { chave: 'serie:3', tipo: 'serie', id: 3, titulo: 'Novela', personagem: 'Dono do bar', idioma: 'pt', paises: ['BR'], generoIds: [18] }
const portugal = { chave: 'serie:4', tipo: 'serie', id: 4, titulo: 'Série de Portugal', personagem: 'Boneco (voz)', idioma: 'pt', paises: ['PT'], generoIds: [] }
const gringa = { chave: 'filme:5', tipo: 'filme', id: 5, titulo: 'Toy Story', personagem: 'Woody (voice)', idioma: 'en', paises: ['US'], generoIds: [16] }
const pessoa = { id: 99, nome: 'Fulano', foto: '/f.jpg', creditos: { atuacao: [sitio, aba, novela, portugal, gringa] } }

test('ehObraBrasileira e ehPapelDeVoz', () => {
  assert.equal(ehObraBrasileira(sitio), true)
  assert.equal(ehObraBrasileira(portugal), false)
  assert.equal(ehObraBrasileira(gringa), false)
  assert.equal(ehObraBrasileira({ idioma: 'pt' }), true) // filme sem país no crédito
  assert.equal(ehPapelDeVoz('Quindim (voz)', sitio), true)
  assert.equal(ehPapelDeVoz('Rei Caxi', aba), true) // animação
  assert.equal(ehPapelDeVoz('Dono do bar', novela), false)
})

test('titulosDaVozOriginal: só obra brasileira e papel de voz; o cadastro vale mais', () => {
  const t = titulosDaVozOriginal(pessoa)
  assert.deepEqual(t.map((x) => [x.chave, x.atores[0].personagem]), [['serie:1', 'Quindim (voz)'], ['serie:2', 'Rei Caxi (voz)']])
  assert.equal(t[0].atores[0].vozOriginal, true)
  assert.deepEqual(titulosDaVozOriginal(pessoa, new Set(['serie:1'])).map((x) => x.chave), ['serie:2'])
  assert.deepEqual(comVozOriginal([{ chave: 'serie:2', atores: [] }], pessoa).map((x) => x.chave), ['serie:2', 'serie:1'])
  assert.deepEqual(titulosDaVozOriginal(null), [])
})

test('personagensDoDublador: os de voz original entram com o selo', () => {
  const p = personagensDoDublador(titulosDaVozOriginal(pessoa))
  const quindim = p.find((x) => x.nome === 'Quindim')
  assert.ok(quindim)
  assert.equal(quindim.vozOriginal, true)
  assert.equal(quindim.obra.atorId, '99')
})

test('vozOriginalDoAtor: a pessoa é a voz do papel na obra brasileira', () => {
  assert.deepEqual(vozOriginalDoAtor({ id: 99, nome: 'Fulano', personagem: 'Quindim (voz)' }, sitio), [{ id: 99, nome: 'Fulano', foto: null, original: true }])
  assert.deepEqual(vozOriginalDoAtor({ id: 99, nome: 'Fulano', personagem: 'Woody (voice)' }, gringa), [])
})

test('comVozOriginal: o papel já cadastrado em que o ator é a própria pessoa leva o selo', () => {
  const t = comVozOriginal([{ chave: 'serie:1', atores: [{ id: 99, personagem: 'Quindim' }, { id: 7, personagem: 'Emília' }] }], pessoa)
  assert.equal(t[0].atores[0].vozOriginal, true)
  assert.equal(t[0].atores[1].vozOriginal, undefined)
  assert.deepEqual(t.map((x) => x.chave), ['serie:1', 'serie:2'])
})
