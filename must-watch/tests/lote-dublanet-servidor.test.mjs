// O Lote do DubLanet no servidor (functions/loteDublanet.js): as buscas no TMDB e a amostra, com o TMDB de mentira
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { resolverTopicos, amostraDoLote, emParalelo } = require('../functions/loteDublanet.js')

const INDICE = [[43616, 'Fuga Mortal (The Mongoose) - 2026', 32], [41001, 'Psicose (1998) - 1ª Dublagem', 32], [50, 'Nada Disso', 32], [60, 'Kim Possible', 33]]
const TMDB = {
  'filme|Fuga Mortal': [{ id: 1, title: 'Fuga Mortal', original_title: 'The Mongoose', release_date: '2026-02-01', popularity: 30 }],
  'filme|Kim Possible': [{ id: 7, title: 'Kim Possible', original_title: 'Kim Possible', release_date: '2019-02-15', genre_ids: [10751] }],
  'serie|Kim Possible': [{ id: 8, name: 'Kim Possible', original_name: 'Kim Possible', first_air_date: '2002-06-07', genre_ids: [16] }],
}

test('cada tópico vira uma decisão; a versão nem vai ao TMDB e a 2ª busca só acontece se a 1ª não bastou', async () => {
  const pedidos = []
  const tmdbBusca = async (tipo, consulta) => { pedidos.push(`${tipo}|${consulta}`); return TMDB[`${tipo}|${consulta}`] || [] }
  let andou = 0
  const r = await resolverTopicos(INDICE, { tmdbBusca, concorrencia: 2, aoAndar: (n) => { andou = n } })
  assert.equal(andou, 4)
  assert.deepEqual(r.map((d) => d.balde ?? d.obra.chave), ['filme:1', 'versao', 'sem-candidato', 'serie:8'])
  assert.ok(!pedidos.some((p) => p.includes('Psicose')))
  // "Fuga Mortal" deu a volta: "The Mongoose" não foi procurado
  assert.ok(!pedidos.includes('filme|The Mongoose'))
})

test('a fatia simulada confere a volta no índice inteiro', async () => {
  const tmdbBusca = async (tipo, consulta) => TMDB[`${tipo}|${consulta}`] || []
  const [so] = await resolverTopicos([INDICE[3]], { tmdbBusca, indice: [...INDICE, [61, 'Kim Possible - 2019', 32]] })
  // com o tópico do filme de 2019 no índice, o desenho (série) ainda volta para o tópico 60
  assert.equal(so.obra.chave, 'serie:8')
})

test('a amostra pula a ficha lenta e só para depois de 3 falhas seguidas do DubLanet', async () => {
  const fora = Object.assign(new Error('fora'), { code: 'dublanet-fora' })
  const lentas = new Set(['filme:2', 'filme:4', 'filme:5', 'filme:6'])
  const ctx = { midiaDaObra: async (chave) => { if (lentas.has(chave)) throw fora; throw new Error('TMDB 404') } }
  const obras = [1, 2, 3, 4, 5, 6, 7].map((n) => ({ chave: `filme:${n}` }))
  const r = await amostraDoLote(ctx, obras, { max: 5 })
  assert.deepEqual(r.map((a) => a.status), ['erro', 'dublanet-fora', 'erro', 'dublanet-fora', 'dublanet-fora', 'dublanet-fora'])
  // a ficha lenta não conta na amostra: o max vale para as que foram lidas
  const r2 = await amostraDoLote(ctx, obras, { max: 2 })
  assert.deepEqual(r2.map((a) => a.status), ['erro', 'dublanet-fora', 'erro'])
})

test('emParalelo mantém a ordem', async () => {
  assert.deepEqual(await emParalelo([3, 1, 2], 2, async (n) => { await new Promise((r) => setTimeout(r, n)); return n * 10 }), [30, 10, 20])
})

// ---- fase 2: o gravador (gravarPlano) e a trava de custo, com um banco de mentira ----
const { gravarPlano, travaDeCusto } = require('../functions/loteDublanet.js')
function bancoDeMentira(docs = {}) {
  const lotes = []
  const lidos = []
  const doc = (path) => ({ path, id: path.split('/').pop(), get: async () => { lidos.push(path); return snap(path) } })
  const snap = (path) => ({ exists: path in docs, data: () => docs[path], ref: { path } })
  return {
    lotes, lidos,
    doc,
    getAll: async (...refs) => { lidos.push(...refs.map((r) => r.path)); return refs.map((r) => snap(r.path)) },
    batch: () => {
      const ops = []
      return { set: (ref, valor, op) => ops.push(['set', ref.path, valor, op]), update: (ref, valor) => ops.push(['update', ref.path, valor]), commit: async () => { lotes.push(ops) } }
    },
  }
}
const APAGAR = { apagar: true }
const FV = { delete: () => APAGAR }
// nomes de pessoa de verdade: a trava naoEhNomeDePessoa barra números e letras soltas
const NOMES = ['Ana', 'Bruno', 'Carla', 'Diego', 'Elisa', 'Fábio', 'Gabriela', 'Hugo']
const SOBRENOMES = 'Silva Souza Costa Lima Rocha Alves Dias Melo Pinto Ramos Nunes Barros Freitas Moura Teixeira Cardoso Campos Monteiro Viana Pires Reis Duarte Farias Lopes Mendes Castro Rezende Brito Sales Vieira Fonseca Prado'.split(' ')
const PLANO = (n = 1) => ({
  chave: 'serie:4376', status: 'completado',
  paraGravar: {
    obra: { tipo: 'serie', id: 4376, titulo: 'JAG: Ases Invencíveis', ano: '1995', poster: null },
    mais: { revisao: 'automatica' },
    estudiosNovos: ['Herbert Richers'],
    conferido: {
      ficha: null, fonte: { nome: 'DubLanet', url: 'https://x/t9666' },
      entradas: Array.from({ length: n }, (_, i) => ({ ator: { id: 1000 + i, nome: `Ator ${NOMES[i % 8]}`, personagem: `Personagem ${NOMES[i % 8]}` }, lista: [{ id: 2000 + i, nome: `${NOMES[i % 8]} ${SOBRENOMES[Math.floor(i / 8) % 32]}`, estudio: 'Herbert Richers' }], anteriores: [] })),
    },
  },
})

test('o gravador grava a obra nova por último, cria o estúdio novo e não renomeia quem já existe', async () => {
  const db = bancoDeMentira({ 'dubladores/2000': { nome: 'Nome Antigo' } })
  const r = await gravarPlano(db, FV, PLANO(2), { partesDe: () => 0, agora: 1 })
  const ops = db.lotes.flat()
  assert.equal(r.gravadas, ops.length)
  assert.equal(ops.at(-1)[1], 'dublagens/serie:4376')
  assert.equal(ops.at(-1)[2].revisao.status, 'automatica')
  assert.deepEqual(ops[0].slice(0, 2), ['set', 'estudios/herbert-richers'])
  assert.equal(ops[0][2].criadoPor, 'lote-dublanet')
  // o dublador que já existia só ganha a obra; o novo ganha o nome
  assert.deepEqual(Object.keys(ops.find((o) => o[1] === 'dubladores/2000')[2]), ['obras'])
  assert.equal(ops.find((o) => o[1] === 'dubladores/2001')[2].nome, 'Bruno Silva')
  for (const o of ops) assert.deepEqual(o[3], { merge: true })
})

test('o gravador divide uma obra grande em lotes de até 400 e não grava por cima de obra que ganhou vozes', async () => {
  const db = bancoDeMentira()
  const r = await gravarPlano(db, FV, PLANO(250), { partesDe: () => 0 })
  assert.ok(db.lotes.length >= 2)
  for (const l of db.lotes) assert.ok(l.length <= 400)
  assert.equal(db.lotes.flat().length, r.gravadas)
  assert.equal(db.lotes.at(-1).at(-1)[1], 'dublagens/serie:4376')
  const ja = bancoDeMentira({ 'dublagens/serie:4376': { atores: { 1000: { lista: [{ id: 9, nome: 'Wendel Bezerra' }] } } } })
  assert.deepEqual(await gravarPlano(ja, FV, PLANO(1), { partesDe: () => 0 }), { gravadas: 0, motivo: 'a obra já tem vozes' })
  assert.equal(ja.lotes.length, 0)
  // sem o registro de partes, o gravador lê (o Admin SDK passa por cima das regras)
  const semPartes = bancoDeMentira()
  await gravarPlano(semPartes, FV, PLANO(1))
  assert.ok(semPartes.lidos.includes('indices/partesDosDubladores'))
})

test('a trava de custo: o freio ligado ou a conta do mês a partir de R$ 30 param o lote', async () => {
  const inicio = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1, 8)).toISOString()
  assert.equal(await travaDeCusto(bancoDeMentira({})), null)
  assert.match(await travaDeCusto(bancoDeMentira({ 'admin/freio': { ativo: true, motivo: 'teste' } })), /freio/)
  assert.match(await travaDeCusto(bancoDeMentira({ 'admin/freio': { ultimo: { custo: 31.5, inicio } } })), /R\$ 31\.50/)
  assert.equal(await travaDeCusto(bancoDeMentira({ 'admin/freio': { ultimo: { custo: 12, inicio } } })), null)
  // o aviso do mês passado não conta (nem o do mesmo mês de outro ano)
  assert.equal(await travaDeCusto(bancoDeMentira({ 'admin/freio': { ultimo: { custo: 99, inicio: '2020-01-01T08:00:00Z' } } })), null)
  const mesmoMesOutroAno = inicio.replace(/^\d{4}/, (a) => String(Number(a) - 1))
  assert.equal(await travaDeCusto(bancoDeMentira({ 'admin/freio': { ultimo: { custo: 99, inicio: mesmoMesOutroAno } } })), null)
  // outra moeda: não compara com reais, para e pede para conferir
  assert.match(await travaDeCusto(bancoDeMentira({ 'admin/freio': { ultimo: { custo: 5, moeda: 'USD', inicio } } })), /USD/)
  assert.equal(await travaDeCusto(bancoDeMentira({ 'admin/freio': { ultimo: { custo: 5, moeda: 'BRL', inicio } } })), null)
})

test('o aviso da rodada: só com obra importada, com os nomes, as vozes e a fila, e sempre a mesma tag', () => {
  const { mensagemDaRodada } = require('../functions/loteDublanet.js')
  assert.equal(mensagemDaRodada([]), null)
  const uma = mensagemDaRodada([{ titulo: 'Chame a Parteira', vozes: 201 }], { naFila: 16180 })
  assert.equal(uma.titulo, 'Lote do DubLanet: 1 obra importada')
  assert.equal(uma.corpo, 'Chame a Parteira · 201 vozes no app · 16.180 na fila')
  assert.equal(uma.tag, 'lote-dublanet')
  assert.equal(uma.link, '/admin/auditoria?aba=conferir&fonte=dublanet')
  const duas = mensagemDaRodada([{ titulo: 'JAG', vozes: 1 }, { titulo: 'Murdoch', vozes: 0 }])
  assert.equal(duas.corpo, 'JAG e Murdoch · 1 voz no app · 0 na fila')
  const muitas = mensagemDaRodada([{ titulo: 'A', vozes: 10 }, { titulo: 'B', vozes: 20 }, { titulo: 'C', vozes: 30 }, { titulo: 'D', vozes: 40 }], { naFila: 5 })
  assert.equal(muitas.titulo, 'Lote do DubLanet: 4 obras importadas')
  assert.equal(muitas.corpo, 'A, B e mais 2 · 100 vozes no app · 5 na fila')
})

test('um item da fila (o motor da rodada e do manual): importa e sai; fórum fora vai para o fim; não cabe = fica e para', async () => {
  const { processarItemDaFila } = require('../functions/loteDublanet.js')
  const g = require('../functions/gerado/dublagem.cjs')
  const db = { doc: () => ({ get: async () => ({ data: () => ({}) }) }) }
  const novo = () => g.lerFila({ fila: 'f1.10 f2.11 s3.v' }, '2026-12-16')
  const plano = (status, caminhos = ['dublagens/filme:1', 'dubladores/9']) => async () => ({ chave: 'filme:1', titulo: 'Um', status, vozes: 4, caminhos, paraGravar: {} })
  const gravar = async () => ({ gravadas: 2 })

  let estado = novo()
  let r = await processarItemDaFila({}, db, {}, estado, estado.fila[0], { partesDe: () => 1, orcamento: 5000, deps: { planoDaObra: plano('completado'), gravarPlano: gravar } })
  assert.equal(r.feita.status, 'completado')
  assert.ok(r.gasto > 0)
  assert.deepEqual(estado.fila.map((f) => f.curta), ['f2', 's3'])

  estado = novo()
  const fora = async () => { throw Object.assign(new Error('fora'), { code: 'dublanet-fora' }) }
  r = await processarItemDaFila({}, db, {}, estado, estado.fila[0], { orcamento: 5000, deps: { planoDaObra: fora } })
  assert.equal(r.forumFora, true)
  assert.equal(r.feita, null)
  assert.deepEqual(estado.fila.map((f) => f.curta), ['f2', 's3', 'f1'])

  estado = novo()
  r = await processarItemDaFila({}, db, {}, estado, estado.fila[0], { orcamento: 3, deps: { planoDaObra: plano('completado') } })
  assert.match(r.parou, /não cabe/)
  assert.equal(r.feita, null)
  assert.equal(estado.fila.length, 3)

  // as versões: o resultado de importarVersoes, com as versões no item feito
  estado = novo()
  const versoes = async () => ({ status: 'completado', titulo: 'Três', vozes: 9, gravacoes: 40, versoes: [{ tid: 5, status: 'completado', vozes: 9 }] })
  r = await processarItemDaFila({}, db, {}, estado, estado.fila[2], { orcamento: 5000, deps: { importarVersoes: versoes } })
  assert.equal(r.feita.status, 'completado')
  assert.equal(r.feita.versoes.length, 1)
  assert.equal(r.gasto, 40)
  assert.deepEqual(estado.fila.map((f) => f.curta), ['f1', 'f2'])
})

test('gravarPlano com completar: confere a base (a obra não mudou) em vez de recusar a obra com vozes', async () => {
  const { gravarPlano } = require('../functions/loteDublanet.js')
  const db = { doc: (c) => ({ path: c, get: async () => ({ data: () => ({ alteradaEm: 9, atores: { 1: { lista: [{ id: 5, nome: 'X' }] } } }) }) }) }
  const plano = { status: 'completado', paraGravar: { base: 8 } }
  assert.equal((await gravarPlano(db, {}, plano, { completar: true })).motivo, 'a obra mudou depois do plano')
})

test('linhaDaFeita: a obra de versões que deu erro (versoes: true, do item) não derruba o log da rodada', () => {
  const { linhaDaFeita } = require('../functions/loteDublanet.js')
  const erro = { chave: 'serie:1', curta: 's1', versoes: true, status: 'erro', motivo: 'falhou o TMDB' }
  assert.equal(linhaDaFeita(erro), 'serie:1 (versões): erro · falhou o TMDB')
  const ok = { chave: 'filme:2', titulo: 'Psicose', versoes: [{ tid: 41001, status: 'completado', vozes: 5 }, { tid: 9, status: 'sem-voz', motivo: 'nada novo' }], status: 'completado', vozes: 5, gravacoes: 12 }
  assert.equal(linhaDaFeita(ok), 'filme:2 Psicose (versões): completado (5 vozes, ~12 gravações) · 41001 completado 5 | 9 sem-voz (nada novo)')
  assert.equal(linhaDaFeita({ chave: 'filme:3', titulo: 'X', status: 'sem-dublanet' }), 'filme:3 X: sem-dublanet')
})
