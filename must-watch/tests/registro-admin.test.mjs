import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { ACOES_ADMIN, podeDesfazer, registroDaAcao, statusDeVolta, textoDaAcao } from '../src/utils/registroAdmin.js'

test('registroDaAcao: monta o registro e recusa ação desconhecida', () => {
  const r = registroDaAcao({ acao: 'relato-arquivado', alvoId: 'r1', rotulo: '  Ana:\n botão some ', detalhe: 'x'.repeat(300) }, { uid: 'adm', agora: 5 })
  assert.deepEqual({ ...r, detalhe: r.detalhe.length }, { acao: 'relato-arquivado', colecao: 'relatos', alvoId: 'r1', rotulo: 'Ana: botão some', detalhe: 200, uid: 'adm', em: 5 })
  assert.equal(registroDaAcao({ acao: 'apagar-tudo', alvoId: 'x' }), null)
  assert.equal(registroDaAcao({ acao: 'relato-arquivado' }), null)
})

test('podeDesfazer e statusDeVolta: só o que volta para a fila, uma vez', () => {
  assert.equal(podeDesfazer({ acao: 'relato-resolvido' }), true)
  assert.equal(statusDeVolta({ acao: 'remocao-arquivado' }), 'pendente')
  assert.equal(podeDesfazer({ acao: 'sugestao-aceita' }), false)
  assert.equal(podeDesfazer({ acao: 'pedido-aprovado' }), false)
  assert.equal(podeDesfazer({ acao: 'pedido-recusado', desfeitoEm: 1 }), false)
  assert.equal(textoDaAcao({ acao: 'sugestao-recusada' }), 'Recusou a sugestão')
})

test('regras: o registro aceita só os campos e as ações conhecidas, e os pedidos voltam para pendente', () => {
  const regras = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8')
  const bloco = regras.match(/match \/registroAdmin\/\{id\} \{([\s\S]*?)\n {4}\}/)?.[1] || ''
  assert.match(bloco, /allow read: if isAdmin\(\);/)
  assert.match(bloco, /hasOnly\(\['acao', 'colecao', 'alvoId', 'rotulo', 'detalhe', 'uid', 'em'\]\)/)
  for (const acao of Object.keys(ACOES_ADMIN)) assert.ok(bloco.includes(`'${acao}'`), acao)
  assert.match(regras, /request\.resource\.data\.status in \['aprovado', 'recusado', 'pendente'\]/)
})
