/* "Sugestões para você": textos do cartão e "trocou só um" (utils/escolhas.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { OPCOES_ONDE, criarTextos, umaTroca } from '@/utils/escolhas'

const { generoDe, detalheDe, infoDe, ehNovidade } = criarTextos([{ id: 35, nome: 'Comédia' }, { id: 18, nome: 'Drama' }], 2026)

test('textos: gênero pelo nome ou pelo id; ano, tipo e gênero juntos', () => {
  assert.equal(generoDe({ generos: ['Terror'], generoIds: [35] }), 'Terror')
  assert.equal(generoDe({ generos: [], generoIds: [35] }), 'Comédia')
  assert.equal(generoDe({ generoIds: [999] }), '')
  assert.equal(generoDe(null), '')
  assert.equal(detalheDe({ ano: 2024, generoIds: [18] }), '2024 • Drama')
  assert.equal(infoDe({ ano: 2024, tipo: 'serie', generos: ['Drama'] }), '2024 • Série • Drama')
  assert.equal(infoDe({ tipo: 'filme' }), 'Filme')
})

test('novidade: lançado no ano atual (ou depois)', () => {
  assert.equal(ehNovidade({ ano: '2026' }), true)
  assert.equal(ehNovidade({ ano: 2027 }), true)
  assert.equal(ehNovidade({ ano: 2025 }), false)
  assert.equal(ehNovidade({}), false)
})

test('umaTroca: só quando a lista tem o mesmo tamanho e muda um cartão', () => {
  assert.equal(umaTroca('a,x,c', 'a,b,c'), true)
  assert.equal(umaTroca('a,b,c', 'a,b,c'), false)
  assert.equal(umaTroca('x,y,c', 'a,b,c'), false)
  assert.equal(umaTroca('a,b', 'a,b,c'), false)
  assert.equal(umaTroca('a,b,c', undefined), false) // primeira vez
  assert.equal(umaTroca('a,b,c', ''), false)
})

test('onde assistir no cartão: até 3 streamings e 2 lojas', () => {
  assert.deepEqual(OPCOES_ONDE, { maxStreaming: 3, maxLoja: 2 })
})
