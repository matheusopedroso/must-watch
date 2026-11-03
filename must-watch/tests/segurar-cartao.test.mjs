/* Segurar o cartão no celular abre as ações dele, sem o menu do sistema ("salvar imagem") por cima */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const ler = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

test('o menu do sistema não abre ao segurar o cartão (Android: contextmenu; iPhone: touch-callout)', () => {
  const composable = ler('src/composables/useSegurarParaAcoes.js')
  assert.match(composable, /useEventListener\(alvo, 'contextmenu'/)
  assert.match(composable, /evento\.preventDefault\(\)/)
  // só no toque: o botão direito do mouse continua abrindo o menu
  assert.match(composable, /pointerType !== 'mouse'/)
  const css = ler('src/assets/components/_acoes-cartao.scss')
  const bloco = css.slice(css.indexOf('.tem-acoes,\n.tem-acoes img {'))
  for (const regra of ['-webkit-touch-callout: none', 'user-select: none', '-webkit-user-drag: none']) assert.ok(bloco.includes(regra), regra)
})

test('os dois cartões que se seguram usam o composable e a imagem não arrasta', () => {
  for (const arquivo of ['src/components/CartaoMidia.vue', 'src/components/FaixaTitulos.vue']) {
    const texto = ler(arquivo)
    assert.match(texto, /useSegurarParaAcoes\(/, arquivo)
    assert.match(texto, /'tem-acoes'/, arquivo)
    assert.match(texto, /<img[^>]*draggable="false"/, arquivo)
  }
})
