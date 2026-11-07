/* Temas (palavras-chave traduzidas) e a logo do título no topo */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { MAX_TEMAS, palavrasChave, temasDoTitulo } from '@/utils/temasTitulo'
import { escolherLogos, logoClaro, luminanciaDosPixels } from '@/utils/logoTitulo'

test('temas: só os traduzidos, na ordem do TMDB, sem repetir rótulo nem gênero', () => {
  const filme = { keywords: [
    { id: 1, name: 'Time Travel' },
    { id: 2, name: 'duringcreditsstinger' },        // marca de produção: fora
    { id: 3, name: 'based on novel or book' },
    { id: 4, name: 'fairy tale' },
    { id: 5, name: 'based on fairy tale' },          // mesmo rótulo de "fairy tale": não repete
    { id: 6, name: 'musical' },                      // já é gênero
  ] }
  assert.deepEqual(temasDoTitulo(filme, { generos: ['Musical'] }), [
    { id: 1, nome: 'Viagem no tempo' }, { id: 3, nome: 'Baseado em livro' }, { id: 4, nome: 'Conto de fadas' },
  ])
  // série: a lista vem em "results"
  assert.deepEqual(temasDoTitulo({ results: [{ id: 9, name: 'zombie' }] }), [{ id: 9, nome: 'Zumbis' }])
  const muitos = { keywords: ['time travel', 'zombie', 'vampire', 'robot', 'dragon', 'magic', 'witch', 'heist', 'spy', 'pirate'].map((name, id) => ({ id: id + 1, name })) }
  assert.equal(temasDoTitulo(muitos).length, MAX_TEMAS)
  assert.deepEqual(temasDoTitulo(null), [])
})

test('logo: português do Brasil primeiro; a original só quando o nome é o mesmo; PNG antes de SVG', () => {
  const logos = [
    { file_path: '/en.png', iso_639_1: 'en', vote_average: 9, aspect_ratio: 3 },
    { file_path: '/pt.svg', iso_639_1: 'pt', iso_3166_1: 'BR', vote_average: 5, aspect_ratio: 3 },
    { file_path: '/ptbr.png', iso_639_1: 'pt', iso_3166_1: 'BR', vote_average: 1, aspect_ratio: 3 },
    { file_path: '/ptpt.png', iso_639_1: 'pt', iso_3166_1: 'PT', vote_average: 8, aspect_ratio: 3 },
    { file_path: '/simbolo.png', iso_639_1: null, vote_average: 7, aspect_ratio: 1.5 },
  ]
  // "Divertida Mente" ≠ "Inside Out": a logo em inglês diria outro nome
  // a de Portugal nunca entra (o nome lá costuma ser outro)
  assert.deepEqual(escolherLogos(logos, { titulo: 'Divertida Mente', tituloOriginal: 'Inside Out', idiomaOriginal: 'en' }), ['/ptbr.png', '/pt.svg'])
  // mesmo nome: a original entra depois das em português
  assert.deepEqual(escolherLogos(logos.filter((l) => l.iso_639_1 !== 'pt'), { titulo: 'The Boys', tituloOriginal: 'The Boys', idiomaOriginal: 'en' }), ['/en.png', '/simbolo.png'])
  // logo em pé (símbolo) fica de fora
  assert.deepEqual(escolherLogos([{ file_path: '/emPe.png', iso_639_1: 'pt', aspect_ratio: 0.6 }], { titulo: 'X', tituloOriginal: 'X' }), [])
  assert.deepEqual(escolherLogos(null), [])
})

test('logo clara o bastante para o fundo escuro (pixels transparentes não contam)', () => {
  const pixels = (cor, n = 10, alfa = 255) => Uint8ClampedArray.from(Array.from({ length: n }, () => [...cor, alfa]).flat())
  assert.equal(logoClaro(pixels([255, 255, 255])), true)          // branca
  assert.equal(logoClaro(pixels([229, 9, 20])), true)             // vermelha (Netflix): aparece
  assert.equal(logoClaro(pixels([20, 20, 20])), false)            // preta
  assert.equal(logoClaro(pixels([255, 255, 255], 10, 0)), false)  // toda transparente
  // branca com contorno preto fino: a média ainda é clara
  const mista = Uint8ClampedArray.from([...pixels([255, 255, 255], 8), ...pixels([0, 0, 0], 2)])
  assert.ok(luminanciaDosPixels(mista) > 0.7)
})

test('palavras-chave: todas, traduzidas quando dá, sem repetir nem gênero', () => {
  const filme = { keywords: [{ id: 1, name: 'time travel' }, { id: 2, name: 'dc universe (dcu)' }, { id: 3, name: 'musical' }, { id: 4, name: 'DC Universe (DCU)' }, { id: 5 }] }
  assert.deepEqual(palavrasChave(filme, { generos: ['Musical'] }), [
    { id: 1, nome: 'Viagem no tempo', traduzida: true },
    { id: 2, nome: 'dc universe (dcu)', traduzida: false },
  ])
  assert.deepEqual(palavrasChave(null), [])
})

test('logo marcada como do Brasil mas com o nome de Portugal (Clube de Combate): fica de fora', () => {
  const logos = [
    { iso_639_1: 'pt', iso_3166_1: 'BR', file_path: '/lyFSC5i078jk12aNH4wUCNbCV8e.png', vote_average: 6.7, aspect_ratio: 1.9 },
    { iso_639_1: 'pt', iso_3166_1: 'BR', file_path: '/8oP6FP00ygllBLBfgQGxTOcvspH.png', vote_average: 3.3, aspect_ratio: 1.9 },
    { iso_639_1: 'pt', iso_3166_1: 'BR', file_path: '/6H97sWKXNzm5VufwTHipUrdy5vL.png', vote_average: 0, aspect_ratio: 1.33 },
  ]
  assert.deepEqual(escolherLogos(logos, { titulo: 'Clube da Luta', tituloOriginal: 'Fight Club', idiomaOriginal: 'en' }), ['/6H97sWKXNzm5VufwTHipUrdy5vL.png'])
})
