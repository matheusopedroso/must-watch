/*
 * O lote do DubLanet também importa as VOZES ADICIONAIS ("Outras vozes" da ficha), 18/12/2026: antes o admin
 * entrava em cada título para importar o resto. Só as seguras — o nome igual a um dublador do app, ou pessoa
 * nova sem ninguém parecido; o nome corrigido, a sugestão ("É Gaby Milani?") e o desativado ficam para o admin.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { vozesSegurasDoLote } from '@/utils/loteDublanet'

const require = createRequire(import.meta.url)

// o dubladorNoTmdb do motor, de mentira
const resolver = async ({ nome }) => ({
  'Mauro Ramos': { id: 100, nome: 'Mauro Ramos', foto: '/m.jpg', corrigidoDe: null, sugestao: null },
  'Mauro Rams': { id: 100, nome: 'Mauro Ramos', foto: null, corrigidoDe: 'Mauro Rams', sugestao: null },
  'Gaby Milani': { id: null, nome: 'Gaby Milani', corrigidoDe: null, sugestao: { id: 7, nome: 'Gabriela Milani' } },
  'Pessoa Nova': { id: null, nome: 'Pessoa Nova', corrigidoDe: null, sugestao: null },
  '1.07': { id: null, nome: '1.07', desativado: true },
  'Já Estava': { id: 55, nome: 'Já Estava', corrigidoDe: null, sugestao: null },
}[nome] || Promise.reject(new Error('TMDB fora')))

test('só as vozes seguras entram; as dúvidas ficam para o admin; sem repetir quem já está na obra', async () => {
  const nomes = ['Mauro Ramos', 'Mauro Rams', 'Gaby Milani', 'Pessoa Nova', '1.07', 'Já Estava', 'Falhou', 'Mauro Ramos']
  const vozes = await vozesSegurasDoLote(nomes, resolver, { atuais: [{ id: 55, nome: 'Já Estava' }] })
  assert.deepEqual(vozes.map((v) => v.nome), ['Mauro Ramos', 'Pessoa Nova'])
  assert.equal(vozes[0].id, 100)
  assert.equal(vozes[1].id, null)
  assert.equal(vozes[1].local, 'mw-pessoa-nova')
  assert.ok(vozes.every((v) => v.origem === 'dublanet'))
})

test('sem nomes, nada (e não chama o resolvedor)', async () => {
  let chamadas = 0
  assert.deepEqual(await vozesSegurasDoLote([], async () => { chamadas++ }), [])
  assert.equal(chamadas, 0)
})

test('gravação do servidor: as vozes do lote vão para a obra e para cada dublador; as de antes ficam', () => {
  const { gravacoesDoEditor } = require('../functions/editores.js')
  const conferido = {
    entradas: [{ ator: { id: 1, nome: 'Ator' }, lista: [{ id: 200, nome: 'Fulano de Tal' }] }],
    ficha: null, fonte: null,
    vozesAdicionais: [{ id: 100, nome: 'Mauro Ramos', origem: 'dublanet' }, { id: 300, nome: 'Antiga Voz' }],
  }
  const atual = { vozesAdicionais: [{ id: 300, nome: 'Antiga Voz' }] }
  const gs = gravacoesDoEditor('filme:9', conferido, { tipo: 'filme', id: 9, titulo: 'T', ano: '2000' }, atual, new Set(), null, 1, { revisao: 'automatica' })
  const obra = gs.find(([c]) => c === 'dublagens/filme:9')[1]
  assert.deepEqual(obra.vozesAdicionais.map((v) => v.nome), ['Mauro Ramos', 'Antiga Voz'])
  assert.ok(gs.find(([c]) => c === 'dubladores/100')[1].vozesAdicionais['filme:9'])
})

test('dublador que JÁ EXISTE e entra só como voz adicional: sem obras undefined, e a voz vai para a página dele', () => {
  const { gravacoesDoEditor } = require('../functions/editores.js')
  const conferido = { entradas: [], ficha: null, fonte: null, vozesAdicionais: [{ id: 77, nome: 'Fulana de Tal', estudio: 'Delart' }] }
  const obra = { tipo: 'filme', id: 5, titulo: 'Obra', poster: null, ano: 2001 }
  const gravacoes = gravacoesDoEditor('filme:5', conferido, obra, { alteradaEm: 1 }, new Set(['dubladores/77']), '__apagar__', 1)
  const [, valor] = gravacoes.find(([c]) => c === 'dubladores/77')
  assert.ok(!('obras' in valor), 'obras undefined quebra o lote inteiro no Firestore')
  assert.equal(valor.vozesAdicionais['filme:5'].titulo, 'Obra')
  assert.ok(!('nome' in valor), 'quem já existe não tem o nome trocado')
})
