// dez/2026: toda gravação de vozes marca dublagens/{obra}.alteradaEm — a passada das fotos da wiki
// (scripts/copiarFotosWiki.cjs) só relê as obras alteradas desde a última (lia todas, ~23 mil leituras por domingo)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { montarGravacoesDublagem } from '@/utils/gravacoesDublagem'

const obra = { tipo: 'serie', id: 4608, titulo: '30 Rock', ano: '2006' }

test('a gravação das vozes marca alteradaEm na obra', () => {
  const { gravacoes } = montarGravacoesDublagem('serie:4608', [{ ator: { id: 5, nome: 'Tina Fey' }, lista: [{ nome: 'Fulana de Tal' }] }], obra, {}, { agora: 1234 })
  const doc = gravacoes.find(([c]) => c === 'dublagens/serie:4608')[1]
  assert.equal(doc.alteradaEm, 1234)
})

test('a passada das fotos consulta por alteradaEm e o campo não está fora dos índices', () => {
  const script = readFileSync(new URL('../scripts/copiarFotosWiki.cjs', import.meta.url), 'utf8')
  assert.match(script, /where\('alteradaEm', '>', estado\.ultimaPassada\)/)
  const indices = JSON.parse(readFileSync(new URL('../firestore.indexes.json', import.meta.url), 'utf8'))
  assert.ok(!(indices.fieldOverrides || []).some((f) => f.collectionGroup === 'dublagens' && f.fieldPath === 'alteradaEm'))
  // o domingo não força mais a passada completa (só o "tudo" do Run workflow e as fotos novas)
  const fluxo = readFileSync(new URL('../../.github/workflows/fotos-wiki.yml', import.meta.url), 'utf8')
  assert.doesNotMatch(fluxo, /date \+%u\)" = "7"/)
})
