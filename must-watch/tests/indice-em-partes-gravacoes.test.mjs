/*
 * Índice do dublador em partes — passo 2, as gravações (plano claude/plano-indice-dublador-em-partes.md).
 * A garantia principal: SEM ninguém dividido (partes = 0, o caso de hoje) toda gravação sai IDÊNTICA à de antes.
 * Depois: com um dublador dividido, cada entrada vai para a parte onde mora, e os gatilhos dos estúdios chegam
 * ao mesmo resumo — em qualquer ordem — sem tirar ninguém do estúdio na divisão (a lição de 23/11/2026).
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import {
  rotearGravacoesDoDublador, caminhoDaEntrada, agruparPorDocumento, partesDoRegistro, partesDosDocs, parteDaObra,
  juntarPartes, partesPara, entradaParaGravar,
} from '@/utils/indiceCompacto'
import { montarGravacoesDublagem } from '@/utils/gravacoesDublagem'
import { rotearParaAsPartes, esquecerRegistroDePartes } from '@/services/firebase/indiceDoDublador'

const require = createRequire(import.meta.url)
const vinculos = require('../functions/vinculos.js')
const { criarLeitor } = require('../functions/bordaServidor.js')

const APAGAR = { __apagar: true }
const nenhum = () => 0

/* uma importação de verdade: 2 atores, 3 dubladores (um sai da lista), com vozes adicionais */
function gravacoesDeExemplo() {
  return montarGravacoesDublagem('filme:603', [
    { ator: { id: 6384, nome: 'Keanu Reeves', personagem: 'Neo' }, lista: [{ id: 1, nome: 'Mauro Ramos', foto: '/m.jpg', estudio: 'Delart' }], anteriores: [{ id: 2, nome: 'Outro' }] },
    { ator: { id: 2975, nome: 'Laurence Fishburne', personagem: 'Morpheus' }, lista: [{ id: 3, nome: 'Márcio Simões', estudio: 'Delart' }], anteriores: [] },
  ], { tipo: 'filme', id: 603, titulo: 'Matrix', ano: '1999', poster: '/p.jpg' }, {
    vozesAdicionais: [{ id: 1, nome: 'Mauro Ramos' }], vozesAntes: [],
  }, { apagar: () => APAGAR, agora: 10 }).gravacoes
}

test('ninguém dividido: as gravações saem idênticas (mesmos itens, mesma ordem)', () => {
  const antes = gravacoesDeExemplo()
  const depois = rotearGravacoesDoDublador(antes, nenhum, 99)
  assert.equal(depois.length, antes.length)
  antes.forEach((item, i) => assert.equal(depois[i], item)) // o mesmo objeto: nada foi copiado nem mexido
  // registro vazio ou ausente dá o mesmo
  assert.deepEqual(rotearGravacoesDoDublador(antes, partesDoRegistro(null)), antes)
  assert.deepEqual(rotearGravacoesDoDublador(antes, partesDoRegistro({ dubladores: {} })), antes)
})

test('dividido: as obras vão para a parte certa; o principal fica com o resto; nada de mapa vazio', () => {
  const antes = gravacoesDeExemplo()
  const partesDe = (id) => (id === '1' ? 3 : 0)
  const depois = rotearGravacoesDoDublador(antes, partesDe, 99)
  const principal = depois.find(([c]) => c === 'dubladores/1')
  assert.ok(principal, 'o principal continua (nome, foto, vozes adicionais)')
  assert.equal(principal[1].obras, undefined)
  assert.equal(principal[1].nome, 'Mauro Ramos')
  assert.ok(principal[1].vozesAdicionais['filme:603'])
  const partes = depois.filter(([c]) => c.startsWith('dubladores/1/partes/'))
  assert.equal(partes.length, 1)
  const [caminho, valor] = partes[0]
  assert.equal(caminho, `dubladores/1/partes/${parteDaObra('filme:603|6384', 3)}`)
  assert.deepEqual(Object.keys(valor).sort(), ['atualizadoEm', 'obras']) // o que as regras da parte aceitam
  assert.equal(valor.atualizadoEm, 99)
  const original = antes.find(([c]) => c === 'dubladores/1')[1].obras['filme:603|6384']
  assert.equal(valor.obras['filme:603|6384'], original)
  // quem não é dividido sai como veio
  assert.equal(depois.find(([c]) => c === 'dubladores/3')[1], antes.find(([c]) => c === 'dubladores/3')[1])
  assert.equal(depois.find(([c]) => c === 'dubladores/2')[1], antes.find(([c]) => c === 'dubladores/2')[1])
})

test('dividido: "apagar" vai para a parte da entrada; principal sem nada além das obras não é gravado; extras seguem', () => {
  const gravacoes = [
    ['dubladores/7', { obras: { 'filme:1|10': APAGAR, 'filme:2|20': { titulo: 'B' }, 'serie:3|30': APAGAR } }, { opcao: 1 }],
    ['dublagens/filme:1', { atores: {} }],
  ]
  const depois = rotearGravacoesDoDublador(gravacoes, () => 4, 5)
  assert.equal(depois.some(([c]) => c === 'dubladores/7'), false)
  const juntas = {}
  for (const [c, v, extra] of depois.filter(([c]) => c.startsWith('dubladores/7/partes/'))) {
    assert.deepEqual(extra, { opcao: 1 })
    for (const [k, e] of Object.entries(v.obras)) {
      assert.equal(c, caminhoDaEntrada('7', k, 4))
      juntas[k] = e
    }
    assert.ok(Object.keys(v.obras).length > 0)
  }
  assert.deepEqual(juntas, gravacoes[0][1].obras)
  assert.equal(depois.at(-1), gravacoes[1])
})

test('caminhoDaEntrada, agruparPorDocumento, partesDoRegistro e partesDosDocs', () => {
  assert.equal(caminhoDaEntrada('1', 'filme:1|2', 0), 'dubladores/1')
  assert.equal(caminhoDaEntrada('1', 'filme:1|2', undefined), 'dubladores/1')
  assert.equal(caminhoDaEntrada('1', 'filme:1|2', 2), `dubladores/1/partes/${parteDaObra('filme:1|2', 2)}`)
  const itens = [{ chaveIndice: 'a' }, { chaveIndice: 'b' }, { chaveIndice: 'c' }]
  assert.deepEqual([...agruparPorDocumento('1', itens, 0)], [['dubladores/1', itens]])
  const grupos = agruparPorDocumento('1', itens, 3)
  assert.equal([...grupos.values()].flat().length, 3)
  for (const [c, lista] of grupos) for (const it of lista) assert.equal(c, caminhoDaEntrada('1', it.chaveIndice, 3))
  const reg = partesDoRegistro({ dubladores: { 9: 2, 8: 'lixo', 7: 999 } })
  assert.deepEqual([reg('9'), reg(9), reg('8'), reg('7'), reg('1')], [2, 2, 0, 0, 0])
  const docs = [{ id: '1', data: () => ({ partes: 2 }) }, { id: '2', data: () => ({}) }]
  assert.deepEqual([partesDosDocs(docs)('1'), partesDosDocs(docs)('2')], [2, 0])
})

test('app: rotearParaAsPartes lê o registro 1 vez (guardado) e só quando há índice de dublador', async () => {
  esquecerRegistroDePartes()
  let leituras = 0
  const contexto = {
    db: {},
    firestore: {
      doc: (_db, ...p) => p.join('/'),
      getDoc: async (caminho) => { leituras++; assert.equal(caminho, 'indices/partesDosDubladores'); return { exists: () => true, data: () => ({ dubladores: { 1: 2 } }) } },
    },
  }
  const semDublador = [['dublagens/filme:1', { a: 1 }]]
  assert.equal(await rotearParaAsPartes(contexto, semDublador), semDublador)
  assert.equal(leituras, 0)
  const r1 = await rotearParaAsPartes(contexto, [['dubladores/1', { obras: { 'filme:1|2': { t: 1 } } }]])
  assert.match(r1[0][0], /^dubladores\/1\/partes\/[01]$/)
  await rotearParaAsPartes(contexto, [['dubladores/1', { nome: 'X' }]])
  assert.equal(leituras, 1) // guardado por 5 min
  esquecerRegistroDePartes()
  await rotearParaAsPartes(contexto, [['dubladores/1', { nome: 'X' }]])
  assert.equal(leituras, 2)
  esquecerRegistroDePartes()
})

/* ---------- servidor: as gravações por campo, com um BulkWriter de mentira ---------- */
function bancoDeMentira() {
  const feitas = []
  const ref = (caminho) => ({ path: caminho, collection: (c) => ({ doc: (id) => ref(`${caminho}/${c}/${id}`) }) })
  const db = {
    doc: (c) => ref(c),
    collection: (c) => ({ doc: (id) => ref(`${c}/${id}`) }),
    bulkWriter: () => ({
      update: (r, ...pares) => { feitas.push(['update', r.path, pares.map(String)]); return Promise.resolve() },
      set: (r, v, o) => { feitas.push(['set', r.path, v, o]); return Promise.resolve() },
      flush: async () => {},
      close: async () => {},
    }),
  }
  return { db, feitas }
}

test('servidor: limparOrfaos, correções de estúdio, personagens e reparo — iguais sem partes, na parte quando dividido', async () => {
  const { limparOrfaos } = require('../functions/indices.js')
  const { gravarCorrecoes } = require('../functions/estudiosVersoes.js')
  const { gravarPersonagens } = require('../functions/personagensDublados.js')
  const { gravarReparo } = require('../functions/repararIndice.js')
  const orfaos = [{ dubladorId: '1', chaveIndice: 'filme:1|2' }, { dubladorId: '1', chaveIndice: 'serie:5|6' }]
  const correcoes = [{ dubladorId: '1', chaveIndice: 'filme:1|2', estudio: 'Delart', estudios: null }]
  const personagens = [{ dubladorId: '1', chaveIndice: 'filme:1|2', personagem: 'Neo' }]
  const reparo = { prontas: [{ dubladorId: '1', chaveIndice: 'filme:9|8', nome: 'M', entrada: { chave: 'filme:9', tipo: 'filme', id: 9, atorId: 8, titulo: 'T' } }], apagaveis: [{ dubladorId: '1', chaveIndice: 'filme:1|2' }] }

  const rodar = async (partesDe) => {
    const { db, feitas } = bancoDeMentira()
    await limparOrfaos(db, orfaos, partesDe)
    await gravarCorrecoes(db, correcoes, partesDe)
    await gravarPersonagens(db, personagens, partesDe)
    await gravarReparo(db, reparo, partesDe)
    return feitas
  }
  const semPartes = await rodar(undefined) // o padrão: como sempre
  assert.deepEqual(await rodar(() => 0), semPartes)
  assert.ok(semPartes.every(([, caminho]) => caminho === 'dubladores/1'), 'sem partes, tudo no principal')
  assert.equal(semPartes.filter(([op]) => op === 'update').length, 4) // 1 por dublador em cada passo (2 órfãos juntos)

  const divididas = await rodar(() => 3)
  for (const [op, caminho, valor] of divididas) {
    // o principal só recebe o perfil (o nome do reparo), nunca obras
    if (caminho === 'dubladores/1') { assert.equal(op, 'set'); assert.deepEqual(valor, { nome: 'M' }); continue }
    assert.match(caminho, /^dubladores\/1\/partes\/[0-2]$/, `${op} ${caminho} deveria ir para uma parte`)
    if (op === 'set') assert.deepEqual(Object.keys(valor).sort(), ['atualizadoEm', 'obras'])
  }
  // cada entrada na parte onde mora
  const daEntrada = (ci) => caminhoDaEntrada('1', ci, 3)
  assert.ok(divididas.some(([op, c]) => op === 'set' && c === daEntrada('filme:9|8')))
  assert.ok(divididas.some(([op, c, pares]) => op === 'update' && c === daEntrada('serie:5|6') && pares.join().includes('serie:5|6')))
})

test('servidor: a compactação de domingo não mexe em quem é dividido', () => {
  const { planoDeCompactacao } = require('../functions/compactarIndices.js')
  const gordo = { obras: { 'filme:1|2': { chave: 'filme:1', tipo: 'filme', id: 1, atorId: 2, titulo: 'T', poster: '', atorFoto: null } } }
  const doc = (id, dados) => ({ id, ref: { path: `dubladores/${id}` }, data: () => dados })
  assert.equal(planoDeCompactacao([doc('1', gordo)]).length, 1)
  assert.equal(planoDeCompactacao([doc('1', { ...gordo, partes: 2 })]).length, 0)
})

/* ---------- os gatilhos dos estúdios ---------- */
// o resumo dos estúdios em memória, aplicando as gravações parciais como o set com merge faz
function aplicarNoResumo(resumo, lista) {
  for (const r of vinculos.mudancasDosEstudios(lista, APAGAR, 1).values()) {
    const chave = `${r.slug}/${r.parte}`
    const atual = resumo.get(chave) || { obras: {}, dubladores: {}, pares: {} }
    for (const campo of ['obras', 'dubladores', 'pares']) {
      for (const [k, v] of Object.entries(r.dados[campo] || {})) {
        if (v === APAGAR) delete atual[campo][k]
        else atual[campo][k] = v
      }
    }
    resumo.set(chave, atual)
  }
  return resumo
}
const paresDoResumo = (resumo) => Object.fromEntries([...resumo.values()].flatMap((p) => Object.entries(p.pares)).sort())

const entrada = (chave, atorId, estudio, titulo = chave) => entradaParaGravar({ chave, tipo: chave.split(':')[0], id: Number(chave.split(':')[1]), atorId, atorNome: `Ator ${atorId}`, titulo, estudio, personagem: `P${atorId}`, atualizadoEm: 1 }, () => APAGAR)
function indiceGrande(n) {
  const obras = {}
  for (let i = 1; i <= n; i++) obras[`filme:${i}|${i + 1000}`] = entrada(`filme:${i}`, i + 1000, i % 3 ? 'Delart' : 'Herbert Richers')
  return { nome: 'Mauro Ramos', foto: '/m.jpg', obras }
}

test('gatilho do principal: sem partes, igual a antes; na divisão (obras saem do principal) não apaga nada', () => {
  const antes = indiceGrande(40)
  const depois = { ...antes, obras: { ...antes.obras, 'filme:999|5': entrada('filme:999', 5, 'Delart') } }
  assert.deepEqual(vinculos.alteracoesDoPrincipal('1', antes, depois, null), vinculos.alteracoes('1', antes, depois))
  const dividido = { nome: antes.nome, foto: antes.foto, partes: 2 }
  assert.deepEqual(vinculos.alteracoesDoPrincipal('1', antes, dividido, null), [])
  assert.equal(vinculos.precisaDasPartes(antes, dividido), false) // o perfil não mudou: nem lê as partes
  // apagar o dividido: quem tira os vínculos é o gatilho das partes (apagadas no mesmo lote)
  assert.deepEqual(vinculos.alteracoesDoPrincipal('1', dividido, null, null), [])
})

test('gatilho do principal dividido: nome ou foto mudando regrava os vínculos com as obras das partes', () => {
  const { obras } = indiceGrande(10)
  const antes = { nome: 'Mauro Ramos', foto: '/m.jpg', partes: 2 }
  const depois = { ...antes, foto: '/nova.jpg' }
  assert.equal(vinculos.precisaDasPartes(antes, depois), true)
  assert.deepEqual(vinculos.alteracoesDoPrincipal('1', antes, depois, null), [])
  const lista = vinculos.alteracoesDoPrincipal('1', antes, depois, obras)
  assert.equal(lista.length, 10)
  assert.ok(lista.every((x) => x.novo.dubladorFoto === '/nova.jpg' && x.velho.dubladorFoto === '/m.jpg'))
  assert.equal(vinculos.precisaDasPartes({ ...antes, partes: 0 }, { ...depois, partes: 0 }), false)
})

test('a divisão chega ao MESMO resumo dos estúdios, em qualquer ordem dos gatilhos', () => {
  const original = indiceGrande(60)
  const n = partesPara(1847)
  const partes = Array.from({ length: n }, () => ({ obras: {} }))
  for (const [k, v] of Object.entries(original.obras)) partes[parteDaObra(k, n)].obras[k] = v
  const principalDepois = { nome: original.nome, foto: original.foto, partes: n }
  // o resumo de hoje (o dublador inteiro no principal)
  const hoje = aplicarNoResumo(new Map(), vinculos.alteracoes('1', null, original))
  const esperado = paresDoResumo(hoje)
  assert.equal(Object.keys(esperado).length, 60)

  const gatilhoPrincipal = () => vinculos.alteracoesDoPrincipal('1', original, principalDepois, null)
  const gatilhosDasPartes = partes.map((p) => () => vinculos.alteracoesDaParte('1', principalDepois, null, p))
  for (const ordem of [[gatilhoPrincipal, ...gatilhosDasPartes], [...gatilhosDasPartes].reverse().concat(gatilhoPrincipal)]) {
    const resumo = new Map([...hoje].map(([k, v]) => [k, structuredClone(v)]))
    for (const g of ordem) aplicarNoResumo(resumo, g())
    assert.deepEqual(paresDoResumo(resumo), esperado)
  }
  // e o índice juntado é o mesmo
  assert.deepEqual(juntarPartes(principalDepois, partes).obras, original.obras)
})

test('gatilho da parte: entrada nova, entrada que sai e a troca de estúdio chegam ao resumo', () => {
  const perfil = { nome: 'Mauro Ramos', foto: '/m.jpg', partes: 2 }
  const antes = { obras: { 'filme:1|2': entrada('filme:1', 2, 'Delart'), 'filme:3|4': entrada('filme:3', 4, 'Delart') } }
  const depois = { obras: { 'filme:1|2': entrada('filme:1', 2, 'Herbert Richers'), 'filme:5|6': entrada('filme:5', 6, 'Delart') } }
  const resumo = aplicarNoResumo(new Map(), vinculos.alteracoesDaParte('1', perfil, null, antes))
  aplicarNoResumo(resumo, vinculos.alteracoesDaParte('1', perfil, antes, depois))
  const pares = paresDoResumo(resumo)
  assert.deepEqual(Object.keys(pares).sort(), ['filme:1|2|1', 'filme:5|6|1'])
  const delart = [...resumo].filter(([k]) => k.startsWith('delart/')).flatMap(([, p]) => Object.keys(p.pares))
  assert.deepEqual(delart, ['filme:5|6|1'])
  // a parte apagada (excluir o dublador) tira tudo, mesmo sem o principal
  aplicarNoResumo(resumo, vinculos.alteracoesDaParte('1', {}, depois, null))
  assert.deepEqual(paresDoResumo(resumo), {})
  // o perfil vem do principal: a parte nunca traz "obras" do principal junto
  const comObras = vinculos.alteracoesDaParte('1', { ...perfil, obras: { 'filme:9|9': entrada('filme:9', 9, 'Delart') } }, null, antes)
  assert.equal(comObras.length, 2)
})

/* ---------- a leitura: a borda guardada antes da divisão ---------- */
test('prévia: a borda com menos partes que o principal declara vai ao banco', async () => {
  const resposta = (documents) => ({ ok: true, status: 200, headers: { get: (h) => (h.toLowerCase() === 'x-borda' ? '1' : null) }, json: async () => ({ documents }) })
  let banco = 0
  const db = {
    collection: () => ({ doc: () => ({ collection: () => ({ get: async () => { banco++; return { docs: [{ data: () => ({ obras: { a: 1 } }) }, { data: () => ({ obras: { b: 2 } }) }] } } }) }) }),
  }
  const vazia = criarLeitor(db, { buscar: async () => resposta([]) })
  assert.equal((await vazia.partesDoDublador('123', 2)).length, 2)
  assert.equal(banco, 1)
  const cheia = criarLeitor(db, { buscar: async () => resposta([{ fields: { obras: { mapValue: { fields: {} } } } }, { fields: { obras: { mapValue: { fields: {} } } } }]) })
  assert.equal((await cheia.partesDoDublador('123', 2)).length, 2)
  assert.equal(banco, 1) // veio da borda
})

test('regras: o principal dividido não aceita obras (o registro velho falha alto)', () => {
  const regras = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8')
  assert.match(regras, /request\.resource\.data\.get\('partes', 0\) == 0 \|\| request\.resource\.data\.get\('obras', \{\}\)\.size\(\) == 0/)
})
