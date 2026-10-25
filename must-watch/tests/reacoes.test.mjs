import { test } from 'node:test'
import assert from 'node:assert/strict'
import { aplicarReacoes, dadosDaReacao, reacaoValida, resumoDasReacoes } from '@/utils/reacoes'

test('reação válida só as quatro', () => {
  assert.equal(reacaoValida('amei'), 'amei')
  assert.equal(reacaoValida('odiei'), null)
  assert.equal(dadosDaReacao('chocado').emoji, '😱')
})

test('do banco: a remota vale, menos onde o aparelho está pendente; null e episódio removido tiram', () => {
  const local = { 'serie:1:s1e1': 'amei', 'serie:1:s1e2': 'triste', 'serie:1:s1e3': 'chocado', 'serie:1:s1e4': 'amei' }
  const remoto = { reacoes: { 'serie:1:s1e1': 'engracado', 'serie:1:s1e2': null, 'serie:1:s1e3': 'amei', 'serie:1:s1e5': 'triste' }, removidos: { episodios: ['serie:1:s1e4'] } }
  assert.deepEqual(aplicarReacoes(local, remoto, ['serie:1:s1e3']), {
    'serie:1:s1e1': 'engracado', 'serie:1:s1e3': 'chocado', 'serie:1:s1e5': 'triste',
  })
  assert.deepEqual(aplicarReacoes(local, {}), local)
})

test('resumo da temporada: só a temporada pedida, mais escolhida primeiro', () => {
  const r = { 'serie:1:s1e1': 'amei', 'serie:1:s1e2': 'amei', 'serie:1:s1e3': 'chocado', 'serie:1:s10e1': 'triste', 'serie:1:s1e4': null }
  assert.deepEqual(resumoDasReacoes(r, 'serie:1:s1e').map((x) => [x.id, x.total]), [['amei', 2], ['chocado', 1]])
})
