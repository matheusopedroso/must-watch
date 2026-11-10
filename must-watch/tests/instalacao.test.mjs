/* O banner de instalar (utils/instalacao.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DIAS_DISPENSADO, deveMostrarBanner, pessoaEngajada } from '@/utils/instalacao'

const DIA = 24 * 60 * 60 * 1000
const agora = 1_800_000_000_000

test('instalado (ou sem como instalar): nunca', () => {
  assert.equal(deveMostrarBanner({ modo: null, celular: true, agora }), false)
})

test('no computador só com o botão do navegador; no celular, também com as instruções', () => {
  assert.equal(deveMostrarBanner({ modo: 'prompt', celular: false, agora }), true)
  assert.equal(deveMostrarBanner({ modo: 'menu', celular: false, agora }), false)
  assert.equal(deveMostrarBanner({ modo: 'menu', celular: true, agora }), true)
  assert.equal(deveMostrarBanner({ modo: 'ios', celular: true, agora }), true)
})

test('"Agora não" segura o banner por 30 dias', () => {
  assert.equal(deveMostrarBanner({ modo: 'ios', celular: true, dispensadoEm: agora - 2 * DIA, agora }), false)
  assert.equal(deveMostrarBanner({ modo: 'ios', celular: true, dispensadoEm: agora - DIAS_DISPENSADO * DIA, agora }), true)
  assert.equal(deveMostrarBanner({ modo: 'ios', celular: true, dispensadoEm: 'lixo', agora }), true)
  assert.equal(deveMostrarBanner(), false)
})

test('passosParaInstalar: o passo a passo de cada navegador', async () => {
  const { passosParaInstalar, GUIAS_APARELHO } = await import('@/utils/instalacao')
  const textos = (g) => g.passos.map((p) => p.texto).join(' | ')
  // dentro do Instagram: abrir no navegador; no Android, com o botão do Chrome
  const insta = passosParaInstalar({ sistema: 'android', navegador: 'chrome', app: { id: 'instagram', nome: 'Instagram' } })
  assert.deepEqual(insta.acoes, ['chrome', 'copiar'])
  assert.match(textos(insta), /Abrir no navegador/)
  assert.match(insta.nota, /do Instagram não instala/)
  assert.deepEqual(passosParaInstalar({ sistema: 'ios', app: { id: 'outro', nome: '' } }).acoes, ['copiar'])
  // Safari: iOS 26 passa pelo "⋯"; antes, Compartilhar direto; sem versão, explica os dois
  assert.equal(passosParaInstalar({ sistema: 'ios', navegador: 'safari', versaoSafari: 26 }).passos[0].icone, 'mais-horizontal')
  assert.equal(passosParaInstalar({ sistema: 'ios', navegador: 'safari', versaoSafari: 17 }).passos[0].icone, 'compartilhar')
  assert.match(passosParaInstalar({ sistema: 'ios', navegador: 'safari' }).passos[0].texto, /iOS 26/)
  assert.match(textos(passosParaInstalar({ sistema: 'ios', navegador: 'chrome' })), /Adicionar à Tela de Início/)
  // Android: cada navegador com o seu caminho; desconhecido → abrir no Chrome
  assert.match(textos(passosParaInstalar({ sistema: 'android', navegador: 'samsung' })), /Adicionar página a/)
  assert.match(textos(passosParaInstalar({ sistema: 'android', navegador: 'edge' })), /Adicionar ao telefone/)
  assert.deepEqual(passosParaInstalar({ sistema: 'android', navegador: 'xiaomi' }).acoes, ['chrome', 'copiar'])
  // computador
  assert.match(textos(passosParaInstalar({ sistema: 'outro', navegador: 'chrome' })), /barra de endereço/)
  assert.match(textos(passosParaInstalar({ sistema: 'outro', navegador: 'safari' })), /Adicionar ao Dock/)
  assert.deepEqual(passosParaInstalar({ sistema: 'outro', navegador: 'firefox' }).acoes, ['copiar'])
  // todo passo tem um desenho que existe, e todo guia de "Outro aparelho?" tem passos
  const { temIcone } = await import('@/utils/icones')
  const todos = [insta, ...GUIAS_APARELHO.map((g) => passosParaInstalar(g.info)),
    ...['chrome', 'samsung', 'firefox', 'opera', 'edge', 'xiaomi'].map((n) => passosParaInstalar({ sistema: 'android', navegador: n }))]
  for (const g of todos) {
    assert.ok(g.passos.length)
    for (const p of g.passos) assert.ok(temIcone(p.icone), p.icone)
  }
})

test('deveMostrarBanner: dentro de outro app também aparece no celular', () => {
  assert.equal(deveMostrarBanner({ modo: 'app', celular: true, agora }), true)
})

test('pessoaEngajada: 2ª visita ou 3 telas nesta; sem isso, o banner não aparece', () => {
  assert.equal(pessoaEngajada({ visitas: 1, telas: 0 }), false) // chegou agora por um link
  assert.equal(pessoaEngajada({ visitas: 1, telas: 3 }), true)
  assert.equal(pessoaEngajada({ visitas: 2, telas: 0 }), true)
  assert.equal(pessoaEngajada(), false)
  assert.equal(deveMostrarBanner({ modo: 'ios', celular: true, engajada: false }), false)
  assert.equal(deveMostrarBanner({ modo: 'ios', celular: true, engajada: true }), true)
})
