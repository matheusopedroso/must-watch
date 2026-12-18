/* O total do cabeçalho da seção é lido pelo leitor de tela com a unidade certa ("5 vozes", não "5 títulos") */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const ler = (arquivo) => readFileSync(new URL(`../src/${arquivo}`, import.meta.url), 'utf8')

test('o CabecalhoSecao aceita a unidade do total (padrão: títulos)', () => {
  const fonte = ler('components/CabecalhoSecao.vue')
  assert.match(fonte, /unidade:\s*\{\s*type:\s*Array,\s*default:\s*\(\)\s*=>\s*\['título',\s*'títulos'\]/)
  assert.match(fonte, /:aria-label="rotuloDoTotal"/)
})

test('as Vozes originais contam vozes, não títulos', () => {
  assert.match(ler('components/titulo/VozesOriginais.vue'), /:unidade="\['voz', 'vozes'\]"/)
})
