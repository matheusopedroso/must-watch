import { test } from 'node:test'
import assert from 'node:assert/strict'
import { vozesEmDestaque, titulosDublados, posteresDoFundo, numerosDaVitrine, numeroRedondo, RECURSOS } from '@/utils/vitrine'
import { htmlDaVitrine } from '@/utils/paginaServidor'
import { ICONES } from '@/utils/icones'

test('vozes: com foto primeiro, depois as de mais títulos; sem obra fica de fora', () => {
  const lista = [
    { id: '1', nome: 'A', obras: 300, foto: null },
    { id: '2', nome: 'B', obras: 50, foto: '/b.jpg' },
    { id: '3', nome: 'C', obras: 80, foto: '/c.jpg' },
    { id: '4', nome: 'D', obras: 0, foto: '/d.jpg' },
  ]
  assert.deepEqual(vozesEmDestaque(lista, 3).map((d) => d.id), ['3', '2', '1'])
})

test('títulos: só os em alta com dublagem cadastrada; o fundo completa com os outros', () => {
  const emAlta = [
    { tipo: 'filme', id: 1, poster: '/1.jpg' },
    { tipo: 'serie', id: 2, poster: '/2.jpg' },
    { tipo: 'filme', id: 3, poster: null },
    { tipo: 'filme', id: 4, poster: '/4.jpg' },
  ]
  const dubladas = new Set(['f4', 's2', 'f3'])
  assert.deepEqual(titulosDublados(emAlta, dubladas).map((m) => m.id), [2, 4])
  assert.deepEqual(posteresDoFundo(emAlta, dubladas), ['/2.jpg', '/4.jpg', '/1.jpg'])
})

test('números do app', () => {
  const n = numerosDaVitrine({ dubladas: new Set(['f1', 'f2']), dubladores: [
    { obras: 3, estudios: ['Delart', 'Unidub'] }, { obras: 1, estudios: ['delart'] }, { obras: 0, estudios: [] },
  ] })
  assert.deepEqual(n, { titulos: 2, vozes: 2, estudios: 2 })
  assert.deepEqual(numerosDaVitrine(), { titulos: 0, vozes: 0, estudios: 0 })
})

test('número redondo ("mais de")', () => {
  assert.equal(numeroRedondo(812), '812')
  assert.equal(numeroRedondo(3491), '3,4 mil')
  assert.equal(numeroRedondo(6012), '6 mil')
  assert.equal(numeroRedondo(12345), '12 mil')
})

test('recursos usam ícones que existem; o HTML do servidor tem a apresentação e os links', () => {
  for (const r of RECURSOS) assert.ok(ICONES[r.icone], r.icone)
  const html = htmlDaVitrine()
  assert.match(html, /<h1>Quem dá voz aos seus<br><span class="ssr-palavra">filmes e séries<\/span><\/h1>/)
  assert.match(html, /<a class="btn primary radius-md medium" href="\/entrar\?lista=1">Pedir convite<\/a>/)
  assert.match(html, /<a class="tag-credito link" href="\/dubladores">Dubladores<\/a>/)
  assert.equal(html.match(/<h3>/g).length, RECURSOS.length)
})
