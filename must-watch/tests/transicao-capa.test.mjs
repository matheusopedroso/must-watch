import { test } from 'node:test'
import assert from 'node:assert/strict'
import { alvoNoTitulo, cartaoNaTela, naTela, trocaComCapa } from '@/utils/transicaoCapa'

globalThis.innerHeight = 800
const el = (top, h = 100, w = 100, dados = {}) => ({ getBoundingClientRect: () => ({ top, bottom: top + h, width: w, height: h }), dataset: dados })

test('troca: ida da lista para o título e volta; título para título e a 1ª abertura não animam', () => {
  const titulo = { name: 'detalhes', params: { tipo: 'filme', id: '603' } }
  assert.deepEqual(trocaComCapa(titulo, { name: 'busca', params: {} }), { chave: 'filme:603', ida: true })
  assert.deepEqual(trocaComCapa({ name: 'inicio', params: {} }, titulo), { chave: 'filme:603', ida: false })
  assert.equal(trocaComCapa(titulo, { name: 'detalhes', params: { tipo: 'serie', id: '1' } }), null)
  assert.equal(trocaComCapa(titulo, { name: undefined, params: {} }), null) // a 1ª navegação
  assert.equal(trocaComCapa({ name: 'busca' }, { name: 'inicio' }), null)
})

test('na tela: com tamanho e dentro da janela', () => {
  assert.equal(naTela(el(10)), true)
  assert.equal(naTela(el(900)), false)
  assert.equal(naTela(el(-200)), false)
  assert.equal(naTela(el(10, 0, 0)), false) // display: none
  assert.equal(naTela(null), false)
})

test('alvos: o 1º visível do topo do título; o cartão do mesmo título que está na tela', () => {
  const pagina = { querySelector: (s) => ({ '.hero-pagina .poster': el(10, 0, 0), '.hero-pagina .galeria .cena': el(0, 211, 375) })[s] || null }
  assert.equal(alvoNoTitulo(pagina).getBoundingClientRect().width, 375) // celular: o pôster está escondido
  const lista = { querySelectorAll: () => [el(1200, 100, 100, { capa: 'filme:603' }), el(50, 100, 100, { capa: 'filme:603' })] }
  assert.equal(cartaoNaTela('filme:603', lista).getBoundingClientRect().top, 50)
})
