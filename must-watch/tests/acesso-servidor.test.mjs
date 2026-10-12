/*
 * Beta fechado: o critério do servidor (functions/acesso.js) e as regras do Firestore.
 * As regras não rodam aqui (o emulador precisa de rede); este teste confere o texto delas
 * para ninguém reabrir uma leitura sem querer.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { temAcesso } = require('../functions/acesso.js')
const regras = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8')

test('temAcesso (servidor): admin ou testador; o resto não', () => {
  assert.equal(temAcesso({ admin: true }), true)
  assert.equal(temAcesso({ testador: true }), true)
  assert.equal(temAcesso({ testador: 'true' }), false)
  assert.equal(temAcesso({ plano: 'pro' }), false)
  assert.equal(temAcesso({}), false)
  assert.equal(temAcesso(undefined), false)
})

test('regras: nenhuma leitura aberta a todos', () => {
  assert.doesNotMatch(regras, /allow\s+[^;]*read[^;]*:\s*if\s+true\s*;/)
})

test('regras: temAcesso() usa as mesmas claims do servidor', () => {
  const corpo = regras.match(/function temAcesso\(\)\s*\{([\s\S]*?)\}/)?.[1] || ''
  assert.match(corpo, /request\.auth != null/)
  assert.match(corpo, /get\('testador', false\) == true/)
  assert.match(corpo, /get\('admin', false\) == true/)
})

test('regras: o catálogo e as listas/avaliações públicas exigem acesso', () => {
  const colecoes = ['listasPublicas', 'avaliacoesPublicas', 'dublagens', 'dubladores', 'atoresDublados', 'pessoas',
    'pluto', 'vinculos', 'estudiosObras', 'indices', 'estudios']
  for (const nome of colecoes) {
    const bloco = regras.slice(regras.indexOf(`match /${nome}/`))
    const leitura = bloco.match(/allow read[^;]*;/)?.[0] || ''
    assert.match(leitura, /temAcesso\(\)/, `${nome}: ${leitura}`)
  }
})

test('regras: pedido de remoção continua aberto (é o canal de quem aparece no app)', () => {
  const bloco = regras.slice(regras.indexOf('match /remocoes/'), regras.indexOf('match /sugestoes/'))
  assert.match(bloco, /allow create: if request\.auth != null/)
  assert.doesNotMatch(bloco, /allow create: if temAcesso/)
})
