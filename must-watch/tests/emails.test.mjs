/* Os modelos de e-mail (functions/emails/modelos.js) e a fila de envio (functions/listaEspera.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const modelos = require('../functions/emails/modelos.js')
const lista = require('../functions/listaEspera.js')

test('cada modelo: assunto, preheader, HTML e a versão em texto', () => {
  const casos = [
    modelos.pedidoRecebido({ nome: 'Ana Lima', email: 'ana@x.com' }),
    modelos.aprovado({ nome: 'Ana Lima', email: 'ana@x.com' }),
    modelos.convite({ nome: 'Ana', codigo: 'MW-AAAA-BBBB', link: 'https://mustwatch.com.br/entrar?convite=MW-AAAA-BBBB' }),
  ]
  for (const m of casos) {
    assert.ok(m.assunto && m.preheader)
    assert.match(m.html, /^<!DOCTYPE html>/)
    assert.match(m.html, /Oi, Ana!/)
    assert.match(m.texto, /^Oi, Ana!/)
    assert.match(m.texto, /Matheus, do Must Watch/)
    assert.doesNotMatch(m.html, /<svg|<link |<style/) // e-mail: só HTML com estilo em cada tag
  }
  assert.match(casos[1].html, /https:\/\/mustwatch\.com\.br\/entrar/)
  assert.match(casos[2].html, /MW-AAAA-BBBB/)
})

test('o que vem do pedido é escapado; sem nome, "Oi!"', () => {
  const m = modelos.aprovado({ nome: '<script>x</script>', email: 'a"b@x.com' })
  assert.doesNotMatch(m.html, /<script>/)
  assert.match(m.html, /a&quot;b@x\.com/)
  assert.match(modelos.pedidoRecebido({}).texto, /^Oi! /)
})

test('fila: o documento da extensão Trigger Email, com resposta para o contato', () => {
  const modelo = modelos.aprovado({ nome: 'Ana', email: 'ana@x.com' })
  assert.deepEqual(lista.filaDeEmail({ para: 'ana@x.com', modelo, tipo: 'aprovado', uid: 'u1', agora: 5 }), {
    to: 'ana@x.com',
    replyTo: 'contato@mustwatch.com.br',
    message: { subject: modelo.assunto, html: modelo.html, text: modelo.texto },
    tipo: 'aprovado',
    uid: 'u1',
    criadoEm: 5,
  })
})

test('avisarAprovacao: desligado fica pendente; ligado vai para a fila', async () => {
  const gravados = []
  const db = { collection: (nome) => ({ add: async (doc) => { gravados.push([nome, doc]) } }) }
  const antes = process.env.EMAIL_ATIVO
  try {
    delete process.env.EMAIL_ATIVO
    assert.equal(await lista.avisarAprovacao({ nome: 'Ana', email: 'ana@x.com' }, 'u1', { db }), 'pendente')
    assert.equal(gravados.length, 0)
    process.env.EMAIL_ATIVO = 'true'
    assert.equal(await lista.avisarAprovacao({ nome: 'Ana', email: 'ana@x.com' }, 'u1', { db }), 'enviado')
    assert.equal(gravados[0][0], 'mail')
    assert.equal(gravados[0][1].tipo, 'aprovado')
    assert.equal(await lista.avisarAprovacao({ nome: 'Sem e-mail' }, 'u2', { db }), 'pendente')
    const quebrado = { collection: () => ({ add: async () => { throw new Error('x') } }) }
    assert.equal(await lista.avisarAprovacao({ email: 'a@x.com' }, 'u3', { db: quebrado }), 'falhou')
  } finally {
    if (antes === undefined) delete process.env.EMAIL_ATIVO
    else process.env.EMAIL_ATIVO = antes
  }
})
