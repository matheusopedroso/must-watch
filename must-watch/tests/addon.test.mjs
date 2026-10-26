/* O addon do Stremio e do Nuvio (functions/addon.js): rota, manifesto, metas e a fila do Continuar */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { lerRota, manifestoDe, paginaDe, metaDe, seriesDoContinuar, tokenValido, novoToken } = require('../functions/addon.js')

const TOKEN = 'a'.repeat(32)

test('token: aleatório, 32 caracteres, só do alfabeto de URL', () => {
  const t = novoToken()
  assert.equal(t.length, 32)
  assert.ok(tokenValido(t))
  assert.notEqual(t, novoToken())
  assert.equal(tokenValido('curto'), false)
  assert.equal(tokenValido('../../etc'), false)
})

test('rota: manifesto, catálogo e a página seguinte', () => {
  assert.deepEqual(lerRota(`/addon/${TOKEN}/manifest.json`), { token: TOKEN, recurso: 'manifest' })
  assert.deepEqual(lerRota(`/addon/${TOKEN}/catalog/movie/mw-quero-ver.json`), { token: TOKEN, recurso: 'catalog', tipo: 'movie', id: 'mw-quero-ver', skip: 0 })
  assert.deepEqual(lerRota(`/addon/${TOKEN}/catalog/series/mw-lista-abc123/skip=100.json`), { token: TOKEN, recurso: 'catalog', tipo: 'series', id: 'mw-lista-abc123', skip: 100 })
  // sem o /addon (o Hosting às vezes já tira)
  assert.equal(lerRota(`/${TOKEN}/manifest.json`).recurso, 'manifest')
})

test('rota: o resto é recusado (nada de stream, tipo estranho ou token inválido)', () => {
  assert.equal(lerRota(`/addon/${TOKEN}/stream/movie/tt0111161.json`), null)
  assert.equal(lerRota(`/addon/${TOKEN}/catalog/tv/mw-quero-ver.json`), null)
  assert.equal(lerRota(`/addon/${TOKEN}/catalog/movie/top.json`), null)
  assert.equal(lerRota('/addon/x/manifest.json'), null)
  assert.equal(lerRota(''), null)
})

test('manifesto: só catálogo, um por tipo que a lista tem, Continuar sempre', () => {
  const m = manifestoDe({
    queroVer: [{ tipo: 'filme', id: 1 }],
    listas: [{ id: 'l1', nome: 'Natal', itens: [{ tipo: 'filme', id: 2 }, { tipo: 'serie', id: 3 }] }, { id: 'l2', nome: 'Vazia', itens: [] }],
  })
  assert.deepEqual(m.resources, ['catalog'])
  assert.deepEqual(m.idPrefixes, ['tt'])
  assert.deepEqual(m.catalogs.map((c) => `${c.type}:${c.id}`), ['movie:mw-quero-ver', 'series:mw-continuar', 'movie:mw-lista-l1', 'series:mw-lista-l1'])
  assert.match(m.version, /^1\.\d+\.0$/)
})

test('manifesto: a versão muda quando os catálogos mudam; sem o plano, nenhum catálogo', () => {
  const a = manifestoDe({ listas: [{ id: 'l1', nome: 'A', itens: [{ tipo: 'filme', id: 1 }] }] })
  const b = manifestoDe({ listas: [{ id: 'l1', nome: 'B', itens: [{ tipo: 'filme', id: 1 }] }] })
  assert.notEqual(a.version, b.version)
  const parado = manifestoDe({ queroVer: [{ tipo: 'filme', id: 1 }], ativo: false })
  assert.deepEqual(parado.catalogs, [])
  assert.match(parado.description, /plano Pro/)
})

test('página: só o tipo pedido, do mais novo para o mais antigo, de 100 em 100', () => {
  const itens = Array.from({ length: 150 }, (_, i) => ({ tipo: i % 2 ? 'serie' : 'filme', id: i + 1, adicionado: i }))
  const filmes = paginaDe(itens, 'filme')
  assert.equal(filmes.length, 75)
  assert.equal(filmes[0].id, 149)
  assert.equal(paginaDe(itens, 'filme', 70).length, 5)
})

test('meta: com o IMDb vira prévia; sem, fica de fora', () => {
  assert.deepEqual(metaDe({ titulo: 'Ruptura', poster: '/p.jpg', ano: 2022 }, 'tt11280740', 'series'), {
    id: 'tt11280740', type: 'series', name: 'Ruptura', poster: 'https://image.tmdb.org/t/p/w342/p.jpg', posterShape: 'poster', releaseInfo: '2022',
  })
  assert.equal(metaDe({ titulo: 'X' }, null, 'movie'), null)
  assert.equal(metaDe({ titulo: 'X' }, 'abc', 'movie'), null)
})

test('Continuar: as séries pela data do último episódio visto, sem as apagadas', () => {
  const ids = seriesDoContinuar([
    { chave: 'serie:10:s1e1', quando: 100 },
    { chave: 'serie:20:s2e5', quando: 300 },
    { chave: 'serie:10:s1e2', quando: 400 },
    { chave: 'serie:30:s1e1', quando: 500, removido: true },
    { chave: 'filme:9', quando: 900 },
  ])
  assert.deepEqual(ids, [10, 20])
})
