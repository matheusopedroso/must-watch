import { test } from 'node:test'
import assert from 'node:assert/strict'
import { MINIMO_COM_CENA, temCenasSuficientes } from '../src/utils/faixa.js'

const com = (n) => Array.from({ length: n }, (_, i) => ({ chave: `c${i}`, poster: '/p.jpg', fundo: '/f.jpg' }))
const sem = (n) => Array.from({ length: n }, (_, i) => ({ chave: `s${i}`, poster: '/p.jpg', fundo: null }))

test('faixa inteira com cena vira faixa de cena', () => {
  assert.equal(temCenasSuficientes(com(15)), true)
})

test('faixa sem nenhuma cena continua em pôster ("Com a voz de…")', () => {
  assert.equal(temCenasSuficientes(sem(12)), false)
})

test('faixa vazia não vira cena (nada a mostrar)', () => {
  assert.equal(temCenasSuficientes([]), false)
})

test('o corte é o mínimo combinado, nem um a menos', () => {
  // 12 itens: 8 com cena = 2/3 exato → passa; 7 = abaixo → não passa
  assert.equal(temCenasSuficientes([...com(8), ...sem(4)]), true)
  assert.equal(temCenasSuficientes([...com(7), ...sem(5)]), false)
  assert.equal(MINIMO_COM_CENA, 2 / 3)
})

test('um item torto no meio não derruba a faixa', () => {
  assert.equal(temCenasSuficientes([...com(14), ...sem(1)]), true)
  assert.equal(temCenasSuficientes([null, undefined, ...com(14)]), true)
})

/* ── o formato vale para a faixa inteira, não para cada cartão ────────── */
const { MEDIDAS_DA_FAIXA, formatoDosCartoes, medidasDaFaixa } = await import('../src/utils/faixa.js')

const comCena = (n) => Array.from({ length: n }, (_, i) => ({ chave: `c${i}`, poster: '/p.jpg', fundo: '/b.jpg' }))
const semCena = (n) => Array.from({ length: n }, (_, i) => ({ chave: `s${i}`, poster: '/p.jpg', fundo: null }))

test('quem escolheu pôster vê pôster, tendo cena ou não', () => {
  assert.equal(formatoDosCartoes(comCena(9), { cartao: 'poster' }), 'poster')
  assert.equal(formatoDosCartoes(comCena(9), {}), 'poster')
  assert.equal(formatoDosCartoes(comCena(9), undefined), 'poster')
})

test('quem escolheu cena só vê cena se a faixa tiver cenas de sobra', () => {
  assert.equal(formatoDosCartoes(comCena(9), { cartao: 'cena' }), 'cena')
  assert.equal(formatoDosCartoes([...comCena(6), ...semCena(3)], { cartao: 'cena' }), 'cena', '2/3 é o mínimo')
  assert.equal(formatoDosCartoes([...comCena(5), ...semCena(4)], { cartao: 'cena' }), 'poster', 'abaixo do mínimo')
  assert.equal(formatoDosCartoes([], { cartao: 'cena' }), 'poster')
})

test('é UM formato para a lista toda: nenhuma lista devolve dois', () => {
  // o bug era o cartão decidir sozinho — um sem cena no meio deixava a linha com dois formatos
  const misturada = [...comCena(6), ...semCena(3)]
  const formato = formatoDosCartoes(misturada, { cartao: 'cena' })
  assert.equal(typeof formato, 'string')
  assert.ok(['poster', 'cena'].includes(formato))
})

test('medidas: as mesmas contagens da Início (variáveis da tela), cena com menos por linha', () => {
  const porLinha = (valor) => String(valor).match(/\/\s*([\w.()-]+)\)$/)?.[1] || ''
  const p = MEDIDAS_DA_FAIXA.poster
  const c = MEDIDAS_DA_FAIXA.cena
  assert.equal(porLinha(p.largura), 'var(--faixa-posteres)', 'pôster: 5, 6 ou 8 por vez, como na Início')
  assert.equal(porLinha(c.largura), 'var(--faixa-cenas)', 'cena: 3, 4 ou 5 por vez, como na Início')
  assert.equal(porLinha(p.larguraMedia), '4')
  assert.equal(porLinha(c.larguraMedia), '2')
  assert.equal(porLinha(p.larguraMovel), '2.4')
  assert.equal(porLinha(c.larguraMovel), '1.5')
})

test('medidas: cada formato declara o próprio `sizes` da imagem', () => {
  assert.notEqual(MEDIDAS_DA_FAIXA.cena.sizes, MEDIDAS_DA_FAIXA.poster.sizes)
  assert.equal(medidasDaFaixa('cena'), MEDIDAS_DA_FAIXA.cena)
  assert.equal(medidasDaFaixa('poster'), MEDIDAS_DA_FAIXA.poster)
  assert.equal(medidasDaFaixa('inventado'), MEDIDAS_DA_FAIXA.poster, 'formato estranho cai no pôster')
  assert.equal(medidasDaFaixa(undefined), MEDIDAS_DA_FAIXA.poster)
})
