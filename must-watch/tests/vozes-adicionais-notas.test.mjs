/*
 * Vozes adicionais com a nota dos episódios (21/12/2026): "Alexandre Apolinário (ep. 1-2, 7-9)" era gravado com o
 * parêntese no NOME (e virava uma pessoa nova); no texto simples ainda era cortado na vírgula de dentro do parêntese.
 * Agora o nome sai limpo e a nota vai à parte (voz.nota).
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { lerVozAdicional, nomesDasOutrasVozes, vozesDasOutrasVozes } from '@/utils/outrasVozes'
import { interpretarTextoSimples } from '@/services/dublagemWiki/textoSimples'
import { interpretarWikitexto } from '@/services/dublagemWiki/interpretar'
import { legendaDaVoz, limparVoz, juntarVozes } from '@/utils/vozesAdicionais'

test('uma voz: o nome limpo e a nota dos episódios à parte', () => {
  assert.deepEqual(lerVozAdicional('Alexandre Apolinário (ep. 1-2, 7-9)'), { nome: 'Alexandre Apolinário', nota: 'ep. 1-2, 7-9' })
  assert.deepEqual(lerVozAdicional('Bianca Alencar'), { nome: 'Bianca Alencar', nota: null })
  assert.deepEqual(lerVozAdicional(' Carol Ruis  (ep. 1-7, 9, 12). '), { nome: 'Carol Ruis', nota: 'ep. 1-7, 9, 12' })
})

test('a lista: a vírgula e o "e" de dentro do parêntese não cortam', () => {
  const valor = 'Alexandre Apolinário (ep. 1-2, 7-9), Amazyles de Almeida (ep. 10 e 11); Bianca Alencar e Bruno Camargo (ep. 7, 8, 10), entre outros.'
  assert.deepEqual(vozesDasOutrasVozes(valor), [
    { nome: 'Alexandre Apolinário', nota: 'ep. 1-2, 7-9' },
    { nome: 'Amazyles de Almeida', nota: 'ep. 10 e 11' },
    { nome: 'Bianca Alencar', nota: null },
    { nome: 'Bruno Camargo', nota: 'ep. 7, 8, 10' },
  ])
  assert.deepEqual(nomesDasOutrasVozes(valor), ['Alexandre Apolinário', 'Amazyles de Almeida', 'Bianca Alencar', 'Bruno Camargo'])
})

test('texto simples e wiki: nomes limpos em adicionais, as notas em notasAdicionais', () => {
  const t = interpretarTextoSimples('Elenco:\nAtor Um - Personagem: Fulano de Tal\nVozes adicionais: Alexandre Apolinário (ep. 1-2, 7-9), Bianca Alencar (ep. 7)')
  assert.deepEqual(t.adicionais, ['Alexandre Apolinário', 'Bianca Alencar'])
  assert.deepEqual(t.notasAdicionais, { 'alexandre apolinário': 'ep. 1-2, 7-9', 'bianca alencar': 'ep. 7' })
  const w = interpretarWikitexto('== Elenco ==\n{| class="article-table"\n!Personagem\n!Ator original\n!Dublador\n|-\n|X\n|[[Ator Um]]\n|[[Fulano de Tal]]\n|}\n=== Vozes Adicionais ===\n*[[Alexandre Apolinário]] (ep. 1-2, 7-9)\n*[[Gaby Milani]]\n')
  assert.deepEqual(w.adicionais, ['Alexandre Apolinário', 'Gaby Milani'])
  assert.deepEqual(w.notasAdicionais, { 'alexandre apolinário': 'ep. 1-2, 7-9' })
})

test('a voz gravada guarda a nota; juntar fica com a nota nova (ou a antiga, se a nova não tem)', () => {
  assert.equal(limparVoz({ nome: 'Carol Ruis', nota: 'ep. 1-7, 9, 12' }).nota, 'ep. 1-7, 9, 12')
  assert.equal(limparVoz({ nome: 'Carol Ruis' }).nota, null)
  const [v] = juntarVozes([{ nome: 'Carol Ruis', nota: 'ep. 1' }], [{ nome: 'Carol Ruis' }])
  assert.equal(v.nota, 'ep. 1')
  const [w] = juntarVozes([{ nome: 'Carol Ruis', nota: 'ep. 1' }], [{ nome: 'Carol Ruis', nota: 'ep. 1-7' }])
  assert.equal(w.nota, 'ep. 1-7')
})

test('na aba: os episódios embaixo do nome', () => {
  assert.equal(legendaDaVoz({ estudio: 'Delart', nota: 'ep. 1-2, 7-9' }), 'Delart · ep. 1-2, 7-9')
  assert.equal(legendaDaVoz({ nota: 'ep. 7' }), 'Vozes adicionais · ep. 7')
  assert.equal(legendaDaVoz({ estudio: 'Delart' }), 'Delart')
})

test('"Nome - Papel, Papel": o papel vai para a nota e a vírgula dele não vira outra pessoa', () => {
  assert.deepEqual(vozesDasOutrasVozes('Paulo Porto - Paciente, Motorista, Homem 1; Renato Soares - Homem 2 (ep. 3)'), [
    { nome: 'Paulo Porto', nota: 'Paciente, Motorista, Homem 1' },
    { nome: 'Renato Soares', nota: 'Homem 2; ep. 3' },
  ])
})
