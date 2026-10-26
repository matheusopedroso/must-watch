/* Página do episódio: chave, elenco, avaliação, "⋮ Mais", dublagem (utils/episodio.js) e a data curta (utils/midia.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  abaInicialDoElenco, abasDoElenco, chaveDoEpisodio, duracaoDoEpisodio, gruposDoElenco, linkImdbDoEpisodio,
  opcoesMaisDoEpisodio, serieParaDublagem, tituloDaAvaliacao,
} from '@/utils/episodio'
import { dataCurta, dataEnxuta } from '@/utils/midia'

test('chave e duração', () => {
  assert.equal(chaveDoEpisodio('serie:1399', 1, 3), 'serie:1399:s1e3')
  assert.equal(chaveDoEpisodio(null, 1, 3), null)
  assert.equal(chaveDoEpisodio('serie:1', 0, 3), null)
  assert.equal(duracaoDoEpisodio(47), '47 min')
  assert.equal(duracaoDoEpisodio(null), '')
})

test('elenco: grupos, abas só com gente, aba inicial', () => {
  const ep = { elenco: ['a', 'b'], convidados: ['c'] }
  const grupos = gruposDoElenco(ep)
  assert.deepEqual(grupos, { principais: ['a', 'b'], convidados: ['c'], extras: [] })
  assert.deepEqual(gruposDoElenco({ elencoPrincipal: ['x'], elenco: ['a', 'b'] }).principais, ['x'])
  assert.deepEqual(abasDoElenco(grupos).map((a) => [a.id, a.total]), [['principais', 2], ['convidados', 1]])
  assert.deepEqual(abasDoElenco(gruposDoElenco(null)), [])
  assert.equal(abaInicialDoElenco({ elencoPrincipal: ['x'] }), 'principais')
  assert.equal(abaInicialDoElenco({ elencoPrincipal: [], convidados: ['c'] }), 'convidados')
  assert.equal(abaInicialDoElenco({}), 'extras')
})

test('título da avaliação e "⋮ Mais"', () => {
  assert.equal(tituloDaAvaliacao({ serie: 'Ruptura', temporada: 1, numero: 3, nome: 'Macrodados' }), 'Ruptura — T1E3 · Macrodados')
  assert.equal(tituloDaAvaliacao({ temporada: 2, numero: 1 }), 'Série — T2E1')
  assert.deepEqual(opcoesMaisDoEpisodio({ imdb: 'tt1' }).map((o) => o.id), ['imdb'])
  assert.deepEqual(opcoesMaisDoEpisodio({}), [])
  assert.equal(linkImdbDoEpisodio({ imdb: 'tt123' }), 'https://www.imdb.com/title/tt123/')
  assert.equal(linkImdbDoEpisodio({}), null)
})

test('série no formato do cadastro de dublagem: sem os especiais', () => {
  const r = serieParaDublagem({ id: 1, tipo: 'serie', chave: 'serie:1', titulo: 'X' },
    { poster_path: '/p.jpg', ano: 2020, seasons: [{ season_number: 0 }, { season_number: 1 }, { season_number: 2 }] })
  assert.deepEqual(r, { id: 1, tipo: 'serie', chave: 'serie:1', titulo: 'X', poster: '/p.jpg', ano: 2020, temporadasDetalhes: [{ numero: 1 }, { numero: 2 }] })
  assert.deepEqual(serieParaDublagem({ id: 1 }, null).temporadasDetalhes, [])
})

test('dataCurta: a mesma em todo o app', () => {
  assert.match(dataCurta('2024-03-12'), /12.*mar.*2024/)
  assert.equal(dataCurta('2024'), '2024')
  assert.equal(dataCurta('2024-03'), '2024-03')
  assert.equal(dataCurta(''), '')
  assert.equal(dataCurta(null), '')
})

test('dataEnxuta: a curta sem os "de"; data incompleta volta como veio', () => {
  assert.equal(dataEnxuta('2025-11-28'), dataCurta('2025-11-28').replaceAll(' de ', ' '))
  assert.doesNotMatch(dataEnxuta('2025-11-28'), / de /)
  assert.equal(dataEnxuta('1965'), '1965')
  assert.equal(dataEnxuta(null), '')
})
