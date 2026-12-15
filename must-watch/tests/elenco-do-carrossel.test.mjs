// A aba Elenco em cards (utils/elencoDoCarrossel.js): os 20 do carrossel e o rótulo das vozes do card
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { elencoDoCarrossel, rotuloDasVozes } from '@/utils/elencoDoCarrossel'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)

test('os 20 do carrossel: principais, depois os demais com voz, sem repetir', () => {
  const p = (id) => ({ id, nome: `A${id}` })
  const principais = Array.from({ length: 15 }, (_, i) => p(i + 1))
  const secundarios = [p(3), p(100), p(101), p(102), p(103), p(104), p(105), p(106)]
  const comVoz = new Set([100, 102, 103, 104, 105, 106, 3])
  const r = elencoDoCarrossel(principais, secundarios, (x) => comVoz.has(x.id))
  assert.equal(r.length, 20)
  assert.deepEqual(r.slice(15).map((x) => x.id), [100, 102, 103, 104, 105]) // 101 sem voz fica fora; 3 não repete
  assert.deepEqual(elencoDoCarrossel([p(1)], [], () => false).map((x) => x.id), [1])
  assert.deepEqual(elencoDoCarrossel([], [], () => true), [])
})

test('o rótulo das vozes do card', () => {
  assert.equal(rotuloDasVozes([]), '')
  assert.equal(rotuloDasVozes([{ nome: 'Wendel Bezerra' }]), 'Voz: Wendel Bezerra')
  assert.equal(rotuloDasVozes([{ nome: 'A' }, { nome: 'B' }]), '2 vozes')
})

test('o admin abre a página do elenco completo (as ferramentas ficaram nela), não a aba de cards', async () => {
  const { readdirSync, readFileSync } = await import('node:fs')
  const pasta = new URL('../src/components/admin/', import.meta.url)
  const errados = readdirSync(pasta).filter((f) => f.endsWith('.vue'))
    .filter((f) => /name: 'detalhes'[^}]*\}, query: \{ aba: 'elenco'/.test(readFileSync(new URL(f, pasta), 'utf8')))
  assert.deepEqual(errados, [])
})

test('o SEO da página do elenco: fora da busca, o canônico é o do título, e o título diz que é o elenco', async () => {
  const { dadosDoSeoDaObra } = await import('@/utils/seo')
  const midia = { tipo: 'filme', id: 603, titulo: 'Matrix', ano: '1999', sinopse: 'Neo.' }
  const titulo = dadosDoSeoDaObra(midia, [])
  assert.equal(titulo.robots, undefined)
  assert.equal(titulo.caminho, undefined)
  const elenco = dadosDoSeoDaObra(midia, [], { elenco: true })
  assert.equal(elenco.robots, 'noindex,follow')
  assert.equal(elenco.caminho, '/titulo/filme/603')
  assert.match(elenco.titulo, /^Elenco de Matrix \(1999\)/)
})

test('o SEO da página do elenco no servidor: noindex e o canônico do título', () => {
  const { ajustesDoElenco } = require('../functions/previaLink.js')
  assert.equal(ajustesDoElenco('/titulo/filme/603'), null)
  assert.deepEqual(ajustesDoElenco('/titulo/serie/1399/elenco'), { canonico: '/titulo/serie/1399', robots: 'noindex,follow' })
})
