/*
 * A Dublagem Wiki (static.wikia.nocookie.net) bloqueia foto pedida de outro site: com o endereço
 * do Must Watch no Referer, ela devolve um quadro cinza de "imagem indisponível" (300x171, com
 * status 404 — o navegador mostra o quadro e nem dispara o @error). Toda <img> de foto de pessoa
 * vai com referrerpolicy="no-referrer"; este teste não deixa uma nova esquecer.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

function arquivos(pasta) {
  return readdirSync(pasta).flatMap((nome) => {
    const caminho = join(pasta, nome)
    if (statSync(caminho).isDirectory()) return arquivos(caminho)
    return nome.endsWith('.vue') ? [caminho] : []
  })
}

test('toda <img> de foto de pessoa vai sem Referer (a wiki bloqueia o hotlink)', () => {
  const faltando = []
  for (const p of arquivos('src')) {
    const texto = readFileSync(p, 'utf8')
    for (const m of texto.matchAll(/<img\b[^>]*>/gs)) {
      const tag = m[0]
      if (/:src="[^"]*\bfoto/i.test(tag) && !/referrerpolicy="no-referrer"/.test(tag)) faltando.push(`${p}: ${tag.slice(0, 80)}`)
    }
  }
  assert.deepEqual(faltando, [])
})
