import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  colecaoDaLista, colecoesDaInicio, colecoesDoTitulo, colecoesEmOrdem, entradaDaFranquiaTmdb, infoDaColecao,
  montarColecao, moverColecao, proximaOrdem, rotaDaColecao, slugDaColecao, tituloDaColecao, unidadeDosTitulos,
} from '@/utils/colecoes'
import { resumoDaFranquia } from '@/utils/franquia'

test('slug: sem acento nem símbolo, e nunca o do índice', () => {
  assert.equal(slugDaColecao('Terror dos anos 80!'), 'terror-dos-anos-80')
  assert.equal(slugDaColecao('  Ação & Aventura  '), 'acao-aventura')
  assert.equal(slugDaColecao('Catálogo'), 'catalogo-1')
  assert.equal(slugDaColecao('???'), '')
})

test('título da coleção: só o que a página usa, série ou filme', () => {
  const t = tituloDaColecao({ chave: 'serie:1', tipo: 'serie', id: '1', titulo: ' Dark ', ano: 2017, data: '2017-12-01', nota: 8.4, votos: 9000, generoIds: [18, 9648], sinopse: 'x', imdb: 'tt' })
  assert.deepEqual(t, { chave: 'serie:1', tipo: 'serie', id: 1, titulo: 'Dark', ano: '2017', data: '2017-12-01', poster: null, fundo: null, nota: 8.4, votos: 9000, generoIds: [18, 9648] })
  // entrada antiga de lista: gênero pelo nome, sem votos
  const velho = tituloDaColecao({ chave: 'filme:2', tipo: 'filme', id: 2, titulo: 'A', genero: 'Terror', nota: 7 })
  assert.equal(velho.genero, 'Terror')
  assert.equal(velho.votos, null)
})

const titulos = [
  { chave: 'filme:1', tipo: 'filme', id: 1, titulo: 'Um', fundo: '/a.jpg' },
  { chave: 'serie:2', tipo: 'serie', id: 2, titulo: 'Dois' },
  { chave: 'filme:1', tipo: 'filme', id: 1, titulo: 'Um de novo' }, // repetido: sai
  { chave: 'pessoa:3', tipo: 'pessoa', id: 3, titulo: 'Não é título' }, // sai
]

test('montar: valida, tira repetidos e monta a linha do catálogo', () => {
  assert.match(montarColecao({ nome: '', titulos }).erro, /nome/)
  assert.match(montarColecao({ nome: 'X', titulos: titulos.slice(0, 1) }).erro, /2 títulos/)
  const { colecao, entrada } = montarColecao({ nome: 'Universo X', tipo: 'franquia', descricao: 'd', numerada: true, listaId: 'l1', ordem: 3, titulos }, 100)
  assert.equal(colecao.slug, 'universo-x')
  assert.equal(colecao.tipo, 'franquia')
  assert.equal(colecao.fundo, '/a.jpg') // sem banner: a cena do 1º que tem
  assert.deepEqual(colecao.titulos.map((t) => t.chave), ['filme:1', 'serie:2'])
  assert.deepEqual(entrada, {
    slug: 'universo-x', nome: 'Universo X', tipo: 'franquia', fundo: '/a.jpg', posteres: [], total: 2, chaves: ['filme:1', 'serie:2'],
    listaId: 'l1', inicio: true, ordem: 3, em: 100,
  })
  assert.equal(montarColecao({ nome: 'Y', tipo: 'outro', titulos }).colecao.tipo, 'tema')
})

const catalogo = {
  b: { slug: 'b', nome: 'B', tipo: 'tema', fundo: '/b', chaves: ['filme:1', 'filme:2'], total: 2, inicio: true, ordem: 1, listaId: 'l9' },
  a: { slug: 'a', nome: 'A', tipo: 'franquia', fundo: '/a', chaves: ['filme:1'], total: 1, inicio: true, ordem: 0, tmdb: 10 },
  c: { slug: 'c', nome: 'C', tipo: 'tema', fundo: null, chaves: ['serie:5'], total: 1, inicio: true, em: 5 },
  d: { slug: 'd', nome: 'D', tipo: 'tema', fundo: '/d', chaves: [], total: 0, inicio: false, em: 9 },
}

test('catálogo: ordem, Início, coleções do título e da lista', () => {
  assert.deepEqual(colecoesEmOrdem(catalogo).map((e) => e.slug), ['a', 'b', 'd', 'c']) // sem ordem: mais novo antes
  assert.deepEqual(colecoesDaInicio(catalogo).map((e) => e.slug), ['a', 'b']) // c sem cena, d desligada
  assert.deepEqual(colecoesDoTitulo(catalogo, 'filme:1').map((e) => e.slug), ['b']) // a do TMDB fica de fora
  assert.equal(colecaoDaLista(catalogo, 'l9').slug, 'b')
  assert.equal(colecaoDaLista(catalogo, 'zz'), null)
  assert.equal(proximaOrdem(catalogo), 2)
  assert.deepEqual(moverColecao(catalogo, 1, 0), { b: 0, a: 1, d: 2, c: 3 }) // a 2ª para o topo
  assert.deepEqual(moverColecao(catalogo, 0, 3), { b: 0, d: 1, c: 2, a: 3 }) // arrastada até o fim
  assert.equal(moverColecao(catalogo, 0, 0), null)
  assert.equal(moverColecao(catalogo, 0, -1), null)
  assert.deepEqual(rotaDaColecao(catalogo.a), { name: 'franquia', params: { id: 10 } })
  assert.deepEqual(rotaDaColecao(catalogo.b), { name: 'colecao', params: { slug: 'b' } })
})

test('info do cartão e unidade', () => {
  assert.equal(infoDaColecao(catalogo.b), 'Coleção · 2 filmes')
  assert.equal(infoDaColecao(catalogo.b, (c) => c === 'filme:2'), 'Coleção · 1 de 2 vistos')
  assert.equal(infoDaColecao(catalogo.c), 'Coleção · 1 série')
  assert.equal(unidadeDosTitulos(['filme:1', 'serie:2']).varios, 'títulos')
  assert.equal(unidadeDosTitulos([{ tipo: 'serie' }]).cabecalho, 'As séries')
})

test('franquia do TMDB vira entrada do catálogo', () => {
  const e = entradaDaFranquiaTmdb({ id: 1241, nome: 'Harry Potter: Coleção', fundo: null, filmes: [{ chave: 'filme:671', fundo: '/hp.jpg', poster: '/p1.jpg' }] }, { nome: 'Harry Potter', ordem: 4 }, 7)
  assert.deepEqual(e, { slug: 'tmdb-1241', nome: 'Harry Potter', tipo: 'franquia', fundo: '/hp.jpg', posteres: ['/p1.jpg'], total: 1, chaves: ['filme:671'], tmdb: 1241, inicio: true, ordem: 4, em: 7 })
})

test('resumo de coleção montada: ano no lugar da data, gênero pelo nome, nota sem votos', () => {
  const hoje = new Date('2026-10-29T12:00:00Z')
  const r = resumoDaFranquia([
    { chave: 'filme:1', titulo: 'A', ano: '1984', nota: 7, genero: 'Terror' },
    { chave: 'serie:2', titulo: 'B', ano: '1990', nota: 8, generoIds: [27] },
    { chave: 'filme:3', titulo: 'C', ano: '2031', nota: null },
  ], { hoje })
  assert.equal(r.lancados, 2)
  assert.equal(r.emBreve, 1)
  assert.deepEqual(r.periodo, { inicio: 1984, fim: 1990 })
  assert.equal(r.mediaTmdb, 7.5)
  assert.deepEqual(r.generos, ['Terror'])
})
