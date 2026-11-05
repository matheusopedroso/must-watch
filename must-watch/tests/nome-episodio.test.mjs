import { test } from 'node:test'
import assert from 'node:assert/strict'
import { algumGenerico, nomeDoEpisodio, nomeGenerico } from '../src/utils/nomeEpisodio.js'

test('nome genérico: só o número, em várias línguas, ou vazio', () => {
  for (const n of ['Episódio 4', 'Episodio 12', 'Episode 3', 'Épisode 2', 'Ep. 7', 'Capítulo 9', 'Chapter 1', '第4話', '12', '', null, '  ']) {
    assert.equal(nomeGenerico(n), true, String(n))
  }
  for (const n of ['O Inverno Está Chegando', 'Pilot', 'Episódio Final', 'Episode 4: The Return', '4 Estações']) {
    assert.equal(nomeGenerico(n), false, n)
  }
})

test('o nome a mostrar: traduzido, inglês, número', () => {
  assert.equal(nomeDoEpisodio('O Começo', 'The Beginning', 1), 'O Começo')
  assert.equal(nomeDoEpisodio('Episódio 1', 'The Beginning', 1), 'The Beginning')
  assert.equal(nomeDoEpisodio('Episódio 1', 'Episode 1', 1), 'Episódio 1')
  assert.equal(nomeDoEpisodio('', undefined, 0), '')
  assert.equal(algumGenerico([{ name: 'A' }, { name: 'Episódio 2' }]), true)
  assert.equal(algumGenerico([{ name: 'A' }]), false)
})
