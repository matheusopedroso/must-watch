/* Busca: filtros, subtítulo, "nada encontrado", páginas e cartões de pessoa (utils/busca.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  FILTROS_BUSCA, cartaoAtor, cartaoDiretor, cartaoDublador, filtrarMidias, juntarPagina, mesmoTermo, mostraGrupo,
  mostraMidias, nadaEncontrado, separarMidias, subtituloDaBusca, termosDaBusca,
} from '@/utils/busca'

const m = (chave, tipo) => ({ chave, tipo })
const vazio = { filme: 0, serie: 0, dublador: 0, ator: 0, diretor: 0, termo: 0 }

test('filtros: Tudo mostra todos; cada um mostra o seu', () => {
  assert.equal(FILTROS_BUSCA[0].id, 'todos')
  assert.ok(mostraGrupo('todos', 'ator'))
  assert.ok(mostraGrupo('ator', 'ator'))
  assert.ok(!mostraGrupo('filme', 'ator'))
  assert.ok(mostraMidias('todos') && mostraMidias('filme') && mostraMidias('serie'))
  assert.ok(!mostraMidias('ator') && !mostraMidias('termo'))
})

test('filtrarMidias: só Filmes e Séries filtram as listas mistas', () => {
  const lista = [m('a', 'filme'), m('b', 'serie')]
  assert.deepEqual(filtrarMidias(lista, 'filme').map((x) => x.chave), ['a'])
  assert.deepEqual(filtrarMidias(lista, 'serie').map((x) => x.chave), ['b'])
  assert.equal(filtrarMidias(lista, 'todos'), lista)
  assert.equal(filtrarMidias(lista, 'ator'), lista)
  assert.deepEqual(filtrarMidias(null, 'filme'), [])
})

test('subtituloDaBusca: estado e contagens, na ordem da tela', () => {
  assert.equal(subtituloDaBusca('buscando', vazio), 'buscando…')
  assert.match(subtituloDaBusca('inicio', vazio), /^filmes, séries/)
  assert.match(subtituloDaBusca('erro', vazio), /^filmes, séries/)
  assert.equal(subtituloDaBusca('pronto', vazio), 'nenhum resultado')
  assert.equal(subtituloDaBusca('pronto', { ...vazio, termo: 2, filme: 1, ator: 3 }), '1 filme · 3 atores · 2 termos')
})

test('nadaEncontrado: no filtro escolhido; em Tudo, em grupo nenhum', () => {
  assert.equal(nadaEncontrado('buscando', 'todos', vazio), false)
  assert.equal(nadaEncontrado('pronto', 'todos', vazio), true)
  assert.equal(nadaEncontrado('pronto', 'todos', { ...vazio, termo: 1 }), false)
  assert.equal(nadaEncontrado('pronto', 'ator', { ...vazio, filme: 5 }), true)
  assert.equal(nadaEncontrado('pronto', 'filme', { ...vazio, filme: 5 }), false)
})

test('separarMidias e juntarPagina (sem repetir)', () => {
  const pagina1 = separarMidias([m('a', 'filme'), m('b', 'serie'), m('c', 'pessoa')])
  assert.deepEqual(pagina1, { filmes: [m('a', 'filme')], series: [m('b', 'serie')] })
  const juntas = juntarPagina(pagina1, [m('a', 'filme'), m('d', 'filme'), m('b', 'serie'), m('e', 'serie')])
  assert.deepEqual(juntas.filmes.map((x) => x.chave), ['a', 'd'])
  assert.deepEqual(juntas.series.map((x) => x.chave), ['b', 'e'])
})

test('termos: gêneros primeiro, palavras-chave marcadas; mesmoTermo', () => {
  const termos = termosDaBusca([{ id: 18, nome: 'Drama', tipo: 'genero' }], [{ id: 5, nome: 'heist' }])
  assert.deepEqual(termos.map((t) => t.tipo), ['genero', 'keyword'])
  assert.ok(mesmoTermo({ id: 5, tipo: 'keyword' }, termos[1]))
  assert.ok(!mesmoTermo({ id: 5, tipo: 'genero' }, termos[1]))
  assert.ok(!mesmoTermo(null, termos[1]))
})

test('cartões de pessoa: destino e detalhe', () => {
  const dub = cartaoDublador({ id: 7, nome: 'Zeca', obras: 1, estudio: 'Vozes' }, '/f.jpg')
  assert.deepEqual(dub, {
    chave: 'dub-7', foto: '/f.jpg', icone: 'microfone', nome: 'Zeca', detalhe: '1 título dublado · Vozes',
    destino: { name: 'ator', params: { id: '7' }, query: { aba: 'dublados' } },
  })
  assert.equal(cartaoDublador({ id: 8, nome: 'X' }).detalhe, '0 títulos dublados')
  assert.deepEqual(cartaoAtor({ id: 31, nome: 'Tom' }).destino, { name: 'ator', params: { id: '31' } })
  const local = cartaoAtor({ local: 'mw-fulano', nome: 'Fulano' })
  assert.equal(local.chave, 'mw-fulano')
  assert.equal(local.detalhe, 'Pessoa do app')
  // ator e diretor do TMDB: os títulos pelos quais são conhecidos (vêm na busca)
  assert.equal(cartaoAtor({ id: 31, nome: 'Tom', conhecidaPor: ['Matrix', 'John Wick'] }).detalhe, 'Matrix · John Wick')
  assert.equal(cartaoDiretor({ id: 9, nome: 'Ana' }).detalhe, '')
  assert.deepEqual(local.destino.params, { id: 'mw-fulano' })
  assert.equal(cartaoAtor({ nome: 'Sem id' }).destino, null)
  assert.equal(cartaoDiretor({ id: 9, nome: 'Ana' }).destino, '/diretor/9')
  assert.equal(cartaoDiretor({ nome: 'Sem id' }).destino, null)
})
