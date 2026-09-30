/*
 * Testes do parser da Dublagem Wiki e da limpeza de nomes de estúdio.
 * Cada caso veio de uma página real que já quebrou a importação.
 * Rodar: npm test
 *
 * Para cobrir um caso novo: salve o wikitexto da página em tests/fixtures/wiki/
 * (Editar → código-fonte na wiki) e escreva o que o parser deveria devolver.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { interpretarWikitexto, lerInfoboxObra } from '@/services/dublagemWiki'
import { limparNomeEstudio } from '@/services/firebase/estudios'

const pagina = (nome) => readFileSync(new URL(`./fixtures/wiki/${nome}.txt`, import.meta.url), 'utf8')

// "Nome@Estúdio" de cada dublador de um personagem, para comparar de uma vez
const vozes = (resultado, personagem) => {
  const linha = resultado.linhas.find((l) => l.personagem === personagem)
  assert.ok(linha, `personagem "${personagem}" não encontrado`)
  return linha.dubladores.map((d) => `${d.nome}@${d.estudio}`)
}

test('O Estranho Mundo de Jack: campos do infobox colados na mesma linha', () => {
  const r = interpretarWikitexto(pagina('o-estranho-mundo-de-jack'))
  // antes: "Megassom|direção_de_dublagem_1=Orlando Viggiani|...Orlando ViggianiNelson Machado"
  assert.deepEqual(r.estudios, ['Megassom', 'Double Sound', 'Delart'])
  assert.deepEqual(lerInfoboxObra(pagina('o-estranho-mundo-de-jack')), {
    tituloOriginal: 'The Nightmare Before Christmas',
    ano: '1993',
  })
})

test('O Estranho Mundo de Jack: estúdio de cada dublador pela coluna da tabela', () => {
  const r = interpretarWikitexto(pagina('o-estranho-mundo-de-jack'))
  assert.deepEqual(vozes(r, 'Behemoth'), ['Mário Vilela@Megassom', 'Luiz Brandão@Double Sound', 'Clécio Souto@Delart'])
  assert.deepEqual(vozes(r, 'Dr. Finklestein').slice(0, 1), ['Eleu Salvador@Megassom'])
})

test('infobox: casos estranhos viram só nomes de estúdio válidos', () => {
  const r = interpretarWikitexto(pagina('infobox-casos-estranhos'))
  // fora: "?-SP" (desconhecido), "RJ" (só o local), "a" (curto demais)
  assert.deepEqual(r.estudios, ['VTI', 'S&C', 'Sigma', 'Master Sound', 'Álamo', 'Delart'])
})

test('limparNomeEstudio: corrige o que já foi salvo sujo no banco', () => {
  const casos = [
    ['Megassom|direção_de_dublagem_1=Orlando Viggiani|adaptação_musical_1=Orlando ViggianiNelson Machado', 'Megassom'],
    ['[[Delart|Delart Rio]]', 'Delart'],
    ['[Master Sound', 'Master Sound'],
    ['VTI }}', 'VTI'],
    ['Álamo - SP', 'Álamo'],
    ['S&C', 'S&C'],
    ['?-SP', null],
    ['RJ', null],
    ['São Paulo', null],
    ['a', null],
    ['', null],
  ]
  for (const [entrada, esperado] of casos) {
    assert.equal(limparNomeEstudio(entrada), esperado, `limparNomeEstudio(${JSON.stringify(entrada)})`)
  }
})

// "Nome [observação]" de cada dublador de um personagem
const comNota = (resultado, personagem) => {
  const linha = resultado.linhas.find((l) => l.personagem === personagem)
  assert.ok(linha, `personagem "${personagem}" não encontrado`)
  return linha.dubladores.map((d) => (d.observacao ? `${d.nome} [${d.observacao}]` : d.nome))
}

test('O Senhor dos Anéis: dublador só da versão estendida vem com a observação', () => {
  const r = interpretarWikitexto(pagina('o-senhor-dos-aneis-o-retorno-do-rei'))
  assert.deepEqual(r.estudios, ['Marshmallow', 'Álamo'])
  assert.deepEqual(comNota(r, 'Frodo Bolseiro'), ['Vagner Fagundes'])
  assert.deepEqual(comNota(r, 'Legolas'), ['Alexandre Marconato', 'Sérgio Moreno [Versão Estendida]'])
  assert.deepEqual(comNota(r, 'Denethor'), ['Renato Master', 'Renato Márcio [Versão Estendida]'])
  assert.deepEqual(comNota(r, 'Saruman'), ['Jonas Mello [Versão Estendida]'])
  // "?" (dublador desconhecido) não vira pessoa
  assert.equal(r.linhas.find((l) => l.personagem === 'Boca de Sauron'), undefined)
})

test('O Estranho Mundo de Jack: "(canções)" vira observação do dublador', () => {
  const r = interpretarWikitexto(pagina('o-estranho-mundo-de-jack'))
  assert.deepEqual(comNota(r, 'Sally'), ['Marli Bortoletto', 'Sylvia Salustti', 'Elisa Villon [canções]', 'Nanná Tribuzy [canções]'])
})
