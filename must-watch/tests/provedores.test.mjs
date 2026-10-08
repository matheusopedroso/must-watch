import { test } from 'node:test'
import assert from 'node:assert/strict'
import { resumoOndeAssistir } from '@/utils/provedores'

const p = (id, logo = `/l${id}.png`) => ({ id, nome: `P${id}`, logo })

test('onde assistir: streaming primeiro, os da pessoa na frente, sem repetir', () => {
  const r = resumoOndeAssistir({ assinatura: [p(8), p(337)], gratis: [p(300)], anuncios: [p(8)], aluguel: [p(2)], compra: [] }, new Set([300]))
  assert.deepEqual(r.lista.map((x) => x.id), [300, 8, 337])
  assert.equal(r.rotulo, '')
  assert.equal(r.meu, true)
})

test('onde assistir: sem streaming, alugar ou comprar; sem nada, vazio', () => {
  const r = resumoOndeAssistir({ assinatura: [], gratis: [], anuncios: [p(9, null)], aluguel: [p(2), p(3)], compra: [p(2)] })
  assert.deepEqual(r.lista.map((x) => x.id), [2, 3])
  assert.equal(r.rotulo, 'Alugar ou comprar')
  assert.deepEqual(resumoOndeAssistir(null), { lista: [], rotulo: '', meu: false })
})
