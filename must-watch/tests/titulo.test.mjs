import { test } from 'node:test'
import assert from 'node:assert/strict'
import { corMetacritic, linkImdb, linksExternos, metaDoTitulo, opcoesMaisAcoes, statusDaSerie } from '../src/utils/titulo.js'
import { lancadosNaTemporada, progressoPorTemporada, somarProgresso, vistosPorTemporada } from '../src/utils/progressoSerie.js'

test('metadados: filme com ano e duração; série com temporadas, episódios e duração por ep.', () => {
  const filme = metaDoTitulo({ tipo: 'filme', ano: 2019, duracao: 130 })
  assert.equal(filme.length, 2)
  assert.equal(filme[0], 2019)
  const serie = metaDoTitulo({ tipo: 'serie', ano: 2021, temporadas: 3, episodios: 30, duracao: 45 })
  assert.deepEqual(serie.slice(0, 3), [2021, '3 temporadas', '30 episódios'])
  assert.ok(serie[3].endsWith('por ep.'))
  assert.deepEqual(metaDoTitulo({ tipo: 'serie' }), ['Série'])
  assert.deepEqual(metaDoTitulo(null), [])
  // o banner: série sem episódios nem duração por ep.; filme igual
  assert.deepEqual(metaDoTitulo({ tipo: 'serie', ano: 2021, temporadas: 3, episodios: 30, duracao: 45 }, { curto: true }), [2021, '3 temporadas'])
  assert.equal(metaDoTitulo({ tipo: 'filme', ano: 2019, duracao: 130 }, { curto: true }).length, 2)
})

test('IMDb: pelo id, ou a busca pelo nome', () => {
  assert.equal(linkImdb({ imdb: 'tt123' }), 'https://www.imdb.com/title/tt123/')
  assert.equal(linkImdb({ titulo: 'Cidade de Deus' }), 'https://www.imdb.com/find/?q=Cidade%20de%20Deus')
})

test('Metacritic: verde a partir de 61, amarelo de 40 a 60, vermelho abaixo', () => {
  assert.deepEqual([corMetacritic(61), corMetacritic(60), corMetacritic(40), corMetacritic(39)], ['boa', 'media', 'media', 'ruim'])
})

test('vistos por temporada, só da série pedida', () => {
  const vistos = vistosPorTemporada({ 'serie:5:s1e1': 1, 'serie:5:s1e2': 1, 'serie:5:s2e1': 1, 'serie:50:s1e1': 1 }, 'serie:5')
  assert.deepEqual([...vistos], [[1, 2], [2, 1]])
})

test('lançados: tudo sem próximo anunciado; nada depois dele; até o anterior na mesma temporada', () => {
  const proximo = { data: '2026-11-01', temporada: 2, episodio: 4 }
  assert.equal(lancadosNaTemporada({ numero: 1, episodios: 10 }, proximo), 10)
  assert.equal(lancadosNaTemporada({ numero: 2, episodios: 8 }, proximo), 3)
  assert.equal(lancadosNaTemporada({ numero: 3, episodios: 8 }, proximo), 0)
  assert.equal(lancadosNaTemporada({ numero: 2, episodios: 8 }, null), 8)
})

test('progresso por temporada e da série: em dia conta 100%, mesmo com episódios por lançar', () => {
  const temporadas = [{ numero: 1, episodios: 10 }, { numero: 2, episodios: 8 }]
  const proximo = { data: '2026-11-01', temporada: 2, episodio: 4 }
  const mapa = progressoPorTemporada(temporadas, new Map([[1, 10], [2, 5]]), proximo) // 5 vistos, só 3 lançados
  assert.deepEqual(mapa.get(1), { lancados: 10, vistos: 10, completa: true })
  assert.deepEqual(mapa.get(2), { lancados: 3, vistos: 3, completa: true })
  assert.deepEqual(somarProgresso(mapa), { lancados: 13, vistos: 13, pct: 100 })
  assert.deepEqual(somarProgresso(new Map()), { lancados: 0, vistos: 0, pct: 0 })
})

const ids = (estado) => opcoesMaisAcoes(estado).map((o) => o.id)

test('"⋮ Mais" de um filme: imagem, IMDb, guia, Letterboxd e "Não me mostre"', () => {
  const filme = { tipo: 'filme', id: 7, imdb: 'tt7' }
  assert.deepEqual(ids({ midia: filme, podeGerarImagem: true }), ['imagem', 'imdb', 'guia', 'letterboxd', 'esconder'])
  assert.deepEqual(ids({ midia: { tipo: 'filme', id: 7 } }), ['letterboxd', 'esconder']) // sem IMDb nem imagem
})

test('"⋮ Mais" de uma série: pausar (ou retomar, ligada), sem Letterboxd; admin vê a Pluto', () => {
  const serie = { tipo: 'serie', id: 5, imdb: 'tt5' }
  assert.deepEqual(ids({ midia: serie }), ['pausar', 'imdb', 'guia', 'esconder'])
  const pausada = opcoesMaisAcoes({ midia: serie, pausada: true, escondido: true, ehAdmin: true })
  assert.deepEqual(pausada.map((o) => o.id), ['retomar', 'imdb', 'guia', 'mostrar', 'pluto'])
  assert.deepEqual(pausada.filter((o) => o.ativa).map((o) => o.id), ['retomar', 'mostrar']) // acendem o "Mais"
  // o plano de maratona: só com conta; com plano, acende
  assert.deepEqual(ids({ midia: serie, maratona: 'nova' }).slice(0, 2), ['maratona', 'pausar'])
  assert.equal(opcoesMaisAcoes({ midia: serie, maratona: 'tem' })[0].ativa, true)
  assert.ok(!ids({ midia: { tipo: 'filme', id: 7 }, maratona: 'nova' }).includes('maratona'))
})

test('a descrição da imagem muda entre série e filme; sem título, nada', () => {
  const [img] = opcoesMaisAcoes({ midia: { tipo: 'serie', id: 1 }, podeGerarImagem: true })
  assert.match(img.descricao, /progresso nesta série/)
  assert.deepEqual(opcoesMaisAcoes({ midia: null }), [])
})

test('links externos: guia só com IMDb, Letterboxd só para filme', () => {
  assert.deepEqual(linksExternos({ tipo: 'filme', id: 7, imdb: 'tt7' }), {
    imdb: 'https://www.imdb.com/title/tt7/',
    guia: 'https://www.imdb.com/title/tt7/parentalguide',
    letterboxd: 'https://letterboxd.com/tmdb/7/',
  })
  const serie = linksExternos({ tipo: 'serie', id: 5, titulo: 'X' })
  assert.equal(serie.guia, '')
  assert.equal(serie.letterboxd, '')
})

test('situação da série em português; desconhecida, nada', () => {
  assert.equal(statusDaSerie('Returning Series'), 'Em exibição')
  assert.equal(statusDaSerie('Canceled'), 'Cancelada')
  assert.equal(statusDaSerie('Pilot'), null)
  assert.equal(statusDaSerie(undefined), null)
})

test('opcoesMaisAcoes: "Legenda em português" só para o admin e só em clássico do acervo', () => {
  const nosferatu = { chave: 'filme:653', tipo: 'filme', id: 653, titulo: 'Nosferatu' }
  const outro = { chave: 'filme:550', tipo: 'filme', id: 550, titulo: 'Clube da Luta' }
  assert.ok(ids({ midia: nosferatu, ehAdmin: true }).includes('legenda'))
  assert.equal(ids({ midia: nosferatu, ehAdmin: false }).includes('legenda'), false)
  assert.equal(ids({ midia: outro, ehAdmin: true }).includes('legenda'), false)
})
