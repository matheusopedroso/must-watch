/*
 * As guardas das funções chamáveis (functions/comum.js): toda onCall começa por uma delas, e nenhum
 * arquivo confere o token do admin ou o acesso por conta própria — assim o App Check (EXIGIR_APP_CHECK)
 * e as mensagens valem para todas de uma vez.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const PASTA = new URL('../functions/', import.meta.url)
const arquivos = readdirSync(PASTA).filter((n) => n.endsWith('.js'))
const ler = (nome) => readFileSync(new URL(nome, PASTA), 'utf8')
const GUARDA = /\b(authRequired|acessoRequired|adminRequired)\(request/

test('adminRequired e ehAdmin: logado e com a claim de admin', () => {
  const { adminRequired, ehAdmin } = require('../functions/comum.js')
  assert.throws(() => adminRequired({}), /autenticado/)
  assert.throws(() => adminRequired({ auth: { uid: 'u1', token: { testador: true } } }), /Só o admin\./)
  assert.throws(() => adminRequired({ auth: { uid: 'u1', token: {} } }, 'Só o admin define planos.'), /define planos/)
  assert.equal(adminRequired({ auth: { uid: 'a1', token: { admin: true } } }), 'a1')
  assert.equal(ehAdmin({ auth: { uid: 'a1', token: { admin: true } } }), true)
  assert.equal(ehAdmin({ auth: { uid: 'u1', token: { admin: 'true' } } }), false)
  assert.equal(ehAdmin(undefined), false)
})

test('acessoRequired aceita a mensagem de quem chama', () => {
  const { acessoRequired } = require('../functions/comum.js')
  assert.throws(() => acessoRequired({ auth: { uid: 'u1', token: {} } }, 'Sem acesso ao Must Watch.'), /Sem acesso ao Must Watch\./)
})

test('toda função chamável começa por uma guarda de comum.js', () => {
  const sem = []
  let total = 0
  for (const nome of arquivos) {
    const texto = ler(nome)
    for (const m of texto.matchAll(/exports\.(\w+) = onCall\(/g)) {
      total += 1
      // o começo do corpo: até a primeira consulta de verdade
      const corpo = texto.slice(m.index, m.index + 700)
      if (!GUARDA.test(corpo)) sem.push(`${nome}: ${m[1]}`)
    }
  }
  assert.ok(total >= 35, `achou só ${total} funções chamáveis`)
  assert.deepEqual(sem, [])
})

test('ninguém confere o token do admin ou o acesso por conta própria', () => {
  const fora = []
  for (const nome of arquivos.filter((n) => !['comum.js', 'acesso.js', 'planos.js'].includes(n))) {
    const texto = ler(nome)
    if (/request\.auth\?\.(uid|token)|token\?\.admin !== true|!temAcesso\(request/.test(texto)) fora.push(nome)
  }
  assert.deepEqual(fora, [])
})
