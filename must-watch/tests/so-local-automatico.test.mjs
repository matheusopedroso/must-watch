/*
 * "Só LOCAL" automático na prévia da importação (18/12/2026): a linha sem ator no elenco do TMDB cujo nome
 * parece de pessoa (2+ nomes) já vem como ator só do Must Watch; "Locução", "Título", "Narrador"… não.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { pareceNomeDePessoa } from '@/utils/pessoaLocal'

test('nome e sobrenome: sim', () => {
  for (const nome of ['Takaaki Ishibashi', 'Omar Epps', 'Mary-Kate Olsen', "Conan O'Brien", 'Gael García Bernal', 'Ludwig van Beethoven', 'J. K. Simmons'])
    assert.equal(pareceNomeDePessoa(nome), true, nome)
})

test('uma palavra só, locução, título, narração e papéis genéricos: não', () => {
  for (const nome of ['Título', 'Locução', 'Locutor', 'Locução do Trailer', 'Narrador', 'Narração Final', 'Títulos e Letreiros',
    'Vozes Adicionais', 'Outras Vozes', 'Insertos', 'Coro Infantil', 'Canções', 'Repórter de TV', 'Policial 2', 'Homem no Bar',
    'Cantor', '', '  ', 'Garoto #1', 'Apresentador do Jogo', 'Voz do Rádio', 'Letreiros'])
    assert.equal(pareceNomeDePessoa(nome), false, nome)
})
