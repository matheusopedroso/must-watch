/*
 * A Primeira Noite de um Homem (Dublagem Wiki, 18/12/2026): as "Vozes Adicionais" vêm numa TABELA, uma coluna por
 * estúdio ("====Herbert Richers (1)====" + "*[[Nome]]"). Essa tabela ficava dentro da seção de elenco e era lida como
 * se fosse do elenco: saía um "ator" chamado "====Herbert Richers ====" com o "Estúdio de Cinema" de dublador.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { interpretarWikitexto } from '@/services/dublagemWiki/interpretar'
import { semSecao } from '@/services/dublagemWiki/marcacao'
import { readFileSync } from 'node:fs'

// a página de verdade (baixada em 18/12/2026; Dublagem Wiki, CC BY-SA)
const REAL = JSON.parse(readFileSync(new URL('./fixtures/wiki-a-primeira-noite-de-um-homem.json', import.meta.url), 'utf8')).texto

test('a página de verdade: nenhuma linha com marcação; as vozes adicionais das 4 colunas lidas', () => {
  const r = interpretarWikitexto(REAL)
  const sujas = r.linhas.filter((l) => /=|^\*/.test(`${l.original} ${l.personagem || ''}`) || l.dubladores.some((d) => /=|^\*/.test(d.nome)))
  assert.deepEqual(sujas.map((l) => l.original), [])
  assert.ok(r.linhas.some((l) => l.original === 'Dustin Hoffman'))
  for (const nome of ['Carlos Marques', 'Leonel Abrantes', 'Alex Wendel', 'Thelma Lúcia']) assert.ok(r.adicionais.includes(nome), nome)
})

test('semSecao: tira o título e o corpo até o próximo título do mesmo nível ou maior', () => {
  const texto = '== Elenco ==\na\n=== Vozes Adicionais ===\nb\n==== Sub ====\nc\n=== Outra ===\nd'
  assert.equal(semSecao(texto, ['Vozes Adicionais']), '== Elenco ==\na\n=== Outra ===\nd')
  assert.equal(semSecao(texto, ['Nada']), texto)
})
