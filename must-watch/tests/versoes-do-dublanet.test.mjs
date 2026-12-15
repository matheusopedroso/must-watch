/*
 * As versões do DubLanet numa obra que já tem dublagem (utils/versoesDoDublanet.js): a mesma dublagem com outro
 * nome de estúdio não vira versão nova, e o ator que já tem voz na versão não ganha uma segunda nela.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { semDivergenciasNaVersao, versaoAlvoNaObra } from '@/utils/versoesDoDublanet'

const FICHA = { versoes: [{ id: 'v1', estudio: 'Tecniart' }, { id: 'v2', estudio: 'Drei Marc' }] }
const d = (nome, versoes) => ({ id: null, nome, versoes })
const linha = (id, existentes, dubladores, situacao) => ({ ator: { id }, existentes, dubladores, novos: dubladores.filter((x) => !existentes.some((e) => e.nome === x.nome)), situacao })

test('o estúdio casa: a versão do tópico é a gravada', () => {
  const r = versaoAlvoNaObra([], FICHA, { versoes: [{ id: 'v1', estudio: 'Drei Marc' }] })
  assert.equal(r.alvo, 'v2')
})

test('outro nome de estúdio, as mesmas vozes: é a versão gravada (não uma 3ª)', () => {
  const linhas = [
    linha(1, [d('Malta Júnior', ['v1']), d('Ricardo Rossatto', ['v2'])], [d('Malta Júnior')], 'igual'),
    linha(2, [d('Philippe Maia', ['v1'])], [d('Philippe Maia')], 'igual'),
    linha(3, [d('Izabel Lira', ['v1']), d('Evie Saide', ['v2'])], [d('Izabel Lira')], 'igual'),
    linha(4, [d('Martha Cohen', ['v1', 'v2'])], [d('Martha Cohen')], 'igual'),
  ]
  const r = versaoAlvoNaObra(linhas, FICHA, { versoes: [{ id: 'v1', estudio: 'VSI Civisa', midia: 'TV' }] })
  assert.equal(r.alvo, 'v1')
  assert.equal(r.ficha.versoes[0].estudio, 'Tecniart')
  assert.equal(r.ficha.versoes[0].midia, 'TV')
})

test('outro estúdio e outras vozes: versão nova', () => {
  const linhas = [
    linha(1, [d('Malta Júnior', ['v1'])], [d('Fulano')], 'soma'),
    linha(2, [d('Philippe Maia', ['v1'])], [d('Beltrano')], 'soma'),
    linha(3, [d('Izabel Lira', ['v1'])], [d('Sicrana')], 'soma'),
  ]
  const r = versaoAlvoNaObra(linhas, FICHA, { versoes: [{ id: 'v1', estudio: 'VSI Civisa' }] })
  assert.equal(r.alvo, null)
  assert.equal(r.ficha.versoes[0].estudio, 'VSI Civisa')
  // sem versão alvo, as linhas ficam todas
  assert.equal(semDivergenciasNaVersao(linhas, r.alvo, FICHA).length, 3)
})

test('na versão gravada, o ator que já tem voz nela não ganha outra (divergência); quem não tem, ganha', () => {
  const seguras = [
    linha(1, [d('Marcus Jardym', ['v1', 'v2'])], [d('Alexandre Moreno')], 'soma'), // já tem voz na v1: divergência
    linha(2, [d('Newton da Matta', ['v2'])], [d('Ricardo Schnetzer')], 'soma'), // só na v2: a voz da v1 entra
    linha(3, [], [d('Novo Nome')], 'novo'),
    linha(4, [d('Élida', ['v1'])], [d('Élida')], 'igual'),
  ]
  assert.deepEqual(semDivergenciasNaVersao(seguras, 'v1', FICHA).map((l) => l.ator.id), [2, 3, 4])
})
