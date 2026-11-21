import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const { lerAvisoDoOrcamento, decidir, criarLeitorDoFreio, LIMITE_PADRAO } = createRequire(import.meta.url)('../functions/freioDeCusto.js')
const aviso = (custo, inicio = '2026-11-01T07:00:00Z') => ({ custo, orcamento: 500, moeda: 'BRL', inicio })

test('o aviso do orçamento (Pub/Sub, JSON em base64)', () => {
  const dados = Buffer.from(JSON.stringify({ costAmount: 145.77, budgetAmount: 500, currencyCode: 'BRL', costIntervalStart: '2026-11-01T07:00:00Z' })).toString('base64')
  assert.deepEqual(lerAvisoDoOrcamento(dados), { custo: 145.77, orcamento: 500, moeda: 'BRL', inicio: '2026-11-01T07:00:00Z' })
  assert.equal(lerAvisoDoOrcamento('lixo'), null)
  assert.equal(lerAvisoDoOrcamento(Buffer.from('{}').toString('base64')), null)
})

test('liga sozinho ao passar do limite; abaixo, só guarda o último gasto', () => {
  const abaixo = decidir({ limite: 50 }, aviso(20), 1)
  assert.equal(abaixo.ativo, undefined)
  assert.equal(abaixo.ultimo.custo, 20)
  const passou = decidir({ limite: 50 }, aviso(51), 2)
  assert.equal(passou.ativo, true)
  assert.equal(passou.automatico, true)
  assert.match(passou.motivo, /R\$ 51,00 \(limite: R\$ 50,00\)/)
  // sem limite salvo: o padrão
  assert.equal(decidir({}, aviso(LIMITE_PADRAO), 3).ativo, true)
})

test('no mês novo, desliga só se foi o automático que ligou', () => {
  const ligadoSozinho = { ativo: true, automatico: true, limite: 50, ultimo: aviso(60) }
  assert.equal(decidir(ligadoSozinho, aviso(2, '2026-12-01T08:00:00Z')).ativo, false)
  const ligadoAMao = { ativo: true, automatico: false, limite: 50, ultimo: aviso(60) }
  assert.equal(decidir(ligadoAMao, aviso(2, '2026-12-01T08:00:00Z')).ativo, true)
  // mesmo mês: segue ligado
  assert.equal(decidir(ligadoSozinho, aviso(70)).ativo, true)
})

test('o leitor da chave lê uma vez e guarda (5 min)', async () => {
  let leituras = 0
  const db = { doc: () => ({ get: async () => { leituras++; return { exists: true, data: () => ({ ativo: true }) } } }) }
  const ligado = criarLeitorDoFreio(db)
  assert.equal(await ligado(), true)
  assert.equal(await ligado(), true)
  assert.equal(leituras, 1)
})

test('na tela: o limite, o valor e a fração gasta', async () => {
  const { LIMITE_PADRAO: padraoDaTela, limiteDoFreio, valorDoOrcamento, fracaoDoLimite } = await import('@/utils/freioDeCusto')
  assert.equal(padraoDaTela, LIMITE_PADRAO, 'o mesmo padrão do servidor')
  assert.equal(limiteDoFreio({}), LIMITE_PADRAO)
  assert.equal(limiteDoFreio({ limite: 80 }), 80)
  assert.equal(valorDoOrcamento(145.77), 'R$ 145,77')
  assert.equal(valorDoOrcamento(10, 'USD'), 'USD 10,00')
  assert.equal(fracaoDoLimite({ limite: 100, ultimo: { custo: 25 } }), 0.25)
  assert.equal(fracaoDoLimite({}), null)
})
