// O limite da obra (utils/limiteAtores.js): desde 16/12/2026 é o TAMANHO do documento (o Firestore aceita até 1 MB),
// não a conta de 200 atores; a regra do banco guarda só uma trava de segurança (1000 atores).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { MAX_ATORES_POR_OBRA, atoresDepoisDaImportacao, avisoDoLimite, tamanhoEstimado, BYTES_DO_AVISO, BYTES_DO_LIMITE } from '@/utils/limiteAtores'

test('a trava de segurança do app é a mesma da regra do banco (1000 atores)', () => {
  const regras = readFileSync(join(import.meta.dirname, '..', 'firestore.rules'), 'utf8')
  const m = regras.match(/match \/dublagens\/\{midiaId\}[\s\S]*?get\('atores', \{\}\)\.size\(\) <= (\d+)/)
  assert.equal(Number(m?.[1]), MAX_ATORES_POR_OBRA)
  assert.equal(MAX_ATORES_POR_OBRA, 1000)
})

test('a conta: gravados + os que entram (sem repetir) − o Só LOCAL que sai', () => {
  assert.equal(atoresDepoisDaImportacao(['1', '2', 'mw-a'], [2, 3], ['mw-a']), 3)
})

test('o tamanho estimado: o documento de hoje + ~450 bytes por ator novo', () => {
  const atual = { 1: { lista: [{ nome: 'Fulano', estudio: 'Delart' }] } }
  const base = new TextEncoder().encode(JSON.stringify(atual)).length
  assert.equal(tamanhoEstimado(atual, 0), base)
  assert.equal(tamanhoEstimado(atual, 10), base + 4500)
})

test('o aviso pelo tamanho: 350 atores passam; perto de 1 MB avisa; acima bloqueia', () => {
  assert.equal(avisoDoLimite({ atores: 350, bytes: 180_000 }), null) // a série do print do dono (16/12/2026)
  const perto = avisoDoLimite({ atores: 900, bytes: BYTES_DO_AVISO + 1 })
  assert.equal(perto.passou, false)
  assert.match(perto.titulo, /Perto do limite/)
  const acima = avisoDoLimite({ atores: 950, bytes: BYTES_DO_LIMITE + 1 })
  assert.equal(acima.passou, true)
  // a trava de segurança da regra também bloqueia
  assert.equal(avisoDoLimite({ atores: 1001, bytes: 100_000 }).passou, true)
})
