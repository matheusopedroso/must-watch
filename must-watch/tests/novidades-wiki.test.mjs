import { test } from 'node:test'
import assert from 'node:assert/strict'
import { desdeDasNovidades, tipoPelasCategorias, PRIMEIRA_VEZ_DIAS, RETENCAO_DIAS } from '@/utils/novidadesWiki'
import { CATEGORIAS, CATEGORIAS_DA_WIKI, categoriaPorNome } from '@/utils/importacaoLote'

const DIA = 24 * 60 * 60 * 1000
const AGORA = Date.parse('2026-11-12T12:00:00Z')

test('novidades: desde quando ler (1ª vez: 30 dias; nunca além do que a wiki guarda)', () => {
  assert.equal(desdeDasNovidades(0, AGORA), AGORA - PRIMEIRA_VEZ_DIAS * DIA)
  assert.equal(desdeDasNovidades(AGORA - 3 * DIA, AGORA), AGORA - 3 * DIA)
  assert.equal(desdeDasNovidades(AGORA - 400 * DIA, AGORA), AGORA - RETENCAO_DIAS * DIA)
})

test('novidades: o tipo pelas categorias da página', () => {
  assert.equal(tipoPelasCategorias(['Filmes', 'Desenhos animados']), 'filme', 'a ordem do lote: Filmes antes')
  assert.equal(tipoPelasCategorias(['Desenhos animados']), 'ambos')
  assert.equal(tipoPelasCategorias(['Novelas', 'Dublagens Incompletas']), 'serie')
  assert.equal(tipoPelasCategorias(['Filmes da Disney']), 'filme', 'subcategoria pelo começo do nome')
  assert.equal(tipoPelasCategorias(['Séries da Netflix']), 'serie')
  assert.equal(tipoPelasCategorias(['Dubladores', 'Dubladores do Rio de Janeiro']), null, 'página de dublador fica de fora')
  assert.equal(tipoPelasCategorias([]), null)
})

test('novidades no lote: primeira da lista, sem entrar na contagem da Cobertura', () => {
  const n = categoriaPorNome('Novidades da wiki')
  assert.ok(n.novidades && n.repetir && n.tipo === 'pelaCategoria')
  assert.equal(CATEGORIAS[0], n)
  assert.ok(!CATEGORIAS_DA_WIKI.includes(n))
  assert.equal(CATEGORIAS_DA_WIKI.length, CATEGORIAS.length - 2) // sem as Novidades e sem "Todas as dublagens"
})

test('dez/2026: página sem categoria de tipo mas dublada entra (série ou filme); jogo nunca', () => {
  assert.equal(tipoPelasCategorias(['Dublagens dos anos 2020', 'Dublagens para Streaming']), 'ambos')
  assert.equal(tipoPelasCategorias(['Anime', 'Dublagens dos anos 2010']), 'ambos')
  assert.equal(tipoPelasCategorias(['Reality Show']), 'serie')
  assert.equal(tipoPelasCategorias(['Jogos Eletrônicos', 'Dublagens dos anos 2020']), null)
  assert.equal(tipoPelasCategorias(['Filmes', 'Jogos para PC']), null)
  assert.equal(tipoPelasCategorias(['Dubladores do Brasil']), null)
})
