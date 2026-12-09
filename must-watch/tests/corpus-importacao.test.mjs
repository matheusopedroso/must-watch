/*
 * Corpus de importação (tests/corpus/): páginas REAIS da wiki, personagens do AniList e fichas, com o
 * elenco do TMDB guardado. Cada caso tem que dar exatamente o resultado esperado (leitura + casamento
 * com o elenco: utils/lerECasar.js, o mesmo código do Importar dublagem).
 *
 * Falhou? A leitura ou o casamento mudou. Se foi de propósito, refaça o esperado e confira o diff:
 *   node --import ./tests/registrar.mjs scripts/corpusImportacao.mjs --atualizar
 * Se não foi, a mudança quebrou uma página real — é o que este teste existe para pegar.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { casos, lerJson, resultadoDoCaso } from './corpus/rodar.mjs'

for (const caso of casos()) {
  test(`corpus: ${caso.id} — ${caso.descricao}`, async () => {
    const esperado = lerJson('esperado', `${caso.id}.json`)
    const atual = await resultadoDoCaso(caso)
    // primeiro o resumo (mensagem curta quando muda muito), depois linha a linha
    assert.deepEqual({ linhas: atual.linhas, porComo: atual.porComo }, { linhas: esperado.linhas, porComo: esperado.porComo })
    assert.deepEqual(atual, esperado)
  })
}

test('corpus: tem casos de cada origem e de filme e série', () => {
  const lista = casos()
  for (const origem of ['wiki', 'anilist', 'ficha']) assert.ok(lista.some((c) => c.origem === origem), origem)
  assert.ok(lista.some((c) => c.chave.startsWith('filme:')))
  assert.ok(lista.some((c) => c.chave.startsWith('serie:')))
  assert.equal(new Set(lista.map((c) => c.id)).size, lista.length)
})
