import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  ABAS_BARRA,
  APARENCIA_PADRAO,
  DESTAQUES,
  MINIMO_DE_ABAS,
  abasEscolhidas,
  alternarAbaBarra,
  aplicarDestaque,
  moverAbaBarra,
  rotaDeAbertura,
} from '../src/utils/aparencia.js'

test('sem nada escolhido, vale o padrão do app', () => {
  assert.deepEqual(abasEscolhidas(undefined).map((a) => a.id), APARENCIA_PADRAO.abas)
  assert.equal(rotaDeAbertura(undefined), '/')
})

test('abas: ignora id inventado e repetição, e respeita a ordem', () => {
  const abas = abasEscolhidas({ abas: ['listas', 'inimigo', 'inicio', 'listas'] })
  assert.deepEqual(abas.map((a) => a.id), ['listas', 'inicio'])
})

test('abas: lista curta demais cai no padrão (a barra nunca fica vazia)', () => {
  assert.deepEqual(abasEscolhidas({ abas: [] }).map((a) => a.id), APARENCIA_PADRAO.abas)
  assert.deepEqual(abasEscolhidas({ abas: ['inicio'] }).map((a) => a.id), APARENCIA_PADRAO.abas)
})

test('tirar aba: para no mínimo', () => {
  let ap = { ...APARENCIA_PADRAO }
  ap = alternarAbaBarra(ap, 'descobrir', false)
  ap = alternarAbaBarra(ap, 'listas', false)
  assert.deepEqual(ap.abas, ['inicio', 'busca'])

  const travado = alternarAbaBarra(ap, 'busca', false)
  assert.deepEqual(travado.abas, ['inicio', 'busca'], `não desce abaixo de ${MINIMO_DE_ABAS}`)
})

test('tirar a aba de abertura move a abertura para a primeira que sobrou', () => {
  const ap = alternarAbaBarra({ ...APARENCIA_PADRAO, abertura: 'listas' }, 'listas', false)
  assert.equal(ap.abertura, 'inicio')
  assert.equal(rotaDeAbertura(ap), '/')
})

test('devolver uma aba a põe na ordem padrão, não no fim', () => {
  const sem = alternarAbaBarra({ ...APARENCIA_PADRAO }, 'busca', false)
  assert.deepEqual(sem.abas, ['inicio', 'descobrir', 'listas'])
  const devolvida = alternarAbaBarra(sem, 'busca', true)
  assert.deepEqual(devolvida.abas, ['inicio', 'busca', 'descobrir', 'listas'])
})

test('ligar uma aba que já está lá não muda nada', () => {
  const ap = { ...APARENCIA_PADRAO }
  assert.equal(alternarAbaBarra(ap, 'inicio', true), ap)
})

test('mover aba: sobe, desce e não sai da lista', () => {
  const ap = { ...APARENCIA_PADRAO }
  assert.deepEqual(moverAbaBarra(ap, 'busca', -1).abas, ['busca', 'inicio', 'descobrir', 'listas'])
  assert.deepEqual(moverAbaBarra(ap, 'busca', 1).abas, ['inicio', 'descobrir', 'busca', 'listas'])
  assert.equal(moverAbaBarra(ap, 'inicio', -1), ap, 'a primeira não sobe')
  assert.equal(moverAbaBarra(ap, 'listas', 1), ap, 'a última não desce')
  assert.equal(moverAbaBarra(ap, 'nao-existe', 1), ap)
})

test('abertura: só pode ser uma aba que está na barra', () => {
  assert.equal(rotaDeAbertura({ ...APARENCIA_PADRAO, abertura: 'descobrir' }), '/descobrir')
  // escolheu "listas" mas a aba foi tirada depois: cai na primeira da barra
  assert.equal(rotaDeAbertura({ abas: ['busca', 'inicio'], abertura: 'listas' }), '/busca')
})

test('cores: todas existem e dão contraste de sobra com o texto escuro em cima', () => {
  const canal = (v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : (((v / 255) + 0.055) / 1.055) ** 2.4)
  const luz = ([r, g, b]) => 0.2126 * canal(r) + 0.7152 * canal(g) + 0.0722 * canal(b)
  const doHex = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))

  for (const cor of DESTAQUES) {
    const fundo = luz(cor.rgb.split(',').map((n) => Number(n.trim())))
    const texto = luz(doHex(cor.sobre))
    const contraste = (Math.max(fundo, texto) + 0.05) / (Math.min(fundo, texto) + 0.05)
    assert.ok(contraste >= 4.5, `${cor.id}: contraste ${contraste.toFixed(2)} (mínimo 4.5)`)
    // o .btn.primary do design system nasce com texto preto: tem de servir também
    const comPreto = (fundo + 0.05) / 0.05
    assert.ok(comPreto >= 4.5, `${cor.id}: preto em cima dá ${comPreto.toFixed(2)}`)
  }
})

test('aplicar destaque escreve as variáveis; id inventado cai no primeiro', () => {
  const escritas = {}
  const raizFalsa = { style: { setProperty: (k, v) => { escritas[k] = v } } }

  aplicarDestaque('azul', raizFalsa)
  const azul = DESTAQUES.find((d) => d.id === 'azul')
  assert.equal(escritas['--gold-h'], String(azul.h))
  assert.equal(escritas['--gold-rgb'], azul.rgb)
  assert.equal(escritas['--sobre-destaque'], azul.sobre)

  aplicarDestaque('cor-que-nao-existe', raizFalsa)
  assert.equal(escritas['--gold-rgb'], DESTAQUES[0].rgb)

  assert.doesNotThrow(() => aplicarDestaque('azul', null), 'sem DOM não quebra')
})

test('as abas do util batem com as rotas de verdade do app', () => {
  assert.deepEqual(ABAS_BARRA.map((a) => a.para), ['/', '/busca', '/descobrir', '/listas'])
})
