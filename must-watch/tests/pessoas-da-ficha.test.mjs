import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { pessoasDaFicha } from '@/utils/pessoasDaFicha'
import { pessoasFormatadas } from '@/utils/fichaDublagem'

const servidor = createRequire(import.meta.url)('../functions/creditosFicha.js')

test('pessoasDaFicha: "e", "&", "/" sem espaço e ";" separam; parêntese sai do nome', () => {
  assert.deepEqual(pessoasDaFicha('Fulano Silva e Ciclano Souza'), ['Fulano Silva', 'Ciclano Souza'])
  assert.deepEqual(pessoasDaFicha('Fulano Silva & Ciclano Souza'), ['Fulano Silva', 'Ciclano Souza'])
  assert.deepEqual(pessoasDaFicha('Fulano Silva/ Ciclano Souza;Beltrano'), ['Fulano Silva', 'Ciclano Souza', 'Beltrano'])
  assert.deepEqual(pessoasDaFicha('Fulano (1ª temp. e 2ª temp.) e Beltrano'), ['Fulano', 'Beltrano'])
  assert.deepEqual(pessoasDaFicha('Hermes Baroli / Nestor Chiesse / (6ª Temporada) / Guilherme Marques'), ['Hermes Baroli', 'Nestor Chiesse', 'Guilherme Marques'])
  assert.deepEqual(pessoasDaFicha('Marisa Leal, marisa leal'), ['Marisa Leal'])
  assert.deepEqual(pessoasDaFicha('Elena Escobar'), ['Elena Escobar']) // "e" dentro do nome não separa
  assert.deepEqual(pessoasDaFicha(''), [])
})

test('tela e servidor separam igual (a aba "Direção de dublagem" acha quem aparece na ficha)', () => {
  for (const t of ['Fulano e Ciclano', 'Fulano & Ciclano', 'Fulano/ Ciclano', 'Sérgio Cantú, Luiz Tavares (canções)']) {
    assert.deepEqual(servidor.nomesDaFicha(t), pessoasFormatadas(t), t)
  }
})
