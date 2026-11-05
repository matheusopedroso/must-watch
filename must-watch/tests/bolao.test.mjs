/* Bolão do Oscar: as regras (utils/bolao.js), o servidor (functions/bolao.js) e as regras do banco */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import {
  CODIGO_GRUPO, categoriasDoBolao, contarPalpites, fechamentoDoBolao, gerarCodigoGrupo, idDoIndicado, lerCodigoGrupo,
  limparNomeGrupo, limparPalpites, montarRanking, pesoDe, pontuar, situacaoDoBolao, tempoAteFechar, vencedoresDaEdicao,
} from '@/utils/bolao'

const require = createRequire(import.meta.url)
const em = (iso) => Date.parse(iso)

const EDICAO = {
  obras: [
    { chave: 'filme:1', titulo: 'Um' },
    { chave: 'filme:2', titulo: 'Dois' },
    { titulo: 'Sem TMDB' },
  ],
  categorias: [
    { chave: 'som', indicados: [{ o: 0, v: 1 }, { o: 2 }] },
    { chave: 'filme', indicados: [{ o: 0 }, { o: 1, v: 1 }] },
    { chave: 'ator', indicados: [{ o: 0, p: 'Fulano', v: 1 }, { o: 0, p: 'Beltrano' }, { o: 1, p: 'Ciclano' }] },
    { chave: 'direcao', indicados: [{ o: 0, p: 'Diretora' }, { o: 1, p: 'Diretor' }] }, // ainda sem vencedor
  ],
}

test('prazo: fecha na hora da cerimônia (Brasília); antes dos indicados, ainda não abriu', () => {
  assert.equal(fechamentoDoBolao(2027), em('2027-03-14T21:00:00-03:00'))
  assert.equal(fechamentoDoBolao(2031), null)
  assert.equal(situacaoDoBolao(2027, em('2026-11-03T12:00:00-03:00')), 'antes')
  assert.equal(situacaoDoBolao(2027, em('2027-01-21T09:00:00-03:00')), 'aberto')
  assert.equal(situacaoDoBolao(2027, em('2027-03-14T20:59:00-03:00')), 'aberto')
  assert.equal(situacaoDoBolao(2027, em('2027-03-14T21:00:00-03:00')), 'fechado')
  assert.equal(situacaoDoBolao(2031), null)
  assert.equal(tempoAteFechar(2027, em('2027-03-14T20:48:00-03:00')), 'faltam 12 min')
  assert.equal(tempoAteFechar(2027, em('2027-03-14T16:00:00-03:00')), 'faltam 5 h')
  assert.equal(tempoAteFechar(2027, em('2027-03-10T21:00:00-03:00')), 'faltam 4 dias')
  assert.equal(tempoAteFechar(2027, em('2027-03-15T00:00:00-03:00')), '')
})

test('pesos: Melhor Filme 5, direção e atuação 3, roteiros/animação/internacional 2, técnicas 1', () => {
  assert.deepEqual(['filme', 'direcao', 'atriz-coadjuvante', 'roteiro-adaptado', 'internacional', 'som', 'escalacao'].map(pesoDe), [5, 3, 3, 2, 2, 1, 1])
})

test('indicados: id estável (obra + pessoa), as principais primeiro', () => {
  assert.equal(idDoIndicado(EDICAO, { o: 0 }), 'filme:1')
  assert.equal(idDoIndicado(EDICAO, { o: 0, p: 'Fulano' }), 'filme:1|Fulano')
  assert.equal(idDoIndicado(EDICAO, { o: 2 }), 'nome:Sem TMDB')
  assert.equal(idDoIndicado(EDICAO, { o: 9 }), null)
  const cats = categoriasDoBolao(EDICAO)
  assert.deepEqual(cats.map((c) => c.chave), ['filme', 'ator', 'direcao', 'som'])
  assert.deepEqual(cats.map((c) => c.peso), [5, 3, 3, 1])
  assert.equal(cats[0].principal, true)
  assert.equal(cats[3].principal, false)
  assert.deepEqual(cats[1].indicados.map((i) => i.id), ['filme:1|Fulano', 'filme:1|Beltrano', 'filme:2|Ciclano'])
  assert.deepEqual(categoriasDoBolao(null), [])
})

test('palpites: só categorias do Oscar e ids com cara de id; a contagem separa principais e técnicas', () => {
  const limpos = limparPalpites({ filme: 'filme:2', ator: 'filme:1|Fulano', som: 'nome:Sem TMDB', inventada: 'x', direcao: 42, atriz: '', 'roteiro-original': 'a|b|c' })
  assert.deepEqual(limpos, { filme: 'filme:2', ator: 'filme:1|Fulano', som: 'nome:Sem TMDB' })
  assert.deepEqual(limparPalpites(null), {})
  assert.deepEqual(contarPalpites(limpos), { principais: 2, tecnicas: 1, total: 3 })
})

test('apuração: vencedores, pontos pelo peso e o ranking com empate', () => {
  const vencedores = vencedoresDaEdicao(EDICAO)
  assert.deepEqual(vencedores, { som: ['filme:1'], filme: ['filme:2'], ator: ['filme:1|Fulano'] })
  assert.deepEqual(pontuar({ filme: 'filme:2', ator: 'filme:1|Beltrano', som: 'filme:1', direcao: 'filme:1|Diretora' }, vencedores), { pontos: 6, acertos: 2 })
  const ranking = montarRanking([
    { uid: 'a', nome: 'Ana', palpites: { filme: 'filme:2', som: 'filme:1' } }, // 6 pts, 2 acertos
    { uid: 'b', nome: 'Bia', palpites: { filme: 'filme:2', ator: 'filme:2|Ciclano' } }, // 5 pts, 1
    { uid: 'c', nome: 'Caio', palpites: { ator: 'filme:1|Fulano', som: 'filme:1' } }, // 4 pts, 2
    { uid: 'd', nome: 'Duda', palpites: { filme: 'filme:2' } }, // 5 pts, 1 (empata com Bia)
    { uid: 'e', palpites: {} },
  ], vencedores)
  assert.deepEqual(ranking.map((r) => [r.nome, r.pontos, r.posicao]), [['Ana', 6, 1], ['Bia', 5, 2], ['Duda', 5, 2], ['Caio', 4, 4], ['Alguém', 0, 5]])
})

test('grupos: código de 6, sem letras que confundem; o nome limpo', () => {
  let i = 0
  const sorteio = () => [0, 0.5, 0.99, 0.1, 0.3, 0.7][i++ % 6]
  const codigo = gerarCodigoGrupo(sorteio)
  assert.match(codigo, CODIGO_GRUPO)
  for (let n = 0; n < 200; n += 1) assert.match(gerarCodigoGrupo(), CODIGO_GRUPO)
  assert.equal(lerCodigoGrupo(' abc-234 '), 'ABC234')
  assert.equal(lerCodigoGrupo('ABC10O'), null) // 1, 0 e O não existem no código
  assert.equal(lerCodigoGrupo(''), null)
  assert.equal(limparNomeGrupo('  Família   Silva  '), 'Família Silva')
  assert.equal(limparNomeGrupo('x'.repeat(60)).length, 40)
})

test('servidor: o ano em jogo vai até 12 h depois da cerimônia', () => {
  const { anoEmJogo } = require('../functions/bolao.js')
  assert.equal(anoEmJogo(em('2026-11-03T12:00:00-03:00')), 2027)
  assert.equal(anoEmJogo(em('2027-02-01T12:00:00-03:00')), 2027)
  assert.equal(anoEmJogo(em('2027-03-15T08:00:00-03:00')), 2027)
  assert.equal(anoEmJogo(em('2027-03-16T12:00:00-03:00')), 2028)
})

test('servidor: a apuração grava o placar geral, a posição de cada um e o placar dos grupos com os palpites', async () => {
  const { apurar } = require('../functions/bolao.js')
  const gravado = {}
  const docs = {
    'bolao/2027/palpites/a': { nome: 'Ana', palpites: { filme: 'filme:2' } },
    'bolao/2027/palpites/b': { nome: 'Bia', palpites: { som: 'filme:1' }, pontos: 1, acertos: 1, posicao: 2 },
  }
  const grupo = { id: 'ABC234', ref: { caminho: 'bolaoGrupos/ABC234' }, data: () => ({ ano: 2027, membrosIds: ['a', 'b', 'c'], membros: { a: { nome: 'Ana' }, b: { nome: 'Bia' }, c: { nome: 'Caio' } } }) }
  const db = {
    doc: (caminho) => ({ caminho }),
    collection: (caminho) => ({
      get: async () => ({ docs: Object.entries(docs).filter(([k]) => k.startsWith(`${caminho}/`)).map(([k, v]) => ({ id: k.split('/').pop(), data: () => v })) }),
      where: () => ({ get: async () => ({ size: 1, docs: [grupo] }) }),
    }),
    bulkWriter: () => ({ set: (ref, dados) => { gravado[ref.caminho] = dados }, close: async () => {} }),
  }
  const { ranking, vencedores, ...r } = await apurar(db, 2027, 'chave', async () => EDICAO)
  assert.deepEqual(r, { participantes: 2, apuradas: 3, grupos: 1 })
  assert.equal(ranking.length, 2)
  assert.deepEqual(vencedores.filme, ['filme:2'])
  assert.deepEqual(gravado['bolao/2027'].ranking.map((l) => [l.nome, l.pontos, l.posicao]), [['Ana', 5, 1], ['Bia', 1, 2]])
  assert.equal(gravado['bolao/2027'].participantes, 2)
  assert.deepEqual(gravado['bolao/2027/palpites/a'], { pontos: 5, acertos: 1, posicao: 1 })
  assert.equal(gravado['bolao/2027/palpites/b'], undefined) // não mudou: não grava
  const placar = gravado['bolaoGrupos/ABC234'].placar
  assert.deepEqual(placar.map((l) => [l.nome, l.pontos, l.posicao]), [['Ana', 5, 1], ['Bia', 1, 2], ['Caio', 0, 3]])
  assert.deepEqual(placar[0].palpites, { filme: 'filme:2' })
})

test('banco: só as funções gravam; palpite só do dono, grupo só dos membros', () => {
  const regras = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8')
  const bloco = regras.slice(regras.indexOf('match /bolao/{ano}'), regras.indexOf('// a lista /estudios'))
  assert.match(bloco, /match \/palpites\/\{uid\} \{\s*allow read: if request\.auth != null && request\.auth\.uid == uid;\s*allow write: if false;/)
  assert.match(bloco, /match \/bolaoGrupos\/\{codigo\} \{\s*allow read: if request\.auth != null && request\.auth\.uid in resource\.data\.membrosIds;\s*allow write: if false;/)
  assert.equal((bloco.match(/allow write: if false;/g) || []).length, 3)
})

test('servidor: salvar troca o mapa de palpites inteiro (com merge, a categoria desmarcada ficava no banco)', () => {
  const texto = readFileSync(new URL('../functions/bolao.js', import.meta.url), 'utf8')
  const salvar = texto.slice(texto.indexOf('exports.bolaoSalvar'), texto.indexOf('exports.bolaoGrupo'))
  assert.match(salvar, /mergeFields: \['nome', 'foto', 'palpites', 'atualizadoEm'\]/)
  assert.doesNotMatch(salvar, /merge: true/)
})

test('avisos: o lembrete vai para quem não fez as 10 principais; as mensagens', async () => {
  const { precisaLembrete, mensagemLembrete, mensagemResultado, LEMBRETE_ANTES_MS } = await import('@/utils/bolao')
  const dez = Object.fromEntries(['filme', 'direcao', 'ator', 'atriz', 'ator-coadjuvante', 'atriz-coadjuvante', 'roteiro-original', 'roteiro-adaptado', 'animacao', 'internacional'].map((c) => [c, 'filme:1']))
  assert.equal(precisaLembrete(dez), false)
  assert.equal(precisaLembrete({ ...dez, filme: undefined, som: 'filme:1' }), true)
  assert.equal(precisaLembrete({}), true)
  assert.equal(LEMBRETE_ANTES_MS, 2 * 3600 * 1000)
  assert.match(mensagemLembrete({}).corpo, /ainda não fez/)
  assert.match(mensagemLembrete({ filme: 'x', ator: 'y', som: 'z' }).corpo, /^Faltam 8 categorias principais/)
  assert.match(mensagemLembrete({ ...dez, filme: undefined }).corpo, /^Faltam 1 categoria principal/)
  assert.equal(mensagemResultado({ posicao: 1, pontos: 20 }, 50).corpo, 'Você ficou em 1º lugar, com 20 pontos!')
  assert.equal(mensagemResultado({ posicao: 12, pontos: 1 }, 340).corpo, 'Você ficou em 12º de 340, com 1 ponto.')
})

test('servidor: o aviso sai uma vez só, para quem ligou os avisos e não desligou o do bolão', async () => {
  const { avisar } = require('../functions/bolao.js')
  const banco = {
    'bolao/2027/controle/avisos': {},
    'avisosPush/ana': { ativo: true, tipos: {} },
    'avisosPush/bia': { ativo: true, tipos: { bolao: false } },
    'avisosPush/caio': { ativo: false },
  }
  const aparelhos = { ana: ['tok-ana'], bia: ['tok-bia'], caio: ['tok-caio'] }
  const doc = (caminho) => ({ caminho, get: async () => ({ data: () => banco[caminho] }), set: async (d) => { banco[caminho] = { ...(banco[caminho] || {}), ...d } } })
  const db = {
    doc,
    getAll: async (...refs) => refs.map((r) => ({ data: () => banco[r.caminho] })),
    collection: () => ({ doc: (uid) => ({ collection: () => ({ get: async () => ({ docs: (aparelhos[uid] || []).map((t) => ({ id: t, data: () => ({}) })) }) }) }) }),
  }
  const enviados = []
  const messaging = { sendEachForMulticast: async (m) => { enviados.push(m); return { successCount: m.tokens.length, responses: m.tokens.map(() => ({ success: true })) } } }
  const pessoas = [{ uid: 'ana' }, { uid: 'bia' }, { uid: 'caio' }, { uid: 'duda' }]
  const r = await avisar(db, messaging, 2027, 'lembrete', pessoas, () => ({ titulo: 'T', corpo: 'C' }))
  assert.equal(r.enviados, 1)
  assert.deepEqual(enviados.map((m) => m.tokens), [['tok-ana']])
  assert.equal(enviados[0].data.link, 'https://mustwatch.com.br/bolao/2027') // completo: abre o endereço oficial
  assert.ok(banco['bolao/2027/controle/avisos'].lembrete > 0)
  assert.deepEqual(await avisar(db, messaging, 2027, 'lembrete', pessoas, () => ({ titulo: 'T', corpo: 'C' })), { enviados: 0, jaFoi: true })
  assert.equal(enviados.length, 1) // a segunda rodada não repete
})
