/* Números em pt-BR num lugar só (utils/numeros.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { decimal, milhoes, numero, numeroRedondo, plural, tamanho } from '@/utils/numeros'

test('numero: milhar com ponto, vírgula decimal, até 3 casas (ou as pedidas); vazio é 0', () => {
  assert.equal(numero(6012), '6.012')
  assert.equal(numero(7.25), '7,25')
  assert.equal(numero(7.25, 1), '7,3')
  assert.equal(numero(7, 1), '7')
  assert.equal(numero('1234'), '1.234')
  assert.equal(numero(null), '0')
  assert.equal(numero(undefined), '0')
  assert.equal(numero('abc'), '0')
})

test('decimal: sempre com as casas pedidas', () => {
  assert.equal(decimal(7), '7,0')
  assert.equal(decimal(7.44), '7,4')
  assert.equal(decimal(0.123, 2), '0,12')
  assert.equal(decimal(-0.5), '-0,5')
})

test('plural: o número formatado e a palavra certa', () => {
  assert.equal(plural(1, 'título', 'títulos'), '1 título')
  assert.equal(plural(0, 'título', 'títulos'), '0 títulos')
  assert.equal(plural(1234, 'título', 'títulos'), '1.234 títulos')
  assert.equal(plural('2', 'Oscar', 'Oscars'), '2 Oscars') // vem de texto (o resumo do OMDb)
})

test('numeroRedondo, milhoes e tamanho', () => {
  assert.equal(numeroRedondo(812), '812')
  assert.equal(numeroRedondo(3491), '3,4 mil')
  assert.equal(numeroRedondo(12345), '12 mil')
  assert.equal(milhoes(1_500_000), '1,5 milhão')
  assert.equal(milhoes(2_000_000), '2 milhões')
  assert.equal(milhoes(160_000_000), '160 milhões')
  assert.equal(tamanho(0), '1 KB')
  assert.equal(tamanho(640 * 1024), '640 KB')
  assert.equal(tamanho(1.25 * 1024 * 1024), '1,3 MB')
})

test('ninguém formata número com toLocaleString solto: passa por utils/numeros.js (data: utils/datas.js)', () => {
  const lista = (pasta) => readdirSync(pasta).flatMap((n) => {
    const c = join(pasta, n)
    return statSync(c).isDirectory() ? lista(c) : /\.(js|vue)$/.test(n) ? [c] : []
  })
  const fora = lista('src').filter((p) => /\.toLocaleString\(/.test(readFileSync(p, 'utf8')))
  assert.deepEqual(fora, [])
})
