/* Avisos para o admin (functions/avisosAdmin.js): a mensagem de cada tipo e quem recebe */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { mensagemAdmin, quemRecebe, limparPreferencias } = require('../functions/avisosAdmin.js')

test('mensagemAdmin: relato, pedido de editor e lista de espera', () => {
  const relato = mensagemAdmin('relatos', { tipo: 'dublagem', texto: 'O Neo   está com a voz\nerrada', autor: { nome: 'Ana' } })
  assert.deepEqual(relato, { titulo: 'Novo relato · Dublagem errada', corpo: 'Ana: O Neo está com a voz errada', link: '/admin/relatos', tag: 'admin-relatos' })
  assert.equal(mensagemAdmin('relatos', { texto: 'x'.repeat(300) }).corpo.length, 'Alguém: '.length + 140)
  assert.equal(mensagemAdmin('editores', { nome: 'Bia', tipo: 'atores', titulo: 'Matrix' }).corpo, 'Bia pediu para tirar dubladores em Matrix.')
  assert.equal(mensagemAdmin('lista', { nome: 'Caio', origem: 'instagram' }).corpo, 'Caio pediu convite (veio por instagram).')
  assert.equal(mensagemAdmin('lista', { email: 'c@x.com' }).corpo, 'c@x.com pediu convite.')
  assert.equal(mensagemAdmin('outro', {}), null)
})

test('quemRecebe: só quem ligou, com o tipo ligado, e nunca quem criou', () => {
  const prefs = { uids: {
    admin1: { ativo: true, relatos: true, editores: false, lista: true },
    admin2: { ativo: false, relatos: true },
    admin3: { ativo: true },
  } }
  assert.deepEqual(quemRecebe(prefs, 'relatos'), ['admin1', 'admin3'])
  assert.deepEqual(quemRecebe(prefs, 'editores'), ['admin3'])
  assert.deepEqual(quemRecebe(prefs, 'relatos', 'admin1'), ['admin3'])
  assert.deepEqual(quemRecebe({}, 'lista'), [])
})

test('limparPreferencias: só os tipos conhecidos e o ligado, em booleano', () => {
  assert.deepEqual(limparPreferencias({ ativo: true, relatos: false, lixo: 'x' }), { ativo: true, relatos: false, editores: true, lista: true, falecimentos: true, documentos: true, custo: true, dublanet: true })
  assert.deepEqual(limparPreferencias(), { ativo: true, relatos: true, editores: true, lista: true, falecimentos: true, documentos: true, custo: true, dublanet: true })
})

test('regras: de admin/ o app só lê o resumo, o freio de custo e o lote; só pausa o lote; avisos, Zernio e o resto ficam com o servidor', () => {
  const regras = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8')
  const bloco = regras.match(/match \/admin\/\{docId\} \{([^}]*)\}/)?.[1] || ''
  assert.match(bloco, /allow get: if isAdmin\(\) && docId in \['resumo', 'freio', 'lote'\];/)
  assert.doesNotMatch(bloco, /zernio/)
  assert.doesNotMatch(bloco, /allow (write|delete|list|read)/)
  // o admin só cria/muda o campo da pausa do lote (dez/2026: o cartão "Lote do DubLanet" do painel)
  for (const regra of bloco.match(/allow (create|update)[^;]*;/g) || []) {
    assert.match(regra, /docId == 'lote'/)
    assert.match(regra, /hasOnly\(\['pausado', 'pausadoEm'\]\)/)
    assert.match(regra, /pausado is bool/)
  }
  assert.equal((bloco.match(/allow (create|update)/g) || []).length, 2)
  assert.doesNotMatch(regras, /match \/\{document=\*\*\}/)
})

test('mensagemDocumentos: dublador ou índice da Busca acima de 50%; estúdio fica de fora', () => {
  const { mensagemDocumentos } = require('../functions/avisosAdmin.js')
  const MB = 1_048_576
  assert.equal(mensagemDocumentos({ limite: MB, dubladores: [{ nome: 'Mauro Ramos', bytes: 0.3 * MB }], busca: { bytes: 0.4 * MB } }), null)
  const m = mensagemDocumentos({ limite: MB, dubladores: [{ nome: 'Mauro Ramos', bytes: 0.55 * MB }], busca: { bytes: 0.6 * MB }, estudios: [{ slug: 'delart', maiorParte: 0.9 * MB }] })
  assert.equal(m.corpo, 'Acima de 50% de 1 MB: Mauro Ramos (55%), índice da Busca (60%).')
  assert.equal(m.link, '/admin/base-de-dados')
})

test('documentosGrandes: a lista que o resumo diário leva para a Visão geral', () => {
  const { documentosGrandes } = require('../functions/avisosAdmin.js')
  const MB = 1_048_576
  assert.deepEqual(documentosGrandes({}), [])
  assert.deepEqual(documentosGrandes({ limite: MB, dubladores: [{ id: 'x', bytes: 0.52 * MB }, { nome: 'Leve', bytes: 0.1 * MB }], busca: { bytes: 0.2 * MB } }), [{ nome: 'x', pct: 52 }])
})

test('o token recusado sai pelo índice de grupo de aparelhos.token (sem ele, a consulta falha e o aparelho morto fica)', () => {
  const indices = JSON.parse(readFileSync(new URL('../firestore.indexes.json', import.meta.url), 'utf8'))
  const campo = (indices.fieldOverrides || []).find((f) => f.collectionGroup === 'aparelhos' && f.fieldPath === 'token')
  assert.ok(campo?.indexes.some((i) => i.queryScope === 'COLLECTION_GROUP' && i.order === 'ASCENDING'))
  const fonte = readFileSync(new URL('../functions/notificacoes.js', import.meta.url), 'utf8')
  assert.match(fonte, /collectionGroup\('aparelhos'\)\.where\('token', '==', token\)/)
})
