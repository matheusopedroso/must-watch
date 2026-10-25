import { test } from 'node:test'
import assert from 'node:assert/strict'
import { faixaDaNota, gradeDeNotas } from '../src/utils/notasEpisodios.js'

test('faixas: cada nota cai numa só, de cima para baixo', () => {
  assert.equal(faixaDaNota(9.5), 'absoluto')
  assert.equal(faixaDaNota(9.0), 'incrivel')
  assert.equal(faixaDaNota(8.4), 'otimo')
  assert.equal(faixaDaNota(7), 'bom')
  assert.equal(faixaDaNota(6.2), 'mediano')
  assert.equal(faixaDaNota(3), 'ruim')
  assert.equal(faixaDaNota(null), null)
})

test('grade: temporadas em ordem, sem especiais; sem ar ou poucos votos fica sem nota e fora da média', () => {
  const g = gradeDeNotas([
    { numero: 2, episodios: [{ numero: 1, nota: 8, votos: 10, data: '2024-01-01' }] },
    { numero: 0, episodios: [{ numero: 1, nota: 9, votos: 50 }] },
    {
      numero: 1,
      episodios: [
        { numero: 2, nota: 9.04, votos: 20, data: '2023-01-08' },
        { numero: 1, nota: 8.36, votos: 20, data: '2023-01-01' },
        { numero: 3, nota: 10, votos: 2, data: '2023-01-15' }, // poucos votos
        { numero: 4, nota: 7, votos: 30, data: '2099-01-01' }, // ainda não foi ao ar
      ],
    },
  ], '2025-01-01')
  assert.deepEqual(g.temporadas.map((t) => t.numero), [1, 2])
  assert.equal(g.linhas, 4)
  const t1 = g.temporadas[0]
  assert.deepEqual(t1.episodios.map((e) => e.nota), [8.4, 9, null, null])
  assert.equal(t1.media, 8.7)
  assert.equal(t1.faixaMedia, 'otimo')
  assert.deepEqual(gradeDeNotas([]), { temporadas: [], linhas: 0 })
})
