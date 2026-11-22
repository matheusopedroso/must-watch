import { test } from 'node:test'
import assert from 'node:assert/strict'
import { montarExportacao, nomeDaExportacao } from '@/utils/exportarAnalise'

const agora = Date.parse('2026-11-22T10:28:00-03:00')

test('o nome do arquivo com o horário de Brasília', () => {
  assert.equal(nomeDaExportacao(agora), 'analise-mustwatch-2026-11-22-1028.json')
})

test('a exportação junta tudo, em horário de Brasília, e nunca leva a chave do freio', () => {
  const r = montarExportacao({
    agora,
    resumo: { hoje: { leituras: 10, vira: Date.parse('2026-11-23T05:00:00-03:00') }, mes: { custo: 1 }, porDia: [{ dia: '2026-11-22', leituras: 10 }] },
    horas: { leituras: [{ inicio: Date.parse('2026-11-22T03:00:00-03:00'), n: 20000 }], gravacoes: [] },
    analise: { funcoes: [{ nome: 'previalink', chamadas: 5 }], erros: [], storage: { bytes: 1 } },
    previa: { amostra: 3 },
    freio: { ativo: true, chave: 'SEGREDO', desde: agora, limite: 30, ultimo: { custo: 146, em: agora } },
  })
  assert.equal(r.geradoEm, '2026-11-22 10:28')
  assert.equal(r.firestore.hoje.vira, '2026-11-23 05:00')
  assert.deepEqual(r.firestore.ultimas24h.leituras, [{ hora: '2026-11-22 03:00', n: 20000 }])
  assert.equal(r.funcoes[0].nome, 'previalink')
  assert.equal(r.freioDeCusto.ultimo.em, '2026-11-22 10:28')
  assert.ok(!JSON.stringify(r).includes('SEGREDO'), 'a chave do aviso do orçamento não sai')
  // sem nada carregado ainda: tudo null, sem quebrar
  assert.equal(montarExportacao({ agora }).firestore, null)
})
