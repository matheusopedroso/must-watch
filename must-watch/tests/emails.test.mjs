/* Os modelos de e-mail (functions/emails/modelos.js) e o envio pelo Resend (functions/listaEspera.js) */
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

test('envio pelo Resend: o corpo da API, com resposta para o contato', () => {
  const modelo = modelos.aprovado({ nome: 'Ana', email: 'ana@x.com' })
  assert.deepEqual(lista.corpoDoEmail({ para: 'ana@x.com', modelo, tipo: 'aprovado' }), {
    from: 'Matheus do Must Watch <ola@mustwatch.com.br>',
    to: ['ana@x.com'],
    reply_to: 'contato@mustwatch.com.br',
    subject: modelo.assunto,
    html: modelo.html,
    text: modelo.texto,
    tags: [{ name: 'tipo', value: 'aprovado' }],
  })
})

/* um fetch de mentira: guarda o pedido e responde como o Resend */
const resend = (status = 200) => {
  const chamadas = []
  const buscar = async (url, opcoes) => {
    chamadas.push({ url, opcoes, corpo: JSON.parse(opcoes.body) })
    return { ok: status < 300, status, json: async () => ({ id: 'e1' }), text: async () => 'recusado' }
  }
  return { chamadas, buscar }
}

test('enviarEmail: chama a API com a chave; recusa vira erro com o motivo', async () => {
  const ok = resend()
  const modelo = modelos.pedidoRecebido({ nome: 'Ana', email: 'ana@x.com' })
  assert.equal(await lista.enviarEmail({ para: 'ana@x.com', modelo, tipo: 'pedido-recebido', chave: 'k1', buscar: ok.buscar }), 'e1')
  assert.equal(ok.chamadas[0].url, 'https://api.resend.com/emails')
  assert.equal(ok.chamadas[0].opcoes.headers.Authorization, 'Bearer k1')
  assert.deepEqual(ok.chamadas[0].corpo.to, ['ana@x.com'])
  const ruim = resend(422)
  await assert.rejects(lista.enviarEmail({ para: 'a@x.com', modelo, tipo: 't', chave: 'k', buscar: ruim.buscar }), /Resend 422: recusado/)
})

test('avisarAprovacao: desligado ou sem chave fica pendente; ligado envia; recusa vira falhou', async () => {
  const antes = process.env.EMAIL_ATIVO
  try {
    const ok = resend()
    delete process.env.EMAIL_ATIVO
    assert.equal(await lista.avisarAprovacao({ nome: 'Ana', email: 'ana@x.com' }, 'u1', { chave: 'k', buscar: ok.buscar }), 'pendente')
    assert.equal(ok.chamadas.length, 0)
    process.env.EMAIL_ATIVO = 'true'
    assert.equal(await lista.avisarAprovacao({ nome: 'Ana', email: 'ana@x.com' }, 'u1', { buscar: ok.buscar }), 'pendente') // sem chave
    assert.equal(await lista.avisarAprovacao({ nome: 'Ana', email: 'ana@x.com' }, 'u1', { chave: 'k', buscar: ok.buscar }), 'enviado')
    assert.equal(ok.chamadas[0].corpo.tags[0].value, 'aprovado')
    assert.equal(await lista.avisarAprovacao({ nome: 'Sem e-mail' }, 'u2', { chave: 'k', buscar: ok.buscar }), 'pendente')
    assert.equal(await lista.avisarAprovacao({ email: 'a@x.com' }, 'u3', { chave: 'k', buscar: resend(500).buscar }), 'falhou')
  } finally {
    if (antes === undefined) delete process.env.EMAIL_ATIVO
    else process.env.EMAIL_ATIVO = antes
  }
})
