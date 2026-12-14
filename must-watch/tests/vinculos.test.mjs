import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const {
  limparNomeEstudio, slugEstudio, idVinculo, nomesEstudios,
  vinculoDe, vinculosDoDublador, mesmoNoResumo,
  alteracoes, mudancasDosEstudios, resumosCompletos, dividirResumo, parteDe, estudiosDe,
} = require('../functions/vinculos.js')
import { lerResumoEstudio } from '../src/utils/resumoEstudio.js'

const entrada = (extra = {}) => ({
  chave: 'filme:603', tipo: 'filme', id: 603, titulo: 'Matrix', poster: '/p.jpg', ano: '1999',
  atorId: 6384, atorNome: 'Keanu Reeves', atorFoto: '/k.jpg', personagem: 'Neo',
  dubladorFoto: '/d.jpg', estudio: 'Delart - RJ', estudios: null, temporadas: [],
  origem: 'wiki', atualizadoEm: 1000, ...extra,
})
const dublador = (obras, extra = {}) => ({ nome: 'Guilherme Briggs', obras, ...extra })

test('limparNomeEstudio tira UF, wikilinks e descarta lixo', () => {
  assert.equal(limparNomeEstudio('Delart - RJ'), 'Delart')
  assert.equal(limparNomeEstudio('[[Álamo|Estúdio Álamo]]'), 'Álamo')
  assert.equal(limparNomeEstudio('São Paulo'), null)
  assert.equal(limparNomeEstudio('?'), null)
  assert.equal(limparNomeEstudio(''), null)
})

test('slugEstudio e idVinculo', () => {
  assert.equal(slugEstudio('Álamo Dublagem'), 'alamo-dublagem')
  assert.equal(idVinculo('filme:603|6384', '123'), 'filme:603|6384|123')
  assert.ok(!idVinculo('a/b|1', 'mw-x').includes('/'))
})

test('nomesEstudios junta principal e por temporada sem repetir', () => {
  const nomes = nomesEstudios({ estudio: 'Delart - RJ', estudios: [{ nome: 'Delart' }, 'Som de Vera Cruz', { nome: 'SP' }] })
  assert.deepEqual(nomes, ['Delart', 'Som de Vera Cruz'])
})

test('vinculoDe monta o documento e ignora entrada inválida', () => {
  const v = vinculoDe('123', dublador({}), 'filme:603|6384', entrada())
  assert.equal(v.obraChave, 'filme:603')
  assert.equal(v.dubladorId, '123')
  assert.equal(v.dubladorNome, 'Guilherme Briggs')
  assert.equal(v.atorId, 6384)
  assert.equal(v.estudio, 'Delart')
  assert.deepEqual(v.estudios, ['delart'])
  assert.equal(v.ano, '1999')
  assert.equal(vinculoDe('123', dublador({}), 'x', { titulo: 'sem chave' }), null)
  assert.equal(vinculoDe('123', dublador({}), 'x', null), null)
})

test('vinculoDe usa a foto do dublador quando a entrada não tem', () => {
  const v = vinculoDe('123', dublador({}, { foto: '/perfil.jpg' }), 'k', entrada({ dubladorFoto: null }))
  assert.equal(v.dubladorFoto, '/perfil.jpg')
})

test('vinculosDoDublador gera um por entrada válida', () => {
  const lista = vinculosDoDublador('123', dublador({
    'filme:603|6384': entrada(),
    'serie:1|2': entrada({ chave: 'serie:1', tipo: 'serie', atorId: 2 }),
    'quebrada|3': { titulo: 'sem chave' },
  }))
  assert.deepEqual(lista.map((v) => v.id), ['filme:603|6384|123', 'serie:1|2|123'])
  assert.equal(lista[1].dados.tipo, 'serie')
})

const ids = (lista) => lista.map((x) => x.id)
const paraOsEstudios = (lista) => lista.filter((x) => !mesmoNoResumo(x))

test('alteracoes: só o que mudou, o que saiu e o que entrou', () => {
  const antes = dublador({ a: entrada(), b: entrada({ chave: 'filme:2' }) })
  const depois = dublador({ a: entrada(), c: entrada({ chave: 'filme:3' }) })
  const lista = alteracoes('9', antes, depois)
  assert.deepEqual(ids(lista).sort(), ['b|9', 'c|9'])
  assert.equal(lista.find((x) => x.id === 'b|9').novo, null)
  assert.equal(lista.find((x) => x.id === 'c|9').velho, null)
})

test('alteracoes: nome ou foto do dublador mudou = todas as obras', () => {
  const obras = { a: entrada({ dubladorFoto: null }), b: entrada({ chave: 'filme:2', dubladorFoto: null }) }
  assert.equal(alteracoes('9', dublador(obras), dublador(obras, { nome: 'Outro' })).length, 2)
  assert.equal(alteracoes('9', dublador(obras), dublador(obras, { foto: '/n.jpg' })).length, 2)
  assert.equal(alteracoes('9', dublador(obras), dublador(obras)).length, 0)
})

test('mesmoNoResumo: trocar a imagem do personagem ou as temporadas não regrava o estúdio', () => {
  const antes = dublador({ a: entrada() })
  const imagem = alteracoes('9', antes, dublador({ a: entrada({ personagemImagem: 'https://x/y.webp' }) }))
  assert.equal(imagem.length, 1)
  assert.deepEqual(paraOsEstudios(imagem), [])
  const temporadas = alteracoes('9', antes, dublador({ a: entrada({ temporadas: [1, 2] }) }))
  assert.deepEqual(paraOsEstudios(temporadas), [])
})

test('mesmoNoResumo: o que aparece na página do estúdio continua regravando', () => {
  const antes = dublador({ a: entrada() })
  const muda = (extra, dub = {}) => paraOsEstudios(alteracoes('9', antes, dublador({ a: entrada(extra) }, dub))).length
  assert.equal(muda({ personagem: 'Thomas Anderson' }), 1)
  assert.equal(muda({ atorNome: 'Outro' }), 1)
  assert.equal(muda({ titulo: 'Matrix (1999)' }), 1)
  assert.equal(muda({ poster: '/novo.jpg' }), 1)
  assert.equal(muda({ estudio: 'Álamo' }), 1)
  assert.equal(muda({ dubladorFoto: '/outra.jpg' }), 1)
  assert.equal(muda({}, { nome: 'Outro Nome' }), 1)
  // entrou, saiu, ficou inválida: sempre
  assert.equal(paraOsEstudios(alteracoes('9', null, antes)).length, 1)
  assert.equal(paraOsEstudios(alteracoes('9', antes, null)).length, 1)
  assert.equal(paraOsEstudios(alteracoes('9', antes, dublador({ a: { titulo: 'sem chave' } }))).length, 1)
})

const APAGAR = Symbol('apagar')
const unica = (mapa) => { assert.equal(mapa.size, 1); return [...mapa.values()][0] }

test('mudancasDosEstudios: novo vínculo entra na parte do estúdio', () => {
  const lista = alteracoes('9', null, dublador({ a: entrada() }))
  assert.deepEqual(estudiosDe(lista), ['delart'])
  const r = unica(mudancasDosEstudios(lista, APAGAR, 1))
  assert.equal(r.slug, 'delart')
  assert.equal(r.parte, 0)
  assert.equal(r.dados.nome, 'Delart')
  assert.deepEqual(r.dados.obras['filme:603'], { tipo: 'filme', id: 603, titulo: 'Matrix', poster: '/p.jpg', ano: '1999' })
  assert.deepEqual(r.dados.dubladores['9'], { nome: 'Guilherme Briggs', foto: '/d.jpg' })
  assert.deepEqual(r.dados.pares['a|9'], { o: 'filme:603', d: '9', p: 'Neo', a: 'Keanu Reeves' })
})

test('mudancasDosEstudios: troca de estúdio tira do antigo e põe no novo', () => {
  const lista = alteracoes('9', dublador({ a: entrada() }), dublador({ a: entrada({ estudio: 'Álamo' }) }))
  const m = mudancasDosEstudios(lista, APAGAR, 1)
  assert.deepEqual(m.get('delart/0').dados, { versao: 2, atualizadoEm: 1, pares: { 'a|9': APAGAR } })
  assert.ok(m.get('alamo/0').dados.pares['a|9'])
})

test('mudancasDosEstudios: estúdio dividido usa a parte da obra', () => {
  const partes = 4
  const r = unica(mudancasDosEstudios(alteracoes('9', null, dublador({ a: entrada() })), APAGAR, 1, () => partes))
  assert.equal(r.parte, parteDe('filme:603', partes))
  assert.ok(r.parte >= 0 && r.parte < partes)
})

test('mudancasDosEstudios: exclusão só apaga o par (não envia mapas vazios)', () => {
  const r = unica(mudancasDosEstudios(alteracoes('9', dublador({ a: entrada() }), null), APAGAR, 1))
  assert.deepEqual(Object.keys(r.dados).sort(), ['atualizadoEm', 'pares', 'versao'])
})

const docsExemplo = () => [
  { id: '1', dados: dublador({ a: entrada(), b: entrada({ chave: 'serie:5', tipo: 'serie', id: 5, titulo: 'Lost', ano: '2004', atorId: 7, personagem: 'Jack' }) }) },
  { id: 'mw-ana', dados: { nome: 'Ana', obras: { c: entrada({ atorId: 8, personagem: 'Trinity', atorNome: 'Carrie-Anne Moss', dubladorFoto: null }) } } },
]

test('resumosCompletos + lerResumoEstudio montam a página do estúdio', () => {
  const pagina = lerResumoEstudio(dividirResumo(resumosCompletos(docsExemplo()).get('delart'), 1).partes)
  assert.equal(pagina.nome, 'Delart')
  assert.deepEqual(pagina.obras.map((o) => [o.chave, o.totalDubladores]), [['serie:5', 1], ['filme:603', 2]])
  assert.deepEqual(pagina.dubladores.map((d) => d.id || d.local), [1, 'mw-ana'])
  assert.deepEqual(pagina.dubladores[0].obras.sort(), ['filme:603', 'serie:5'])
  assert.deepEqual(pagina.dubladores[1].papeis['filme:603'], [{ atorNome: 'Carrie-Anne Moss', personagem: 'Trinity' }])
})

test('a foto do personagem fica no vínculo e escolhe os marcantes, mas não vai para os pares do resumo', () => {
  const v = vinculoDe('123', dublador({}), 'filme:603|6384', entrada({ personagemImagem: 'https://x/neo.webp' }))
  assert.equal(v.personagemImagem, 'https://x/neo.webp')
  const docs = [
    { id: '123', dados: dublador({
      'filme:603|6384': entrada({ personagemImagem: 'https://x/neo.webp' }),
      'filme:604|6384': entrada({ chave: 'filme:604', id: 604, titulo: 'Matrix Reloaded' }),
    }) },
    { id: '124', dados: dublador({ 'serie:5|1': entrada({ chave: 'serie:5', tipo: 'serie', id: 5, titulo: 'Outra', atorId: 1, atorNome: 'Fulano', personagem: 'Sem Foto' }) }, { nome: 'Outro' }) },
  ]
  const resumo = resumosCompletos(docs).get('delart')
  assert.ok(Object.values(resumo.pares).every((p) => !('i' in p)))
  const { partes } = dividirResumo(resumo, 1)
  assert.ok(!JSON.stringify(partes).includes('neo.webp')) // as partes não levam as fotos
  const { marcantesDoEstudio } = require('../functions/gerado/dublagem.cjs')
  // o Neo em 2 obras (Matrix e Matrix Reloaded) é marcante; em uma só, não seria
  assert.deepEqual(marcantesDoEstudio(resumo, resumo.fotos), [{ n: 'Neo', k: 'Neo', o: 'filme:603', q: 2, i: 'https://x/neo.webp' }])
})

test('dividirResumo: partes pequenas dão o mesmo resultado que uma só', () => {
  const resumo = resumosCompletos(docsExemplo()).get('delart')
  const umaSo = dividirResumo(resumo, 1)
  const divididas = dividirResumo(resumo, 1, 100) // alvo minúsculo força várias partes
  assert.equal(umaSo.principal.partes, 1)
  assert.ok(divididas.principal.partes > 1)
  assert.equal(divididas.partes.length, divididas.principal.partes)
  assert.deepEqual(lerResumoEstudio(divididas.partes), lerResumoEstudio(umaSo.partes))
  // cada obra fica numa parte só
  const onde = divididas.partes.flatMap((p, n) => Object.keys(p.obras).map((c) => [c, n]))
  assert.equal(new Set(onde.map(([c]) => c)).size, onde.length)
})

test('lerResumoEstudio ignora formato antigo e sobras sem vínculo', () => {
  assert.equal(lerResumoEstudio({ obras: [], dubladores: [] }), null)
  assert.equal(lerResumoEstudio([]), null)
  const pagina = lerResumoEstudio({
    versao: 2,
    obras: { 'filme:1': { tipo: 'filme', id: 1, titulo: 'A' }, 'filme:2': { tipo: 'filme', id: 2, titulo: 'Sobra' } },
    dubladores: { 3: { nome: 'X' }, 4: { nome: 'Sobra' } },
    pares: { p: { o: 'filme:1', d: '3' } },
  })
  assert.deepEqual(pagina.obras.map((o) => o.chave), ['filme:1'])
  assert.deepEqual(pagina.dubladores.map((d) => d.id), [3])
})

test('equipeDosEstudios: quem mais dirigiu e traduziu em cada estúdio, e o resumo leva', () => {
  const { equipeDosEstudios } = require('../functions/creditosFicha.js')
  const obra = (id, versoes) => ({ id, dados: { chave: id, ficha: { versoes } } })
  const equipe = equipeDosEstudios([
    obra('filme:1', [{ estudio: 'Delart - RJ', direcao: 'Manolo Rey', traducao: 'Ana Lima' }, { estudio: 'Unidub', direcao: 'Wendel Bezerra' }]),
    obra('filme:2', [{ estudio: 'Delart', direcao: 'MANOLO REY / Fulano' }]),
    obra('filme:3', [{ estudio: '?', direcao: 'Ninguém' }]),
  ])
  assert.deepEqual(equipe.get('delart'), { d: [['Manolo Rey', 2], ['Fulano', 1]], t: [['Ana Lima', 1]] })
  assert.deepEqual(equipe.get('unidub'), { d: [['Wendel Bezerra', 1]], t: [] })
  assert.equal(equipe.size, 2)
  const pagina = lerResumoEstudio({ versao: 2, obras: {}, dubladores: {}, pares: {}, equipe: equipe.get('delart') })
  assert.deepEqual(pagina.equipe.direcao, [{ nome: 'Manolo Rey', total: 2 }, { nome: 'Fulano', total: 1 }])
})

test('um campo com dois estúdios juntos ("Delart/Wan Marc") vale para os dois', () => {
  assert.deepEqual(nomesEstudios({ estudio: 'Delart/Wan Marc', estudios: ['Delart'] }), ['Delart', 'Wan Marc'])
  const v = vinculoDe('123', dublador({}), 'filme:603|6384', entrada({ estudio: 'Delart/Wan Marc' }))
  assert.deepEqual(v.estudios, ['delart', 'wan-marc'])
})

test('"Por identificar" não vira dublador de estúdio', () => {
  const docs = [{ id: 'mw-por-identificar', dados: dublador({ 'filme:603|6384': entrada() }, { nome: 'Por identificar' }) }]
  assert.equal(resumosCompletos(docs).size, 0)
})

test('a memória das partes dos estúdios: lê uma vez, vale 10 min, e não vale na janela da rotina de domingo', () => {
  const { criarMemoriaDasPartes } = require('../functions/vinculos.js')
  let t = Date.UTC(2026, 11, 14, 12, 0) // segunda, 09h em Brasília
  const m = criarMemoriaDasPartes({ agora: () => t })
  assert.deepEqual(m.faltam(['delart', 'herbert-richers']), ['delart', 'herbert-richers'])
  m.guardar('delart', 3, true)
  m.guardar('herbert-richers', undefined, false)
  assert.deepEqual(m.faltam(['delart', 'herbert-richers', 'alcateia']), ['alcateia'])
  assert.equal(m.partes('delart'), 3)
  assert.equal(m.partes('herbert-richers'), 1)
  assert.equal(m.existe('delart'), true)
  assert.equal(m.existe('herbert-richers'), false)
  assert.equal(m.existe('alcateia'), false)
  t += 9 * 60 * 1000
  assert.deepEqual(m.faltam(['delart']), [])
  t += 2 * 60 * 1000 // passou dos 10 min
  assert.deepEqual(m.faltam(['delart']), ['delart'])
  // domingo 13/12, 04h10 em Brasília: a rotina pode estar redividindo — sempre lê
  t = Date.UTC(2026, 11, 13, 7, 10)
  m.guardar('delart', 2, true)
  assert.deepEqual(m.faltam(['delart']), ['delart'])
  t = Date.UTC(2026, 11, 13, 9, 0) // domingo 06h: fora da janela
  m.guardar('delart', 2, true)
  assert.deepEqual(m.faltam(['delart']), [])
})

test('o estúdio: o admin confere a lista antes de cadastrar (sem ela, regravava cada estúdio de cada obra)', async () => {
  const { readFileSync } = await import('node:fs')
  const fonte = readFileSync(new URL('../src/stores/estudios.js', import.meta.url), 'utf8')
  const corpo = fonte.slice(fonte.indexOf('async function adicionar'), fonte.indexOf('const resumo ='))
  assert.ok(corpo.indexOf('await carregar()') > 0 && corpo.indexOf('await carregar()') < corpo.indexOf('salvarEstudio('), 'carregar antes de salvarEstudio')
})
