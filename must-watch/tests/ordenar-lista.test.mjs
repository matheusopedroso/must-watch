import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ORDENS_LISTA, comOrdemDaLista, ordemAplicada, ordemValida, ordenarItens } from '@/utils/ordenarLista'
import { completarEntrada } from '@/utils/listas'
import { RECURSOS } from '@/utils/planos'

const itens = [
  { chave: 'a', titulo: 'Ébano', ano: '1999', adicionado: 30, nota: 7.1, rt: 80 },
  { chave: 'b', titulo: 'alien', ano: '2010', adicionado: 10, nota: 8.4 },
  { chave: 'c', titulo: 'Zé', ano: null, adicionado: 20, nota: null, rt: 95, metacritic: 70 },
  { chave: 'd', titulo: '10 coisas', ano: '2010', adicionado: null, nota: 6 },
]
const chaves = (lista) => lista.map((i) => i.chave).join('')

test('manual: a ordem da própria lista, sem copiar', () => {
  assert.equal(ordenarItens(itens, 'manual'), itens)
  assert.equal(ordenarItens(itens, 'inventada'), itens, 'ordem desconhecida = manual')
})

test('data, ano e título; quem não tem o valor vai pro fim, empate fica na ordem manual', () => {
  assert.equal(chaves(ordenarItens(itens, 'adicionado-desc')), 'acbd')
  assert.equal(chaves(ordenarItens(itens, 'adicionado-asc')), 'bcad')
  assert.equal(chaves(ordenarItens(itens, 'ano-desc')), 'bdac', '2010 empatado: b antes de d, como na lista')
  assert.equal(chaves(ordenarItens(itens, 'ano-asc')), 'abdc')
  assert.equal(chaves(ordenarItens(itens, 'titulo-asc')), 'dbac', 'número antes de letra, sem ligar para acento e caixa')
  assert.equal(chaves(ordenarItens(itens, 'titulo-desc')), 'cabd')
})

test('notas: maior primeiro, sem nota no fim', () => {
  assert.equal(chaves(ordenarItens(itens, 'nota-imdb')), 'badc')
  assert.equal(chaves(ordenarItens(itens, 'nota-rt')), 'cabd')
  assert.equal(chaves(ordenarItens(itens, 'nota-metacritic')), 'cabd')
})

test('as ordens por nota são do plano pago: sem ele, vale a manual', () => {
  const pagas = ORDENS_LISTA.filter((o) => o.recurso)
  assert.ok(pagas.length >= 3)
  for (const o of pagas) assert.ok(RECURSOS[o.recurso], `${o.id}: o recurso ${o.recurso} existe em utils/planos.js`)
  assert.equal(ordemAplicada('nota-imdb', () => false), 'manual')
  assert.equal(ordemAplicada('nota-imdb', () => true), 'nota-imdb')
  assert.equal(ordemAplicada('ano-desc', () => false), 'ano-desc', 'as grátis não dependem do plano')
  assert.equal(ordemValida(undefined), 'manual')
})

test('a escolha vai para aparencia.ordemListas; "manual" sai do mapa', () => {
  let ap = { cartao: 'poster' }
  ap = comOrdemDaLista(ap, 'l1', 'ano-desc')
  assert.deepEqual(ap, { cartao: 'poster', ordemListas: { l1: 'ano-desc' } })
  ap = comOrdemDaLista(ap, 'l2', 'titulo-asc')
  ap = comOrdemDaLista(ap, 'l1', 'manual')
  assert.deepEqual(ap.ordemListas, { l2: 'titulo-asc' })
})

test('completarEntrada guarda as notas do Rotten e do Metacritic quando a página traz', () => {
  const item = { chave: 'filme:1', poster: '/p.jpg' }
  const novo = completarEntrada(item, { chave: 'filme:1', rottenTomatoes: 91, metacritic: 77 })
  assert.equal(novo.rt, 91)
  assert.equal(novo.metacritic, 77)
  assert.equal(completarEntrada(novo, { chave: 'filme:1', rottenTomatoes: 91, metacritic: 77 }), novo, 'sem mudança, a mesma referência')
})

test('biblioteca: catálogo próprio, padrão "mais recentes" pela última atividade e guardado à parte', async () => {
  const { ORDENS_BIBLIOTECA } = await import('../src/utils/ordenarLista.js')
  const itens = [
    { chave: 'a', quando: null, atualizadoEm: 50 },
    { chave: 'b', quando: 200 },
    { chave: 'c', ultimaAssistidaEm: 300, quando: 100 },
    { chave: 'd', adicionado: 250 }, // no Quero ver
    { chave: 'e' },
  ]
  assert.equal(ordemValida('manual', ORDENS_BIBLIOTECA), 'recentes')
  assert.deepEqual(ordenarItens(itens, 'recentes', ORDENS_BIBLIOTECA).map((i) => i.chave), ['c', 'd', 'b', 'a', 'e'])
  assert.deepEqual(ordenarItens(itens, 'antigos', ORDENS_BIBLIOTECA).map((i) => i.chave), ['a', 'b', 'd', 'c', 'e'])
  assert.deepEqual(comOrdemDaLista({}, 'perfil-series', 'recentes', ORDENS_BIBLIOTECA), { ordemListas: {} })
  assert.deepEqual(comOrdemDaLista({}, 'perfil-series', 'sua-nota', ORDENS_BIBLIOTECA), { ordemListas: { 'perfil-series': 'sua-nota' } })
  assert.equal(ordemAplicada('nota-imdb', () => true, ORDENS_BIBLIOTECA), 'recentes', 'ordem de outro catálogo cai na padrão')
})

test('duração: mais curtos primeiro (da série, um episódio); sem a duração vai pro fim', () => {
  const itens = [
    { chave: 'filme:1', titulo: 'Longo', duracao: 175 },
    { chave: 'serie:2', titulo: 'Sitcom', duracao: 22 },
    { chave: 'filme:3', titulo: 'Sem duração' },
    { chave: 'filme:4', titulo: 'Curto', duracao: 81 },
  ]
  assert.deepEqual(ordenarItens(itens, 'duracao-asc').map((i) => i.titulo), ['Sitcom', 'Curto', 'Longo', 'Sem duração'])
  assert.ok(ORDENS_LISTA.some((o) => o.id === 'duracao-asc' && !o.recurso)) // de todos os planos
})

test('a entrada guarda a duração quando ela vem (e não muda quando não vem)', () => {
  const item = { chave: 'filme:1', titulo: 'A', poster: '/a.jpg', nota: 7, imdb: 'tt1', genero: 'Drama' }
  const com = completarEntrada(item, { chave: 'filme:1', duracao: 169 })
  assert.equal(com.duracao, 169)
  assert.equal(completarEntrada(com, { chave: 'filme:1', duracao: null }), com) // a mesma: nada a gravar
  assert.equal('duracao' in completarEntrada(item, { chave: 'filme:1' }), false) // sem campo vazio no banco
})
