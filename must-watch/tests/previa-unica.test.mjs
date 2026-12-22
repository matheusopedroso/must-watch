/*
 * Prévia única das fontes (22/12/2026): os grupos por ator (utils/previaUnica.js) e a gravação por fonte
 * (utils/gravarPorFonte.js). Design: docs/superpowers/specs/2026-12-22-previa-unica-design.md
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { acaoDaLinha, agruparLinhas, marcarPadrao, pendenciasUnicas, secoesDaPrevia } from '@/utils/previaUnica'

const voz = (nome) => ({ id: null, nome })
const linha = (fonteId, id, extra = {}) => ({
  id: `${fonteId}:${id}`, fonteId, situacao: 'novo', marcada: true, ator: { id: 10, nome: 'Ator' },
  linha: { original: 'Ator', personagem: 'Tai' }, dubladores: [voz('Fulano')], novos: [voz('Fulano')], existentes: [], ...extra,
})

test('prévia única: as fontes concordando viram um grupo, marcado só na da wiki', () => {
  const linhas = marcarPadrao([linha('dublanet', 0), linha('wiki', 0)])
  const [g] = agruparLinhas(linhas)
  assert.equal(g.concorda, true)
  assert.equal(g.diverge, false)
  assert.deepEqual(g.fontes, ['wiki', 'dublanet'])
  assert.equal(g.principal.fonteId, 'wiki')
  assert.deepEqual(linhas.map((l) => [l.fonteId, l.marcada]), [['dublanet', false], ['wiki', true]])
})

test('prévia única: as fontes divergindo — a da wiki marcada; se uma já está cadastrada, nenhuma', () => {
  const outra = { dubladores: [voz('Beltrano')], novos: [voz('Beltrano')] }
  const linhas = marcarPadrao([linha('wiki', 0), linha('dublanet', 0, outra)])
  const [g] = agruparLinhas(linhas)
  assert.equal(g.diverge, true)
  assert.deepEqual(linhas.map((l) => l.marcada), [true, false])
  const comIgual = marcarPadrao([linha('wiki', 0), linha('dublanet', 0, { ...outra, situacao: 'igual', marcada: false })])
  assert.deepEqual(comIgual.map((l) => l.marcada), [false, false])
})

test('prévia única: uma fonte só fica como veio; a ação de cada linha', () => {
  const linhas = marcarPadrao([linha('wiki', 0, { marcada: false }), linha('wiki', 1, { ator: { id: 11 } })])
  assert.deepEqual(linhas.map((l) => l.marcada), [false, true])
  assert.equal(acaoDaLinha(linha('wiki', 0)), 'entra')
  assert.equal(acaoDaLinha(linha('wiki', 0, { situacao: 'soma', existentes: [voz('X')] })), 'outra-voz')
  assert.equal(acaoDaLinha(linha('wiki', 0, { situacao: 'soma', novos: [], existentes: [voz('Fulano')] })), 'completa')
  assert.equal(acaoDaLinha(linha('wiki', 0, { situacao: 'igual' })), 'igual')
  assert.equal(acaoDaLinha(linha('wiki', 0, { situacao: 'sem-ator', ator: null })), 'sem-ator')
})

test('prévia única: a mesma linha sem ator nas duas fontes é uma pendência só, e um grupo só', () => {
  const sem = { situacao: 'sem-ator', ator: null, marcada: false, linha: { original: 'Kittisak', personagem: 'Bo' } }
  const linhas = [linha('dublanet', 2, sem), linha('wiki', 2, sem)]
  assert.equal(agruparLinhas(linhas).length, 1)
  const unicas = pendenciasUnicas(linhas)
  assert.equal(unicas.length, 1)
  assert.equal(unicas[0].fonteId, 'wiki')
})

test('prévia única: as seções — muda, sem ator e sem mudança', () => {
  const linhas = marcarPadrao([
    linha('wiki', 0),
    linha('wiki', 1, { ator: { id: 11 }, situacao: 'igual', marcada: false }),
    linha('wiki', 2, { ator: null, situacao: 'sem-ator', marcada: false, linha: { original: 'Y', personagem: 'Z' } }),
  ])
  const s = secoesDaPrevia(agruparLinhas(linhas))
  assert.deepEqual([s.muda.length, s.semAtor.length, s.iguais.length], [1, 1, 1])
})
