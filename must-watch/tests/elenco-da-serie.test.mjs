/* A ordem do elenco das séries (utils/elencoDaSerie.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ordenarElencoDaSerie } from '@/utils/elencoDaSerie'

const p = (name, order, total_episode_count) => ({ name, order, total_episode_count })

test('The Office: Steve Carell (o 1º creditado, saiu na 7ª) volta para a frente', () => {
  const cast = [
    p('Rainn Wilson', 1, 186), p('John Krasinski', 2, 186), p('Jenna Fischer', 3, 186), p('Leslie David Baker', 15, 186),
    p('Brian Baumgartner', 16, 186), p('Angela Kinsey', 20, 186), p('B.J. Novak', 4, 165), p('Ed Helms', 5, 151),
    p('Steve Carell', 0, 140), p('Rashida Jones', 6, 26),
  ]
  assert.deepEqual(ordenarElencoDaSerie(cast).map((x) => x.name).slice(0, 8), [
    'Steve Carell', 'Rainn Wilson', 'John Krasinski', 'Jenna Fischer', 'B.J. Novak', 'Ed Helms', 'Leslie David Baker', 'Brian Baumgartner',
  ])
})

test('creditado que fez poucos episódios (Sean Bean em GoT) não passa na frente; sem `order`, só os episódios', () => {
  const cast = [p('Peter Dinklage', 0, 73), p('Emilia Clarke', 8, 73), p('Sean Bean', 2, 10), p('Kit Harington', 1, 73)]
  assert.deepEqual(ordenarElencoDaSerie(cast).map((x) => x.name), ['Peter Dinklage', 'Kit Harington', 'Emilia Clarke', 'Sean Bean'])
  const semOrdem = [{ name: 'A', total_episode_count: 3 }, { name: 'B', total_episode_count: 9 }]
  assert.deepEqual(ordenarElencoDaSerie(semOrdem).map((x) => x.name), ['B', 'A'])
  assert.deepEqual(ordenarElencoDaSerie(null), [])
})
