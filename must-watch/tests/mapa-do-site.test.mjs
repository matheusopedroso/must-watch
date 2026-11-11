import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  urlset, indiceDeMapas, caminhosDosTitulos, caminhosDasPessoas, caminhosDasColecoes, caminhosDosPersonagens, caminhosDosEstudios, arquivosDoMapa, arquivoDoCaminho, parteDaLista, partesDe,
} from '@/utils/mapaDoSite'

test('títulos dublados viram endereços de título', () => {
  assert.deepEqual(caminhosDosTitulos({ versao: 1, obras: 'f603 s1399 x9' }), ['/titulo/filme/603', '/titulo/serie/1399'])
  assert.deepEqual(caminhosDosTitulos(null), [])
})

test('pessoas com obra, as de mais títulos primeiro', () => {
  const doc = { versao: 2, dados: JSON.stringify({
    7339: ['Wendel Bezerra', null, 300, ['Unidub', 'Dublavideo']],
    'mw-fulano': ['Fulano', null, 2, ['Dublavídeo']],
    9: ['Sem obra', null, 0, []],
  }) }
  const { vozes } = caminhosDasPessoas([doc, null])
  assert.deepEqual(vozes, ['/ator/7339', '/ator/mw-fulano'])
})

test('XML: endereço completo e escapado', () => {
  const xml = urlset(['/titulo/filme/1', '/estudio/a&b'])
  assert.match(xml, /^<\?xml version="1.0" encoding="UTF-8"\?>/)
  assert.ok(xml.includes('<loc>https://mustwatch.com.br/titulo/filme/1</loc>'))
  assert.ok(xml.includes('a&amp;b'))
  assert.ok(indiceDeMapas(['sitemap-paginas.xml']).includes('<sitemap><loc>https://mustwatch.com.br/sitemap-paginas.xml</loc></sitemap>'))
})

test('divide em arquivos pelo limite', () => {
  assert.equal(partesDe(0, 10), 1)
  assert.equal(partesDe(25, 10), 3)
  assert.deepEqual(parteDaLista([1, 2, 3, 4, 5], 2, 2), [3, 4])
  assert.deepEqual(arquivosDoMapa({ titulos: 25, vozes: 5 }, 10), [
    'sitemap-paginas.xml', 'sitemap-titulos-1.xml', 'sitemap-titulos-2.xml', 'sitemap-titulos-3.xml', 'sitemap-vozes-1.xml', 'sitemap-estudios.xml', 'sitemap-colecoes.xml', 'sitemap-personagens.xml',
  ])
})

test('qual arquivo foi pedido', () => {
  assert.deepEqual(arquivoDoCaminho('/sitemap.xml'), { tipo: 'indice' })
  assert.deepEqual(arquivoDoCaminho('/sitemap-titulos-2.xml'), { tipo: 'titulos', parte: 2 })
  assert.deepEqual(arquivoDoCaminho('/sitemap-vozes-1.xml?x=1'), { tipo: 'vozes', parte: 1 })
  assert.deepEqual(arquivoDoCaminho('/sitemap-estudios.xml'), { tipo: 'estudios' })
  assert.deepEqual(arquivoDoCaminho('/sitemap-colecoes.xml'), { tipo: 'colecoes' })
  assert.deepEqual(arquivoDoCaminho('/sitemap-personagens.xml'), { tipo: 'personagens' })
  for (const ruim of ['/sitemap-titulos-0.xml', '/sitemap-outro.xml', '/robots.txt', '/sitemap-titulos-1.xml.bak']) {
    assert.equal(arquivoDoCaminho(ruim), null, ruim)
  }
})

test('coleções: a montada vai pela página dela, a do TMDB pela franquia automática, na ordem da faixa', () => {
  const doc = { itens: {
    'terror-80': { slug: 'terror-80', ordem: 1 },
    'tmdb-1241': { slug: 'tmdb-1241', tmdb: 1241, ordem: 0 },
    'sem-ordem': { slug: 'sem-ordem' },
    'Ruim/../x': { slug: 'Ruim/../x', ordem: 2 }, // slug fora do formato: fica de fora
  } }
  assert.deepEqual(caminhosDasColecoes(doc), ['/franquia/1241', '/colecao/terror-80', '/colecao/sem-ordem'])
  assert.deepEqual(caminhosDasColecoes(null), [])
  assert.match(urlset(caminhosDasColecoes(doc)), /<loc>https:\/\/mustwatch\.com\.br\/franquia\/1241<\/loc>/)
})

test('personagens marcantes: só caminhos de personagem válidos, sem documento vira lista vazia', () => {
  assert.deepEqual(caminhosDosPersonagens(null), [])
  assert.deepEqual(caminhosDosPersonagens({ caminhos: ['/personagem/serie/37854/luffy', '/titulo/filme/1', '/personagem/filme/603/neo', '/personagem/anime/1/x'] }),
    ['/personagem/serie/37854/luffy', '/personagem/filme/603/neo'])
  assert.equal(caminhosDosPersonagens({ caminhos: ['/personagem/filme/1/a', '/personagem/filme/2/b'] }, 1).length, 1)
})

test('estúdios do mapa: só os do cadastro com 3+ títulos, os maiores primeiro', () => {
  const doc = { versao: 1, dados: JSON.stringify([
    ['acrisound', 'Acrisound', '', '', '', 0, 1, 12],
    ['delart', 'Delart', '', '', '', 0, 812, 140],
    ['unidub', 'Unidub', '', '', '', 0, 90, 60],
    ['tres', 'Três', '', '', '', 1, 3, 2],
  ]) }
  assert.deepEqual(caminhosDosEstudios(doc), ['/estudio/delart', '/estudio/unidub', '/estudio/tres'])
  assert.deepEqual(caminhosDosEstudios(null), [])
})
