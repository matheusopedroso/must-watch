import { test } from 'node:test'
import assert from 'node:assert/strict'
import { pareceRelacao, suspeitosDeCasamento } from '@/utils/suspeitosDeCasamento'

test('suspeitos: o nome que descreve um parente ou relação de alguém', () => {
  for (const t of ['Mãe do Hae Sung', 'Pai da Nora', 'Irmão do Goku', 'Amiga da Sakura', "Hae Sung's Mom", 'Esposa do Prefeito', 'Ex-marido da Ana']) assert.equal(pareceRelacao(t), true, t)
  for (const t of ['Hae Sung', 'Mãe Natureza', 'Pai Mei', 'Madre Superiora', 'Tia May', 'Mestre dos Magos', '', null]) assert.equal(pareceRelacao(t), false, String(t))
})

test('suspeitos: lista os atores do elenco com esse nome gravado; o ator só do app fica de fora', () => {
  const docs = [
    { id: 'filme:666277', dados: { chave: 'filme:666277', atores: {
      1387126: { personagem: 'Mãe do Hae Sung', lista: [{ nome: 'Angélica Santos' }] },
      1260481: { lista: [{ nome: 'Samira Fernandes' }] },
      'mw-an-min-yeong': { local: true, personagem: 'Mãe do Hae Sung', lista: [{ nome: 'Angélica Santos' }] },
    } } },
    { id: 'serie:1', dados: { atores: { 5: { personagem: 'Goku', lista: [] } } } },
  ]
  assert.deepEqual(suspeitosDeCasamento(docs), [{ chave: 'filme:666277', atorId: '1387126', personagem: 'Mãe do Hae Sung', dubladores: ['Angélica Santos'] }])
  assert.equal(suspeitosDeCasamento(docs, 0).length, 0)
})
