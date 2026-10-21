/* Trailers do título (services/tmdb/detalhes.js → trailersDe): um por versão, e nada de Portugal */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { trailersDe } from '@/utils/trailers'

const v = (key, name, lang, pais = null, extra = {}) => ({ site: 'YouTube', type: 'Trailer', key, name, iso_639_1: lang, iso_3166_1: pais, official: true, published_at: '2024-01-01', ...extra })

test('trailersDe: dublado, legendado e original; os de Portugal ficam de fora', () => {
  const lista = trailersDe([
    v('pt1', 'Trailer Dobrado', 'pt', 'PT'),
    v('pt2', 'Trailer Oficial (Portugal)', 'pt', null),
    v('br1', 'Trailer Dublado', 'pt', 'BR'),
    v('br2', 'Trailer Legendado', 'pt', 'BR'),
    v('en1', 'Official Trailer', 'en', 'US'),
  ])
  assert.deepEqual(lista.map((t) => [t.versao, t.chave]), [['dublado', 'br1'], ['legendado', 'br2'], ['original', 'en1']])
  assert.deepEqual(trailersDe([v('pt3', 'Trailer', 'pt', 'PT')]), [])
})
