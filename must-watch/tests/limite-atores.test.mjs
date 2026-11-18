import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { MAX_ATORES_POR_OBRA, atoresDepoisDaImportacao, avisoDoLimite } from '@/utils/limiteAtores'

test('o limite do app é o mesmo da regra do banco', () => {
  const regras = readFileSync(join(import.meta.dirname, '..', 'firestore.rules'), 'utf8')
  const m = regras.match(/match \/dublagens\/\{midiaId\}[\s\S]*?get\('atores', \{\}\)\.size\(\) <= (\d+)/)
  assert.equal(Number(m?.[1]), MAX_ATORES_POR_OBRA)
})

test('a conta: gravados + os que entram (sem repetir) − o Só LOCAL que sai', () => {
  assert.equal(atoresDepoisDaImportacao(['1', '2', 'mw-a'], [2, 3], ['mw-a']), 3)
})

test('o aviso: nada longe do limite; perto avisa; acima pede para desmarcar', () => {
  assert.equal(avisoDoLimite(150), null)
  assert.equal(avisoDoLimite(190).passou, false)
  assert.equal(avisoDoLimite(200).passou, false)
  const acima = avisoDoLimite(205)
  assert.equal(acima.passou, true)
  assert.match(acima.texto, /Desmarque 5/)
})
