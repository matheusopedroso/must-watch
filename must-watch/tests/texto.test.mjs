import { test } from 'node:test'
import assert from 'node:assert/strict'
import { paraComparar, paraSlug, semAcentoMinusculo, soLetrasENumeros, tirarAcentos } from '@/utils/texto'

test('texto: acentos, caixa e pontuação', () => {
  assert.equal(tirarAcentos('Ação! Pão-de-Açúcar'), 'Acao! Pao-de-Acucar')
  assert.equal(semAcentoMinusculo('ÁGUA Viva'), 'agua viva')
  assert.equal(paraComparar('  Homer   SIMPSON (voz)! '), 'homer simpson voz')
  assert.equal(paraSlug('  Ação & Aventura!! '), 'acao-aventura')
  assert.equal(paraSlug('---'), '')
  assert.equal(soLetrasENumeros('Dublagem #1 - São Paulo'), 'dublagem1saopaulo')
  for (const vazio of [null, undefined, '']) {
    assert.equal(tirarAcentos(vazio), '')
    assert.equal(paraComparar(vazio), '')
  }
  assert.equal(semAcentoMinusculo(42), '42')
})

test('a cadeia que o vite.config.js carrega (paginaServidor.js) não usa o atalho @/', async () => {
  const { readFileSync, existsSync } = await import('node:fs')
  const { dirname, join, normalize } = await import('node:path')
  const vistos = new Set()
  const andar = (arquivo) => {
    if (vistos.has(arquivo) || !existsSync(arquivo)) return
    vistos.add(arquivo)
    const texto = readFileSync(arquivo, 'utf8')
    for (const [, de] of texto.matchAll(/from '([^']+)'/g)) {
      assert.ok(!de.startsWith('@/'), `${arquivo} importa ${de}: use o caminho relativo (o vite.config.js não conhece o @/)`)
      if (de.startsWith('.')) andar(normalize(join(dirname(arquivo), de.endsWith('.js') ? de : `${de}.js`)))
    }
  }
  andar('src/utils/paginaServidor.js')
  assert.ok(vistos.size > 3)
})
