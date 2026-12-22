/*
 * "Só o personagem" (22/12/2026): a linha da wiki que só diz personagem → voz ("Tokomon: Miriam Ficher")
 * grava a voz no personagem, SEM ator — o personagem nunca vira uma pessoa (utils/pessoaLocal.js).
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ehIdDePersonagem, ehIdLocal, ehLinhaSoDePersonagem, idDePersonagem, personagemDaLinha } from '@/utils/pessoaLocal'
import { montarGravacoesDublagem } from '@/utils/gravacoesDublagem'
import { criarMotorDeImportacao } from '@/utils/motorDeImportacao'
import { dublagemParaApi } from '@/utils/dublagemParaApi'
import { dubladorParaApi } from '@/utils/dubladorParaApi'
import { nomeParaExibir } from '@/services/nomesLatinos'
import { resumoDaDublagem } from '@/utils/detalhesPessoa'
import { linhasSeguras } from '@/utils/correspondenciaWiki'
import { linhasSegurasDaVersao } from '@/utils/loteDublanet'

test('só o personagem: o id é do app, mas não é de pessoa', () => {
  const id = idDePersonagem('Tokomon')
  assert.equal(id, 'mw-personagem-tokomon')
  assert.equal(ehIdLocal(id), true)
  assert.equal(ehIdDePersonagem(id), true)
  assert.equal(ehIdDePersonagem('mw-tokomon'), false)
  assert.equal(ehIdDePersonagem(123), false)
  assert.deepEqual(personagemDaLinha({ original: 'Tokomon', personagem: 'Tokomon' }),
    { id, nome: '', personagem: 'Tokomon', foto: null, soNoApp: true, soPersonagem: true })
  assert.equal(nomeParaExibir(personagemDaLinha({ personagem: 'Tokomon' })), 'Tokomon')
})

test('só o personagem: quando a linha é só personagem → voz', () => {
  assert.equal(ehLinhaSoDePersonagem({ original: 'Tokomon', personagem: 'Tokomon' }), true)
  assert.equal(ehLinhaSoDePersonagem({ original: 'Taichi Yagami', personagem: 'Taichi  yagami' }), true) // parece pessoa, mas é o personagem
  assert.equal(ehLinhaSoDePersonagem({ original: '', personagem: 'Angemon' }), true)
  assert.equal(ehLinhaSoDePersonagem({ original: 'Hiroaki Hirata', personagem: 'Sanji' }), false) // tem ator
  assert.equal(ehLinhaSoDePersonagem({ original: 'Tokomon', personagem: '' }), false) // só o original: não dá para saber
  assert.equal(ehLinhaSoDePersonagem({ original: 'Locução', personagem: 'Locução' }), false) // crédito, não personagem
  assert.equal(ehLinhaSoDePersonagem({ original: '', personagem: 'Placas' }), false)
})

const obra = { tipo: 'serie', id: 1, titulo: 'Digimon', ano: '1999' }
const miriam = { id: null, local: 'mw-miriam-ficher', nome: 'Miriam Ficher', estudio: 'Herbert Richers', temporadas: [] }

test('só o personagem: grava sem nome de ator, nos índices sem ator e sem página de ator', () => {
  const tokomon = personagemDaLinha({ original: 'Tokomon', personagem: 'Tokomon' })
  const angemon = personagemDaLinha({ original: 'Angemon', personagem: 'Angemon' })
  const { gravacoes } = montarGravacoesDublagem('serie:1', [
    { ator: tokomon, lista: [miriam] },
    { ator: angemon, lista: [miriam] },
  ], obra, {}, { agora: 1 })
  const mapa = Object.fromEntries(gravacoes)
  const atores = mapa['dublagens/serie:1'].atores
  assert.deepEqual(Object.keys(atores).sort(), ['mw-personagem-angemon', 'mw-personagem-tokomon'])
  for (const a of Object.values(atores)) {
    assert.equal(a.soPersonagem, true)
    assert.equal('nome' in a, false) // o personagem nunca vira pessoa
  }
  assert.equal(atores['mw-personagem-tokomon'].personagem, 'Tokomon')
  // a Miriam: os dois personagens na página dela, sem nome de ator
  const obras = mapa['dubladores/mw-miriam-ficher'].obras
  assert.deepEqual(Object.values(obras).map((e) => e.personagem).sort(), ['Angemon', 'Tokomon'])
  assert.ok(Object.values(obras).every((e) => e.atorNome === ''))
  // nenhum ator dublado (não há página de ator)
  assert.equal(gravacoes.some(([c]) => c.startsWith('atoresDublados/')), false)
  // a página da Miriam: 2 personagens, 0 atores
  const resumo = resumoDaDublagem(Object.values(obras).map((e) => ({ ...e, chave: 'serie:1' })))
  assert.equal(resumo.atores, 0)
  assert.equal(resumo.personagens, 2)
})

const elenco = [{ id: 501, nome: 'Toshiko Fujita', personagem: 'Taichi Yagami' }]
const midiaDigimon = { chave: 'serie:1', tipo: 'serie', id: 1, titulo: 'Digimon', elenco, temporadas: [] }
const ioDeMentira = { buscarAtores: async () => [], origemDaPessoa: async () => null, desativadas: () => ({}), apelidos: () => ({}), dubladoresDoApp: async () => [] }

test('só o personagem: a escolha na prévia, e o ator falso antigo sai', async () => {
  const motor = criarMotorDeImportacao(ioDeMentira)
  const linha = { original: 'Tokomon', personagem: 'Tokomon', dubladores: [{ nome: 'Miriam Ficher' }] }
  // antes: o "Só LOCAL" gravou um ator falso "Tokomon" (mw-tokomon) com a voz
  const gravado = { 'mw-tokomon': [miriam] }
  const existentesDe = (id) => gravado[String(id)] || []
  const semAtor = { id: 0, linha, origem: 'wiki', situacao: 'sem-ator' }
  const r = await motor.escolherAtor(semAtor, 'personagem', midiaDigimon, existentesDe, () => null)
  assert.equal(r.ator.id, 'mw-personagem-tokomon')
  assert.equal(r.ator.nome, '')
  assert.equal(r.jeito, 'personagem')
  assert.deepEqual(r.substitui, ['mw-tokomon']) // a voz sai do ator falso
  assert.equal(r.situacao, 'soma')
  // o TMDB ganhou o ator: a voz do personagem passa para ele
  const doPersonagem = { 'mw-personagem-tokomon': [miriam] }
  const ator = { id: 777, nome: 'Fulana', personagem: 'Tokomon' }
  const r2 = await motor.escolherAtor(semAtor, ator, midiaDigimon, (id) => doPersonagem[String(id)] || [], () => null)
  assert.deepEqual(r2.substitui, ['mw-personagem-tokomon'])
})

test('só o personagem: a escolha lembrada volta como personagem, nunca como ator', async () => {
  const motor = criarMotorDeImportacao(ioDeMentira)
  const ficha = 'Tokomon: Miriam Ficher\n'
  const { idDaPendencia } = await import('@/utils/pendenciasDublagem')
  const lida = await motor.montarLinhas(ficha, midiaDigimon, () => [], { escolhas: {} })
  const linha = lida.linhas.find((l) => /tokomon/i.test(`${l.linha.original} ${l.linha.personagem}`))
  assert.ok(linha) // a ficha colada "Personagem: Voz" lê o personagem no original
  const escolhas = { [idDaPendencia(linha.linha)]: 'mw-personagem-tokomon' }
  const r = await motor.montarLinhas(ficha, midiaDigimon, () => [], { escolhas })
  const l = r.linhas.find((x) => x.id === linha.id)
  assert.equal(l.ator?.soPersonagem, true)
  assert.equal(l.ator?.nome, '')
  assert.equal(l.ator?.personagem, 'Tokomon')
})

test('só o personagem: na API, o papel sem ator', () => {
  const doc = {
    atores: {
      'mw-personagem-tokomon': { soPersonagem: true, local: true, personagem: 'Tokomon', lista: [{ local: 'mw-miriam-ficher', nome: 'Miriam Ficher', estudio: 'Herbert Richers', origem: 'wiki' }] },
      'mw-fulano': { local: true, nome: 'Fulano', lista: [{ local: 'mw-x', nome: 'X' }] },
    },
  }
  const api = dublagemParaApi(doc, { tipo: 'serie', id: 1 })
  assert.deepEqual(api.cast, [])
  assert.equal(api.characters.length, 1)
  assert.equal(api.characters[0].character, 'Tokomon')
  assert.equal(api.characters[0].dubbing[0].voice_actor.name, 'Miriam Ficher')
  const dublador = dubladorParaApi({ nome: 'Miriam Ficher' }, {
    id: 'mw-miriam-ficher',
    obras: { 'serie:1|mw-personagem-tokomon': { tipo: 'serie', id: 1, atorId: 'mw-personagem-tokomon', personagem: 'Tokomon' } },
  })
  assert.equal(dublador.works[0].actor, null)
  assert.equal(dublador.works[0].character, 'Tokomon')
})

test('só o personagem: a escolha antiga "Só LOCAL" (o ator falso) volta como personagem, e a voz sai do falso', async () => {
  const motor = criarMotorDeImportacao(ioDeMentira)
  const { idDaPendencia } = await import('@/utils/pendenciasDublagem')
  const ficha = 'Tokomon (Tokomon): Miriam Ficher\n'
  const gravado = { 'mw-tokomon': [miriam] }
  const existentesDe = (id) => gravado[String(id)] || []
  const escolhas = { [idDaPendencia({ original: 'Tokomon', personagem: 'Tokomon' })]: 'mw-tokomon' }
  const r = await motor.montarLinhas(ficha, midiaDigimon, existentesDe, { escolhas })
  const l = r.linhas[0]
  assert.equal(l.ator?.soPersonagem, true)
  assert.equal(l.ator?.id, 'mw-personagem-tokomon')
  assert.deepEqual(l.substitui, ['mw-tokomon'])
})

test('só o personagem: na ficha colada só com o nome à esquerda, a voz ainda migra quando o ator aparece', async () => {
  const motor = criarMotorDeImportacao(ioDeMentira)
  const linha = { original: 'Tokomon', personagem: null, dubladores: [{ nome: 'Miriam Ficher' }] }
  const doPersonagem = { 'mw-personagem-tokomon': [miriam] }
  const r = await motor.escolherAtor({ id: 0, linha, origem: 'ficha' }, { id: 777, nome: 'Fulana' }, midiaDigimon, (id) => doPersonagem[String(id)] || [], () => null)
  assert.deepEqual(r.substitui, ['mw-personagem-tokomon'])
})

test('só o personagem: automático no motor (prévia e lotes); o editor não recebe', async () => {
  const motor = criarMotorDeImportacao(ioDeMentira)
  const ficha = 'Tokomon (Tokomon): Miriam Ficher\nAngemon (Angemon): Miriam Ficher\n'
  const r = await motor.montarLinhas(ficha, midiaDigimon, () => [], {})
  assert.equal(r.linhas.length, 2)
  for (const l of r.linhas) {
    assert.equal(l.ator?.soPersonagem, true)
    assert.equal(l.personagemAutomatico, true)
    assert.equal(l.situacao, 'novo')
  }
  const doEditor = await motor.montarLinhas(ficha, midiaDigimon, () => [], { soPersonagem: false })
  assert.ok(doEditor.linhas.every((l) => l.situacao === 'sem-ator'))
})

test('só o personagem: o lote só grava com a página provada (ano ou atores pelo nome)', async () => {
  const motor = criarMotorDeImportacao(ioDeMentira)
  // só personagens: nem com o ano batendo (nenhum ator do elenco prova que a ficha é desta obra)
  const so = await motor.montarLinhas('Tokomon (Tokomon): Miriam Ficher\n', midiaDigimon, () => [], {})
  assert.equal(linhasSeguras(so, true).length, 0)
  assert.equal(linhasSegurasDaVersao(so, true).length, 0)
  // com um ator do elenco casado pelo nome na mesma ficha
  const r = await motor.montarLinhas('Toshiko Fujita (Taichi Yagami): Fulano de Tal\nTokomon (Tokomon): Miriam Ficher\n', midiaDigimon, () => [], {})
  assert.equal(linhasSeguras(r, false).length, 1) // sem o ano: só o casado pelo nome
  assert.equal(linhasSeguras(r, true).length, 2) // o ano bate: o personagem também
  assert.equal(linhasSegurasDaVersao(r, true).length, 2)
})
