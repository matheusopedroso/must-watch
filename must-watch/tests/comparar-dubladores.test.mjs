/* "Comparar" no filtro Parecidos: as pistas de mesma pessoa / pessoas diferentes (utils/compararDubladores.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { compararDubladores, resumoDaColuna } from '@/utils/compararDubladores'

const obra = (chave, extra = {}) => ({ chave, titulo: chave, ano: '2020', ...extra })

test('o mesmo papel no mesmo título: a mesma pessoa cadastrada duas vezes', () => {
  const a = { id: 'mw-tati-keplmair', obras: [obra('filme:1', { atorId: 7, personagem: 'Ana' })] }
  const b = { id: 'mw-tatiane-keplmair', obras: [obra('filme:1', { atorId: 7, personagem: 'Ana' }), obra('filme:2', { atorId: 9 })] }
  const r = compararDubladores(a, b)
  assert.equal(r.palpite, 'mesma')
  assert.equal(r.comuns.length, 1)
  assert.equal(r.comuns[0].mesmoPapel, true)
  assert.match(r.sinais[0].texto, /mesmo papel nos dois cadastros em “filme:1”/)
})

test('os dois no mesmo título com papéis diferentes: pessoas diferentes', () => {
  const a = { id: 123, obras: [obra('serie:5', { atorId: 1, personagem: 'Pai' })] }
  const b = { id: 456, obras: [obra('serie:5', { atorId: 2, personagem: 'Filho' })] }
  const r = compararDubladores(a, b)
  assert.equal(r.palpite, 'diferente')
  assert.ok(r.sinais.some((s) => /papéis diferentes/.test(s.texto)))
  assert.ok(r.sinais.some((s) => /cadastro próprio no TMDB/.test(s.texto)))
})

test('a pista que domina decide: 81 títulos juntos e 1 igual continuam sendo duas pessoas', () => {
  const juntos = Array.from({ length: 81 }, (_, i) => i)
  const a = { id: 1, obras: [obra('filme:0', { atorId: 1 }), ...juntos.map((i) => obra(`serie:${i}`, { atorId: 10 }))] }
  const b = { id: 2, obras: [obra('filme:0', { atorId: 1 }), ...juntos.map((i) => obra(`serie:${i}`, { atorId: 20 }))] }
  assert.equal(compararDubladores(a, b).palpite, 'diferente')
  // sem ator nos dois (vozes adicionais): o mesmo personagem conta; com ator, só o mesmo ator
  const semAtor = compararDubladores({ obras: [obra('filme:1', { personagem: 'Coral' })] }, { obras: [obra('filme:1', { personagem: 'Coral' })] })
  assert.equal(semAtor.comuns[0].mesmoPapel, true)
  const outroAtor = compararDubladores({ obras: [obra('filme:1', { atorId: 1, personagem: 'Guarda' })] }, { obras: [obra('filme:1', { atorId: 2, personagem: 'Guarda' })] })
  assert.equal(outroAtor.comuns[0].mesmoPapel, false)
})

test('título em comum conta uma vez, mesmo com vários papéis', () => {
  const a = { obras: [obra('serie:1', { atorId: 1 }), obra('serie:1', { atorId: 2 }), obra('serie:1', { atorId: 3 })] }
  const b = { obras: [obra('serie:1', { atorId: 9 }), obra('serie:1', { atorId: 2 })] }
  const r = compararDubladores(a, b)
  assert.equal(r.comuns.length, 1)
  assert.equal(r.comuns[0].mesmoPapel, true) // o par igual (ator 2) é o que aparece
  assert.equal(r.comuns[0].a.atorId, '2')
})

test('sem título em comum: incerto; estúdio em comum e carreiras distantes viram pista neutra', () => {
  const a = { id: 'mw-a', obras: [obra('filme:1', { estudio: 'Delart', ano: '1985' })] }
  const b = { id: 'mw-b', obras: [obra('filme:2', { estudio: 'Delart', ano: '2020' })] }
  const r = compararDubladores(a, b)
  assert.equal(r.palpite, 'incerto')
  assert.ok(r.sinais.some((s) => /mesmo estúdio: Delart/.test(s.texto)))
  assert.ok(r.sinais.some((s) => /não se cruzam/.test(s.texto)))
})

test('resumo da coluna: títulos únicos, anos, estúdios mais frequentes e os mais recentes primeiro', () => {
  const r = resumoDaColuna([
    obra('filme:1', { ano: '2001', estudio: 'Álamo', atorId: 1 }), obra('filme:1', { ano: '2001', estudio: 'Álamo', atorId: 2 }),
    obra('filme:2', { ano: '2015', estudio: 'Delart' }), obra('serie:3', { ano: '2010', estudio: 'Álamo' }),
  ])
  assert.equal(r.titulos, 3)
  assert.deepEqual(r.anos, { de: 2001, ate: 2015 })
  assert.deepEqual(r.estudios[0], { nome: 'Álamo', n: 3 })
  assert.deepEqual(r.amostra.map((o) => o.chave), ['filme:2', 'serie:3', 'filme:1'])
})
