/*
 * Quem tem conta (Google, admin ou o convite do beta fechado): o critério do servidor (functions/acesso.js) e as regras do Firestore.
 * As regras não rodam aqui (o emulador precisa de rede); este teste confere o texto delas
 * para ninguém reabrir uma leitura sem querer.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { temAcesso, usuarioTemAcesso } = require('../functions/acesso.js')
const regras = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8')

test('temAcesso (servidor): Google (e-mail verificado), admin ou testador; a anônima não', () => {
  assert.equal(temAcesso({ admin: true }), true)
  assert.equal(temAcesso({ testador: true }), true)
  assert.equal(temAcesso({ email_verified: true, firebase: { sign_in_provider: 'google.com' } }), true)
  assert.equal(temAcesso({ email_verified: false }), false)
  assert.equal(temAcesso({ firebase: { sign_in_provider: 'anonymous' } }), false)
  assert.equal(temAcesso({ testador: 'true' }), false)
  assert.equal(temAcesso({ plano: 'pro' }), false)
  assert.equal(temAcesso({}), false)
  assert.equal(temAcesso(undefined), false)
})

test('usuarioTemAcesso (pelo cadastro, sem token): Google ligado ou as claims', () => {
  assert.equal(usuarioTemAcesso({ providerData: [{ providerId: 'google.com' }] }), true)
  assert.equal(usuarioTemAcesso({ customClaims: { testador: true }, providerData: [] }), true)
  assert.equal(usuarioTemAcesso({ providerData: [] }), false)
  assert.equal(usuarioTemAcesso(null), false)
})

// páginas abertas (SEO, out/2026): título, estúdio, Dubladores, Estúdios e Redublagens leem sem conta.
// Leitura aberta a todos ("read: if true") só nestes blocos — qualquer outro é engano.
const LEITURA_ABERTA = ['estudios', 'partes']
test('regras: leitura aberta a todos só no catálogo de estúdios', () => {
  const abertas = [...regras.matchAll(/match \/(\w+)\/\{[^}]+\}\s*\{[^{}]*?allow\s+[^;]*read[^;]*:\s*if\s+true\s*;/g)].map((m) => m[1])
  assert.deepEqual([...new Set(abertas)].sort(), [...LEITURA_ABERTA].sort())
})

test('regras: temAcesso() usa as mesmas claims do servidor', () => {
  const corpo = regras.match(/function temAcesso\(\)\s*\{([\s\S]*?)\}/)?.[1] || ''
  assert.match(corpo, /request\.auth != null/)
  assert.match(corpo, /get\('testador', false\) == true/)
  assert.match(corpo, /get\('admin', false\) == true/)
  assert.match(corpo, /get\('email_verified', false\) == true/)
})

test('regras: listas/avaliações públicas, Pluto e vínculos exigem acesso', () => {
  const colecoes = ['listasPublicas', 'avaliacoesPublicas', 'pluto', 'vinculos', 'estudiosObras']
  for (const nome of colecoes) {
    const bloco = regras.slice(regras.indexOf(`match /${nome}/`))
    const leitura = bloco.match(/allow read[^;]*;/)?.[0] || ''
    assert.match(leitura, /temAcesso\(\)/, `${nome}: ${leitura}`)
  }
})

test('regras: a página aberta do título lê UMA dublagem pelo id; listar continua fechado', () => {
  const bloco = regras.slice(regras.indexOf('match /dublagens/'))
  assert.match(bloco.match(/allow (read|get)[^;]*;/)[0], /allow get: if true;/)
  assert.match(bloco.match(/allow list[^;]*;/)[0], /temAcesso\(\)/)
})

test('regras: a página aberta da pessoa lê um documento pelo id; listar a coleção continua fechado', () => {
  const bloco = (nome) => regras.slice(regras.indexOf(`match /${nome}/`))
  for (const nome of ['dubladores', 'atoresDublados', 'pessoas', 'indices']) {
    assert.doesNotMatch(bloco(nome).match(/allow (read|get|list)[^;]*;/)[0], /allow read/, `${nome} não pode ter read aberto`)
    assert.match(bloco(nome).match(/allow list[^;]*;/)?.[0] || '', /temAcesso\(\)/, nome)
  }
  for (const nome of ['dubladores', 'atoresDublados', 'pessoas']) assert.match(bloco(nome), /allow get: if true;/)
  // pessoas: o visitante lista no máximo 30 (os cartões, com limit)
  assert.match(bloco('pessoas').match(/allow list[^;]*;/)[0], /request\.query\.limit <= 30/)
  // índices: só os que a página da pessoa usa
  const get = bloco('indices').match(/allow get[^;]*;/)[0]
  assert.match(get, /temAcesso\(\)/)
  assert.match(get, /'planos'/)
  assert.match(get, /creditosFicha/)
  // os das páginas abertas, e só eles (nada de apelidos, importação, legendas internas…)
  for (const id of ['obrasDubladas', 'redublagens', 'pessoasDesativadas', 'legendas', 'dubladoresBusca']) assert.match(get, new RegExp(id))
  assert.doesNotMatch(get, /apelidosDublagem|importacaoLote|vozesDasObras/)
})

test('regras: pedido de remoção continua aberto (é o canal de quem aparece no app)', () => {
  const bloco = regras.slice(regras.indexOf('match /remocoes/'), regras.indexOf('match /sugestoes/'))
  assert.match(bloco, /allow create: if request\.auth != null/)
  assert.doesNotMatch(bloco, /allow create: if temAcesso/)
})
