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

test('prévia única: o tópico do DubLanet escolhido sozinho usa as opções da prévia e traz o texto', async () => {
  const { criarMotorDeImportacao } = await import('@/utils/motorDeImportacao')
  const io = { buscarAtores: async () => [], origemDaPessoa: async () => null, desativadas: () => ({}), apelidos: () => ({}), dubladoresDoApp: async () => [] }
  const motor = criarMotorDeImportacao(io)
  const midia = { chave: 'serie:1', tipo: 'serie', id: 1, titulo: 'Digimon', elenco: [], temporadas: [] }
  const topico = { tid: 9, titulo: 'Digimon', anoBate: true }
  const lidas = { topicos: [topico], paraLer: [topico], fichas: new Map([[9, { ficha: 'Tokomon (Tokomon): Miriam Ficher\n', titulo: 'Digimon', respostas: [] }]]) }
  const comPersonagem = await motor.escolherTopicoDaObra(midia, lidas, () => [], () => null)
  assert.equal(comPersonagem.texto, 'Tokomon (Tokomon): Miriam Ficher\n')
  assert.equal(comPersonagem.resultado.linhas[0].ator?.soPersonagem, true)
  const doEditor = await motor.escolherTopicoDaObra(midia, lidas, () => [], () => null, { soPersonagem: false })
  assert.equal(doEditor.resultado.linhas[0].situacao, 'sem-ator')
})

test('prévia única: cada fonte grava com a ficha dela, e a obra guarda o crédito da wiki', async () => {
  const { entradasPorFonte, fonteDaObra } = await import('@/utils/gravarPorFonte')
  const { entradasDaImportacao } = await import('@/utils/listaImportacao')
  const dub = (nome) => ({ id: null, local: null, nome, foto: null, estudio: null, temporadas: [], versoes: [] })
  const sel = (fonteId, atorId, nome) => ({ fonteId, marcada: true, situacao: 'novo', ator: { id: atorId, nome: 'A' }, linha: { original: 'A', personagem: 'P' }, dubladores: [dub(nome)], novos: [dub(nome)], existentes: [] })
  const fontes = [
    { id: 'wiki', fonte: { nome: 'Dublagem Wiki', url: 'w' }, resultado: { ficha: { versoes: [{ id: 'v1', estudio: 'Delart' }] } } },
    { id: 'dublanet', fonte: { nome: 'DubLanet', url: 'd' }, resultado: { ficha: { versoes: [{ id: 'v1', estudio: 'Herbert Richers' }] } } },
  ]
  const r = entradasPorFonte([sel('wiki', 1, 'Fulano'), sel('dublanet', 2, 'Beltrano')], fontes, null, null, {}, entradasDaImportacao)
  const estudios = r.ficha.versoes.map((v) => v.estudio).sort()
  assert.deepEqual(estudios, ['Delart', 'Herbert Richers'])
  const idDe = (nome) => r.ficha.versoes.find((v) => v.estudio === nome).id
  assert.deepEqual(r.entradas.find((e) => e.ator.id === 1).lista[0].versoes, [idDe('Delart')])
  assert.deepEqual(r.entradas.find((e) => e.ator.id === 2).lista[0].versoes, [idDe('Herbert Richers')])
  assert.equal(fonteDaObra([sel('dublanet', 2, 'B')], fontes).nome, 'DubLanet')
  assert.equal(fonteDaObra([sel('dublanet', 2, 'B'), sel('wiki', 1, 'F')], fontes).nome, 'Dublagem Wiki')
})
