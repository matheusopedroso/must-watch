/*
 * Perfil de editor: a conferência do servidor (functions/editores.js), as gravações que ele monta
 * (com a regra do app, empacotada em functions/gerado/dublagem.cjs) e as regras do Firestore.
 * Inclui as tentativas de sabotagem que a revisão de segurança levantou.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { montarGravacoesDublagem } from '../src/utils/gravacoesDublagem.js'

const require = createRequire(import.meta.url)
const { conferirPedido, contarUso, podeTentar, gravacoesDoEditor, fotoDaEdicao, limparDublador, LIMITE_PADRAO } = require('../functions/editores.js')
const gerado = require('../functions/gerado/dublagem.cjs')
const regras = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8')

const CHAVE = 'filme:603'
const OBRA = { tipo: 'filme', id: 603, titulo: 'Matrix', ano: '1999', poster: '/m.jpg' }
const ELENCO = new Map([[6384, { nome: 'Keanu Reeves', foto: '/k.jpg' }], [530, { nome: 'Carrie-Anne Moss', foto: null }]])
const NEO = { id: 6384, nome: 'Keanu Reeves', personagem: 'Neo' }
const APAGAR = Symbol('apagar')
const pedido = (entradas, extra = {}) => ({ chave: CHAVE, entradas, ...extra })
const conferir = (p, atual = null) => conferirPedido(p, atual, ELENCO)

test('o arquivo gerado para o servidor está em dia com o app (npm run build:funcoes)', () => {
  const entradas = [{ ator: NEO, lista: [{ nome: 'Marcio Seixas', estudio: 'Delart', estudios: [{ nome: 'Delart', temporadas: [1] }] }], anteriores: [] }]
  const opcoes = { agora: 1, apagar: () => 'X' }
  for (const obra of [OBRA, { ...OBRA, tipo: 'serie' }]) {
    assert.deepEqual(gerado.montarGravacoesDublagem(CHAVE, entradas, obra, { ficha: { versoes: [{ estudio: 'Delart' }] } }, opcoes),
      montarGravacoesDublagem(CHAVE, entradas, obra, { ficha: { versoes: [{ estudio: 'Delart' }] } }, opcoes))
  }
})

test('pedido normal: ator do elenco, dublador sem TMDB, ficha, fonte e estúdio novo', () => {
  const r = conferir(pedido([{ ator: NEO, lista: [{ nome: 'Marcio Seixas', estudio: 'Delart' }] }], {
    ficha: { versoes: [{ estudio: 'Herbert Richers', direcao: 'Fulano' }] },
    fonte: { nome: 'Dublagem Wiki', url: 'https://dublagem.fandom.com/wiki/Matrix' },
  }))
  assert.equal(r.ok, true, r.erro)
  assert.deepEqual(r.tocados, ['6384'])
  assert.deepEqual(r.estudiosNovos.sort(), ['Delart', 'Herbert Richers'])
  // nome e foto do ator vêm do TMDB, não do editor
  const forjado = conferir(pedido([{ ator: { ...NEO, nome: 'HACKED' }, lista: [{ nome: 'X' }] }]))
  assert.equal(forjado.entradas[0].ator.nome, 'Keanu Reeves')
  assert.equal(forjado.entradas[0].ator.exibicao, 'HACKED') // só o nome de exibição desta obra
})

test('não apaga: pela pessoa (trocar também é tirar), ator inteiro e versão da ficha', () => {
  const atual = { atores: { 6384: { lista: [{ id: 111, nome: 'Marcio Seixas' }, { nome: 'Guilherme Briggs' }] } }, ficha: { versoes: [{ estudio: 'A' }, { estudio: 'B' }] } }
  const acrescenta = conferir(pedido([{ ator: NEO, lista: [{ id: 111, nome: 'Marcio Seixas' }, { nome: 'Guilherme Briggs', estudio: 'Delart' }, { nome: 'Garcia Júnior' }] }]), atual)
  assert.equal(acrescenta.ok, true, acrescenta.erro)
  assert.deepEqual(acrescenta.entradas[0].anteriores.map((d) => d.nome), ['Marcio Seixas', 'Guilherme Briggs']) // o "antes" é do banco
  const troca = conferir(pedido([{ ator: NEO, lista: [{ id: 111, nome: 'Marcio Seixas' }, { nome: 'Lixo' }] }]), atual)
  assert.equal(troca.motivo, 'exclusao')
  assert.equal(conferir(pedido([{ ator: NEO, lista: [] }]), atual).motivo, 'exclusao')
  assert.equal(conferir(pedido([], { ficha: { versoes: [{ estudio: 'A' }] } }), atual).motivo, 'exclusao')
})

test('obra conferida fica travada; ator fora do elenco e dados estranhos são recusados', () => {
  assert.equal(conferir(pedido([{ ator: NEO, lista: [{ nome: 'X' }] }]), { revisao: { status: 'conferida' } }).motivo, 'conferida')
  const ruins = [
    pedido([{ ator: { id: 999, nome: 'Fora' }, lista: [{ nome: 'X' }] }]),                 // fora do elenco
    pedido([{ ator: NEO, lista: [{ nome: 'X', __apagar: true }] }]),                       // marcador de apagar
    pedido([{ ator: NEO, lista: [{ nome: 'X'.repeat(600) }] }]),                           // texto gigante
    pedido([{ ator: NEO, lista: [{ nome: '' }] }]),                                        // sem nome
    pedido([{ ator: NEO, lista: Array.from({ length: 11 }, (_, i) => ({ nome: `D${i}` })) }]), // lista longa
    pedido([{ ator: NEO, lista: [{ nome: 'X' }] }, { ator: NEO, lista: [{ nome: 'Y' }] }]),    // ator repetido
    pedido([{ ator: NEO, lista: [{ nome: 'X', 'a.b': 1 }] }]),                              // chave com ponto
    pedido(null),
    pedido([], { fonte: { url: 'javascript:alert(1)' } }),
    pedido([]),                                                                             // nada para gravar
    { chave: 'filme:603/x', entradas: [] },
  ]
  for (const p of ruins) assert.equal(conferir(p).ok, false, JSON.stringify(p).slice(0, 100))
})

test('id local e foto do dublador: só no formato seguro (o id vira caminho de documento)', () => {
  assert.equal(limparDublador({ nome: 'Fulano', local: 'mw-a/sub/doc' }).local, 'mw-fulano')
  assert.equal(limparDublador({ nome: 'Fulano', local: 'mw-..' }).local, 'mw-fulano')
  assert.equal(limparDublador({ nome: 'Fulano', local: 'mw-fulano-2' }).local, 'mw-fulano-2')
  assert.equal(limparDublador({ nome: 'X', foto: 'https://mau.site/x.png' }).foto, null)
  assert.equal(limparDublador({ nome: 'X', foto: '/abc123.jpg' }).foto, '/abc123.jpg')
  assert.equal(limparDublador({ id: 5, nome: 'X', local: 'mw-x' }).local, null)
  const r = conferir(pedido([{ ator: NEO, lista: [{ nome: 'X', local: 'mw-a/b/c' }] }]))
  const caminhos = gravacoesDoEditor(CHAVE, r, OBRA, null, new Set(), APAGAR, 1).map(([c]) => c)
  assert.ok(caminhos.every((c) => c.split('/').length === 2), caminhos.join(' '))
  // nome sem letra nem número não vira pessoa
  assert.equal(conferir(pedido([{ ator: NEO, lista: [{ nome: '---' }] }])).ok, false)
})

test('séries: estúdio por temporada passa (dados aninhados)', () => {
  const r = conferir(pedido([{ ator: NEO, lista: [{ nome: 'A', estudios: [{ nome: 'Delart', temporadas: [1, 2] }] }, { nome: 'B', estudios: [{ nome: 'Unidub', temporadas: [3] }] }] }]))
  assert.equal(r.ok, true, r.erro)
})

test('gravações do servidor: só a obra, sem renomear quem já existe, pessoas locais só as novas', () => {
  const atual = { atores: { 6384: { lista: [{ id: 111, nome: 'Marcio Seixas' }] } } }
  const conferido = conferir(pedido([{ ator: NEO, lista: [{ id: 111, nome: 'Marcio Seixas' }, { nome: 'Garcia Júnior' }] }]), atual)
  const existentes = new Set(['dubladores/111', 'atoresDublados/6384', 'dubladores/mw-garcia-junior'])
  const gravacoes = gravacoesDoEditor(CHAVE, conferido, OBRA, atual, existentes, APAGAR, 1)
  const caminhos = gravacoes.map(([c]) => c)
  for (const c of caminhos) assert.match(c, /^(dublagens\/filme:603|dubladores\/(111|mw-garcia-junior)|atoresDublados\/6384)$/)
  for (const [c, v] of gravacoes) {
    if (c.startsWith('dubladores/') || c.startsWith('atoresDublados/')) {
      assert.deepEqual(Object.keys(v), ['obras'], `${c} não pode mudar o nome`)
      for (const k of Object.keys(v.obras)) assert.ok(k === CHAVE || k.startsWith(`${CHAVE}|`))
    }
  }
  assert.equal(caminhos.includes('indices/pessoasLocais'), false) // mw-garcia-junior já existia
  // quem é novo ganha nome e entra no índice de busca
  const novas = gravacoesDoEditor(CHAVE, conferido, OBRA, atual, new Set(), APAGAR, 1)
  assert.equal(novas.find(([c]) => c === 'dubladores/mw-garcia-junior')[1].nome, 'Garcia Júnior')
  assert.ok(novas.find(([c]) => c === 'indices/pessoasLocais')[1].pessoas['mw-garcia-junior'])
  assert.equal(novas.find(([c]) => c === 'atoresDublados/6384')[1].nome, 'Keanu Reeves')
})

test('ficha substitui a anterior inteira; histórico guarda antes do banco', () => {
  const atual = { ficha: { versoes: [{ estudio: 'A', direcao: 'X' }] }, atores: {} }
  const conferido = conferir(pedido([], { ficha: { versoes: [{ estudio: 'A' }, { estudio: 'B' }] } }), atual)
  const [obraGravada] = gravacoesDoEditor(CHAVE, conferido, OBRA, atual, new Set(), APAGAR, 1)
  assert.deepEqual(obraGravada[2], { substituirFicha: true })
  assert.deepEqual(fotoDaEdicao({ atores: { 1: { lista: [{ nome: 'A' }] }, 2: { lista: [{ nome: 'B' }] } } }, ['1']), { atores: { 1: [{ nome: 'A' }] } })
})

test('tetos: obras diferentes por dia, chamadas por dia e intervalo entre gravações', () => {
  const T = Date.UTC(2026, 9, 21, 15)
  let uso = null
  for (let i = 0; i < 3; i++) {
    const r = contarUso(uso, `filme:${i}`, 3, T + i * 5000)
    assert.equal(r.pode, true)
    uso = r.uso
  }
  assert.equal(contarUso(uso, 'filme:9', 3, T + 20000).pode, false)          // 4ª obra no dia
  assert.equal(contarUso(uso, 'filme:1', 3, T + 20000).pode, true)           // a mesma obra de novo
  assert.equal(contarUso(uso, 'filme:1', 3, T + 10500).pode, false)          // rápido demais
  assert.equal(contarUso(uso, 'filme:9', 3, T + 86_400_000).pode, true)      // o dia virou
  assert.equal(contarUso({ ...uso, chamadas: 30 }, 'filme:1', 3, T + 20000).pode, false) // chamadas demais
  // o que a gravação cria: dubladores e estúdios novos, por chamada e por dia
  assert.equal(contarUso(null, 'filme:1', 30, T, { pessoas: 21, estudios: 0 }).pode, false)
  assert.equal(contarUso({ dia: '2026-10-21', pessoas: 90 }, 'filme:1', 30, T, { pessoas: 11, estudios: 0 }).pode, false)
  assert.equal(contarUso(null, 'filme:1', 30, T, { pessoas: 0, estudios: 6 }).pode, false)
  assert.equal(contarUso({ dia: '2026-10-21', estudios: 18 }, 'filme:1', 30, T, { pessoas: 0, estudios: 3 }).pode, false)
  assert.equal(contarUso(null, 'filme:1', 30, T, { pessoas: 20, estudios: 5 }).uso.pessoas, 20)
  // intervalo antes de consultar qualquer coisa (gravar e pedir têm relógios separados)
  assert.equal(podeTentar({ ultimaTentativa: T - 1000 }, 'ultimaTentativa', T), false)
  assert.equal(podeTentar({ ultimaTentativa: T - 1000 }, 'ultimoPedido', T), true)
  assert.equal(LIMITE_PADRAO, 30)
})

test('regras: o editor não grava direto; histórico e pedidos só o admin lê', () => {
  for (const colecao of ['dublagens', 'dubladores', 'atoresDublados', 'pessoas', 'estudios']) {
    const ini = regras.indexOf(`match /${colecao}/`)
    const bloco = regras.slice(ini, regras.indexOf('\n    }', ini))
    assert.doesNotMatch(bloco, /editor/, `${colecao} não pode aceitar o editor`)
  }
  assert.match(regras, /match \/editores\/\{uid\} \{\s*allow read: if isAdmin\(\);\s*allow write: if false;/)
  assert.match(regras, /match \/edicoes\/\{id\} \{\s*allow read: if isAdmin\(\);/)
  assert.match(regras, /match \/pedidosExclusao\/\{id\} \{\s*allow read: if isAdmin\(\);/)
})
