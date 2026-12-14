// dez/2026: as páginas de LISTA da wiki ("Anexo:Curta-metragens de Looney Tunes…") não entram no lote nem nas Novidades
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { ehPaginaDeLista } from '@/utils/fontes'

test('"Anexo:" é página de lista; obra com "anexo" no nome não é', () => {
  assert.equal(ehPaginaDeLista('Anexo:Curta-metragens de Looney Tunes e Merrie Melodies (1965-1969)'), true)
  assert.equal(ehPaginaDeLista(' anexo: Lista qualquer'), true)
  assert.equal(ehPaginaDeLista('O Anexo'), false)
  assert.equal(ehPaginaDeLista('Anexos do Terror'), false)
  assert.equal(ehPaginaDeLista(''), false)
})

test('as três listagens da wiki tiram as páginas de lista (e a da categoria não volta vazia no meio)', () => {
  const api = readFileSync(new URL('../src/services/dublagemWiki/api.js', import.meta.url), 'utf8')
  assert.equal((api.match(/ehPaginaDeLista\(/g) || []).length >= 4, true)
  // um bloco só de listas busca o seguinte (o lote para quando a lista volta vazia)
  assert.match(api, /if \(titulos\.length \|\| !bloco\.continuar\)/)
})
