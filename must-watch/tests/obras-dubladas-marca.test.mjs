/* A marca "D" do admin: índice da rotina + o que a sessão leu, gravou ou apagou */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { obrasComVozNoCache, temDublagemAgora } from '@/utils/vozes'

test('marca do admin: índice, voz vista na sessão e dublagem apagada (que prevalece)', () => {
  const indice = new Set(['f603', 's1399'])
  const sessao = { comVoz: new Set(['f10']), semVoz: new Set(['s1399']) }
  assert.equal(temDublagemAgora(indice, { chave: 'filme:603' }, sessao), true)       // do índice
  assert.equal(temDublagemAgora(indice, { tipo: 'filme', id: 10 }, sessao), true)    // importada hoje
  assert.equal(temDublagemAgora(indice, { chave: 'serie:1399' }, sessao), false)     // apagada hoje
  assert.equal(temDublagemAgora(indice, { chave: 'filme:7' }, sessao), false)
  assert.equal(temDublagemAgora(null, { chave: 'filme:10' }, sessao), true)          // índice ainda não chegou
  assert.equal(temDublagemAgora(indice, {}), false)
})

test('cópia local: só as obras com alguma voz (formato novo e antigo)', () => {
  const cache = {
    'filme:1': { 10: { lista: [{ id: 7, nome: 'Wendel Bezerra' }] } },
    'filme:2': { 10: { lista: [] }, 11: { lista: [{ nome: '' }] } },
    'serie:3': { 10: { id: 5, nome: 'Guilherme Briggs' } }, // formato antigo
    'filme:4': {},
    'filme:5': null,
  }
  assert.deepEqual(obrasComVozNoCache(cache), ['filme:1', 'serie:3'])
  assert.deepEqual(obrasComVozNoCache(null), [])
})
