/* "Terminou de ver?": o que perguntar e o que descartar (utils/comecadosFora.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ESPERA_MS, VALIDADE_MS, comecadoJaVisto, detalheDoComecado, midiaDoComecado, separarComecados } from '@/utils/comecadosFora'

const AGORA = 1_000_000_000_000
const filme = (id, atras, extra = {}) => ({ tipo: 'filme', id, titulo: `F${id}`, quando: AGORA - atras, ...extra })
const ep = (id, t, e, atras) => ({ tipo: 'serie', id, titulo: `S${id}`, temporada: t, episodio: e, quando: AGORA - atras })

test('pergunta o que abriu há mais de 20 min; espera o que abriu agora', () => {
  const { perguntar, descartar } = separarComecados({ 'filme:1': filme(1, ESPERA_MS + 1), 'filme:2': filme(2, 60_000) }, { agora: AGORA })
  assert.deepEqual(perguntar.map((i) => i.chave), ['filme:1'])
  assert.deepEqual(descartar, [])
})

test('descarta o vencido, o incompleto e o que já foi visto aqui', () => {
  const { perguntar, descartar } = separarComecados({
    'filme:1': filme(1, VALIDADE_MS + 1),
    'filme:2': { tipo: 'filme', quando: AGORA - ESPERA_MS * 2 },
    'filme:3': filme(3, ESPERA_MS * 2),
    'serie:9:s1e1': { tipo: 'serie', id: 9, quando: AGORA - ESPERA_MS * 2 },
  }, { agora: AGORA, jaVisto: (i) => i.id === 3 })
  assert.deepEqual(perguntar, [])
  assert.deepEqual(descartar.sort(), ['filme:1', 'filme:2', 'filme:3', 'serie:9:s1e1'])
})

test('série: só o episódio mais recente; os anteriores saem', () => {
  const { perguntar, descartar } = separarComecados({
    'serie:5:s1e3': ep(5, 1, 3, ESPERA_MS * 5),
    'serie:5:s1e4': ep(5, 1, 4, ESPERA_MS * 2),
  }, { agora: AGORA })
  assert.deepEqual(perguntar.map((i) => i.chave), ['serie:5:s1e4'])
  assert.deepEqual(descartar, ['serie:5:s1e3'])
})

test('no máximo 3 perguntas, a mais recente primeiro', () => {
  const comecados = Object.fromEntries([1, 2, 3, 4].map((id) => [`filme:${id}`, filme(id, ESPERA_MS * (id + 1))]))
  assert.deepEqual(separarComecados(comecados, { agora: AGORA }).perguntar.map((i) => i.id), [1, 2, 3])
})

test('já visto: o filme pelo histórico, o episódio pelos episódios vistos', () => {
  const historico = {
    jaAssistiu: (chave) => chave === 'filme:1',
    episodioVisto: (serie, t, e) => serie === 'serie:5' && t === 1 && e === 3,
  }
  assert.equal(comecadoJaVisto(filme(1, 0), historico), true)
  assert.equal(comecadoJaVisto(ep(5, 1, 3, 0), historico), true)
  assert.equal(comecadoJaVisto(ep(5, 1, 4, 0), historico), false)
})

test('o detalhe e o título no formato do histórico', () => {
  assert.equal(detalheDoComecado(ep(5, 2, 7, 0)), 'T2E7')
  assert.equal(detalheDoComecado(filme(1, 0, { ano: 1999 })), '1999')
  assert.deepEqual(midiaDoComecado(ep(5, 2, 7, 0)), { chave: 'serie:5', tipo: 'serie', id: 5, titulo: 'S5', ano: null, poster: null, imdb: null })
  assert.equal(midiaDoComecado(filme(1, 0, { imdb: 'tt0133093' })).imdb, 'tt0133093')
})
