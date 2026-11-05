import { test } from 'node:test'
import assert from 'node:assert/strict'

test('um sistema só de botões: nada do antigo .btn (primary/contorno + small/smaller)', async () => {
  const { readdirSync, readFileSync, statSync } = await import('node:fs')
  const { join } = await import('node:path')
  const lista = (pasta) => readdirSync(pasta).flatMap((n) => {
    const c = join(pasta, n)
    return statSync(c).isDirectory() ? lista(c) : /\.(vue|js|scss|css)$/.test(n) ? [c] : []
  })
  // a classe "btn" sozinha (não btn-principal, barra-btn…) num class="" ou num seletor .btn
  const antigo = /class="(?:[^"]*\s)?btn(?:\s[^"]*)?"|(?:^|[^\w-])\.btn(?![\w-])/m
  const sobras = lista('src').filter((p) => antigo.test(readFileSync(p, 'utf8')))
  assert.deepEqual(sobras, [])
})
