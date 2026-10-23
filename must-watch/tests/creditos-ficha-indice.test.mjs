import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { aplicarFichaNoIndice, creditosDaObra } from '@/utils/creditosFichaIndice'
import { creditosDoNome } from '@/utils/creditosFicha'

const servidor = createRequire(import.meta.url)('../functions/creditosFicha.js')
const OBRA = { titulo: 'Notícias em Perigo', poster: '/p.jpg', ano: '2024' }
const ficha = (direcao, traducao = '') => ({ versoes: [{ estudio: 'Media Access Company', ano: '2024', direcao, traducao }] })

test('creditosDaObra: cada nome da ficha com a obra, a função, o estúdio e o ano', () => {
  assert.deepEqual(creditosDaObra('f1', ficha('Marisa Leal e Fulano Silva', 'Paloma Nascimento')), {
    'marisa leal': [['f1', 'd', 'Media Access Company', '2024']],
    'fulano silva': [['f1', 'd', 'Media Access Company', '2024']],
    'paloma nascimento': [['f1', 't', 'Media Access Company', '2024']],
  })
})

test('aplicarFichaNoIndice: a obra entra na aba da pessoa na hora (e o que já havia fica)', () => {
  const antes = { partes: 1, nomes: JSON.stringify({ 'marisa leal': [['s100', 'd', 'TV Group', '2014']] }), obras: JSON.stringify({ s100: ['Star Wars Rebels', null, '2014'] }) }
  const [m] = aplicarFichaNoIndice([antes], 'filme:1', ficha('Marisa Leal'), OBRA, 5)
  assert.equal(m.n, 0)
  const doc = { ...antes, ...m.dados }
  const r = creditosDoNome(doc, 'Marisa Leal')
  assert.deepEqual(r.direcao.map((o) => o.titulo), ['Notícias em Perigo', 'Star Wars Rebels'])
})

test('aplicarFichaNoIndice: quem saiu da ficha sai da aba; a obra some da parte sem ninguém', () => {
  const antes = { partes: 1, nomes: JSON.stringify({ 'fulano silva': [['f1', 'd', null, null]] }), obras: JSON.stringify({ f1: ['X', null, null] }) }
  const [m] = aplicarFichaNoIndice([antes], 'filme:1', ficha('Marisa Leal'), {}, 5)
  const nomes = JSON.parse(m.dados.nomes)
  assert.equal(nomes['fulano silva'], undefined)
  assert.deepEqual(nomes['marisa leal'], [['f1', 'd', 'Media Access Company', '2024']])
  assert.deepEqual(JSON.parse(m.dados.obras).f1, ['X', null, null]) // sem obra nova: guarda a que já tinha
  // ficha vazia: a obra sai de todo mundo
  const [vazia] = aplicarFichaNoIndice([{ ...antes, ...m.dados }], 'filme:1', { versoes: [] }, {}, 6)
  assert.deepEqual(JSON.parse(vazia.dados.nomes), {})
  assert.deepEqual(JSON.parse(vazia.dados.obras), {})
})

test('a montagem de domingo e a atualização na hora dão o mesmo índice', () => {
  const docs = [{ id: 'filme:1', data: () => ({ chave: 'filme:1', ficha: ficha('Marisa Leal & Fulano Silva', 'Paloma') }) }]
  const dub = [{ id: '9', data: () => ({ obras: { 'filme:1|5': { chave: 'filme:1', ...OBRA } } }) }]
  const domingo = servidor.montarCreditosFicha(docs, dub, 5)
  const [naHora] = aplicarFichaNoIndice([{ partes: 1, nomes: '{}', obras: '{}' }], 'filme:1', ficha('Marisa Leal & Fulano Silva', 'Paloma'), OBRA, 5)
  assert.deepEqual(JSON.parse(naHora.dados.nomes), JSON.parse(domingo.principal.nomes))
  assert.deepEqual(JSON.parse(naHora.dados.obras), JSON.parse(domingo.principal.obras))
})
