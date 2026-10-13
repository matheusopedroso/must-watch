/* Importação da Dublagem Wiki: quem é qual ator do elenco e se a página é a da obra (utils/correspondenciaWiki.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { atorDaLinha, avaliarPagina, mesmoNomeDeAtor, mesmoPersonagem, ordenarCandidatas, tituloDaPagina } from '@/utils/correspondenciaWiki'

test('mesmoNomeDeAtor: inicial do meio, sobrenome junto; só o primeiro nome não basta', () => {
  assert.equal(mesmoNomeDeAtor('Richard Castellano', 'Richard S. Castellano'), true)
  assert.equal(mesmoNomeDeAtor('Robert De Niro', 'Robert DeNiro'), true)
  assert.equal(mesmoNomeDeAtor('Talía Shire', 'Talia Shire'), true)
  assert.equal(mesmoNomeDeAtor('Talia Shire', 'Talia Rose Coppola'), false)
  assert.equal(mesmoNomeDeAtor('Cher', 'Cher Lloyd'), false)
  assert.equal(mesmoNomeDeAtor('', 'Al Pacino'), false)
})

test('mesmoPersonagem: um dentro do outro com 2+ palavras', () => {
  assert.equal(mesmoPersonagem('Vito Corleone', 'Don Vito Corleone'), true)
  assert.equal(mesmoPersonagem('Policial', 'Policial 2'), false)
  assert.equal(mesmoPersonagem('Kay Adams', 'Kay Adams-Corleone'), true)
})

test('atorDaLinha: nome, outro nome da célula, nome escrito diferente e por último o personagem', () => {
  const elenco = [
    { id: 1, nome: 'Marlon Brando', personagem: 'Don Vito Corleone' },
    { id: 2, nome: 'Richard S. Castellano', personagem: 'Clemenza' },
    { id: 3, nome: 'Al Lettieri', personagem: 'Sollozzo' },
    { id: 4, nome: 'Danny Elfman', personagem: 'Jack Skellington (singing voice)' },
  ]
  assert.equal(atorDaLinha({ original: 'Marlon Brando', personagem: 'Vito' }, elenco).id, 1)
  assert.equal(atorDaLinha({ original: 'Richard Castellano', personagem: 'Peter Clemenza' }, elenco).id, 2)
  assert.equal(atorDaLinha({ original: 'Chris Sarandon', originais: ['Chris Sarandon', 'Danny Elfman'], personagem: 'Jack' }, elenco).id, 4)
  assert.equal(atorDaLinha({ original: 'Outro Ator', personagem: 'Vito Corleone' }, elenco).id, 1)
  assert.equal(atorDaLinha({ original: 'Ninguém', personagem: 'Garçom' }, elenco), null)
})

test('tituloDaPagina e ordenarCandidatas: o título igual vem antes da continuação', () => {
  assert.deepEqual(tituloDaPagina('O Rei Leão (2019)'), { base: 'o rei leao', ano: '2019' })
  assert.deepEqual(tituloDaPagina('Heroes (série)'), { base: 'heroes', ano: null })
  const busca = [{ titulo: 'O Poderoso Chefão: Parte II' }, { titulo: 'Trilogia O Poderoso Chefão' }, { titulo: 'O Poderoso Chefão (filme)' }]
  assert.deepEqual(ordenarCandidatas(busca, ['O Poderoso Chefão', 'The Godfather']).map((c) => c.titulo),
    ['O Poderoso Chefão (filme)', 'O Poderoso Chefão: Parte II', 'Trilogia O Poderoso Chefão'])
})

test('avaliarPagina: a continuação com elenco em comum não serve; título e ano dão certeza', () => {
  const parteUm = { titulos: ['O Poderoso Chefão', 'The Godfather'], ano: '1972' }
  // a página da Parte II tem Al Pacino, Diane Keaton, Talia Shire, Robert Duvall…
  const parteDois = avaliarPagina({ titulo: 'O Poderoso Chefão: Parte II', tituloOriginal: 'The Godfather Part II', ano: '1974', casados: 6 }, parteUm)
  assert.equal(parteDois.contradiz, true)
  assert.equal(parteDois.confiavel, false)
  const certa = avaliarPagina({ titulo: 'O Poderoso Chefão', tituloOriginal: 'The Godfather', ano: '1972', casados: 4 }, parteUm)
  assert.deepEqual([certa.confiavel, certa.certeza, certa.pontos], [true, true, 13])
  // remake: mesmo título, outro ano e ninguém do elenco
  assert.equal(avaliarPagina({ titulo: 'O Rei Leão', ano: '1994', casados: 0 }, { titulos: ['O Rei Leão'], ano: '2019' }).confiavel, false)
  // ano no título da página vale como o do infobox
  assert.equal(avaliarPagina({ titulo: 'O Rei Leão (2019)', casados: 1 }, { titulos: ['O Rei Leão'], ano: '2019' }).certeza, true)
  // sem ano de um dos lados: segue a regra do elenco
  assert.equal(avaliarPagina({ titulo: 'Outra', casados: 3 }, { titulos: ['Uma'] }).confiavel, true)
  assert.equal(avaliarPagina({ titulo: 'Outra', casados: 2 }, { titulos: ['Uma'] }).confiavel, false)
})
