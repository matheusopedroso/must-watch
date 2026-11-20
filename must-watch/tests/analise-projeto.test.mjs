import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { COTA_STORAGE, duracao, funcoesEmOrdem, resumoDoStorage, taxaDeErro, tempoCobrado } from '@/utils/analiseProjeto'

test('duração e tempo cobrado em texto curto', () => {
  assert.equal(duracao(850), '850 ms')
  assert.equal(duracao(1234), '1,2 s')
  assert.equal(duracao(95_000), '1,6 min')
  assert.equal(duracao(null), '–')
  assert.equal(tempoCobrado(45), '45 s')
  assert.equal(tempoCobrado(600), '10 min')
  assert.equal(tempoCobrado(7200), '2,0 h')
})

test('funções: com erro primeiro, depois as lentas, depois as mais chamadas', () => {
  const ordem = funcoesEmOrdem([
    { nome: 'muito', chamadas: 1000, erros: 0, p95: 200 },
    { nome: 'lenta', chamadas: 10, erros: 0, p95: 20_000 },
    { nome: 'quebrada', chamadas: 5, erros: 2, p95: 100 },
  ]).map((f) => f.nome)
  assert.deepEqual(ordem, ['quebrada', 'lenta', 'muito'])
  assert.equal(taxaDeErro({ chamadas: 4, erros: 1 }), 0.25)
  assert.equal(taxaDeErro({ chamadas: 0, erros: 0 }), 0)
})

test('Storage: o espaço e o download do mês contra a referência grátis', () => {
  const r = resumoDoStorage({ bytes: COTA_STORAGE.bytes / 2, objetos: 12, baixados: [[1, 10 * 1024 ** 3], [2, 15 * 1024 ** 3]] })
  assert.equal(r.fracaoEspaco, 0.5)
  assert.equal(r.mes, 25 * 1024 ** 3)
  assert.equal(r.fracaoDownload, 0.25)
  assert.equal(r.objetos, 12)
  assert.equal(resumoDoStorage({}).objetos, null)
})

test('erros do registro: a mensagem sem os números que mudam junta os iguais', () => {
  const { mensagemDoRegistro, chaveDaMensagem } = createRequire(import.meta.url)('../functions/analiseProjeto.js')
  assert.equal(mensagemDoRegistro({ textPayload: 'Falhou o dublador 123\nstack…' }), 'Falhou o dublador 123')
  assert.equal(mensagemDoRegistro({ jsonPayload: { message: 'TMDB 429' } }), 'TMDB 429')
  assert.equal(mensagemDoRegistro({ httpRequest: { status: 504, requestMethod: 'GET', requestUrl: 'https://x.run.app/ator/1' } }), 'HTTP 504 GET /ator/1')
  assert.equal(chaveDaMensagem('Falhou o dublador 123'), chaveDaMensagem('Falhou o dublador 98765'))
})

test('dono do IP pelas faixas conhecidas', async () => {
  const { donoDoIp } = await import('@/utils/analiseProjeto')
  assert.equal(donoDoIp('74.125.215.101'), 'Google')
  assert.equal(donoDoIp('192.178.15.98'), 'Google')
  assert.equal(donoDoIp('57.141.0.12'), 'Meta')
  assert.equal(donoDoIp('2a03:2880:f800::1'), 'Meta')
  assert.equal(donoDoIp('187.10.2.3'), '')
})
