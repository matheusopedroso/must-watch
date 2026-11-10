import { test } from 'node:test'
import assert from 'node:assert/strict'
import { naoEhNomeDePessoa } from '@/utils/nomeDePessoa'
import { separarNomesComNota } from '@/services/dublagemWiki/marcacao'
import { montarGravacoesDublagem } from '@/utils/gravacoesDublagem'

test('naoEhNomeDePessoa: número de episódio, marcador e pontuação não são gente', () => {
  for (const lixo of ['05', '1.01', '2ª', '?', '—', 'A identificar', 'a identificar.', 'Não identificado', 'Desconhecido', 'S01E05', 'Ep. 5', 'Episódio 12', '1x05', 'N/A', 'Vários']) {
    assert.equal(naoEhNomeDePessoa(lixo), true, lixo)
  }
  for (const nome of ['Mauro Ramos', 'Aang Willians', 'Xuxa', 'MC Gui', 'Wendel Bezerra Jr.', '朝倉あき', 'Ed']) {
    assert.equal(naoEhNomeDePessoa(nome), false, nome)
  }
})

test('importação: a célula da wiki com número ou "A identificar" não vira dublador', () => {
  assert.deepEqual(separarNomesComNota('[[Mauro Ramos]]<br>05<br>A identificar').map((d) => d.nome), ['Mauro Ramos'])
})

test('gravação: última trava, nome que não é de gente não entra no índice', () => {
  const { gravacoes } = montarGravacoesDublagem('filme:1', [{ ator: { id: 5, nome: 'Ator' }, lista: [{ nome: '1.01' }, { nome: 'Raquel Marinho' }] }], { tipo: 'filme', id: 1, titulo: 'T' }, {}, { agora: 1 })
  const caminhos = gravacoes.map(([c]) => c)
  assert.ok(caminhos.includes('dubladores/mw-raquel-marinho'))
  assert.ok(!caminhos.some((c) => c.includes('mw-1-01')))
})

test('tela de Dubladores: o admin filtra os suspeitos; o público não vê o filtro', async () => {
  const { apareceNaLista, FILTROS_ADMIN } = await import('@/utils/dubladores')
  assert.ok(FILTROS_ADMIN.some((f) => f.id === 'suspeitos'))
  assert.equal(apareceNaLista({ ehAdmin: true, filtro: 'suspeitos', suspeito: true }), true)
  assert.equal(apareceNaLista({ ehAdmin: true, filtro: 'suspeitos', suspeito: false }), false)
  assert.equal(apareceNaLista({ ehAdmin: false, filtro: 'suspeitos', suspeito: true, desativado: false }), true)
})

test('"Por identificar" e parecidos não são dublador', () => {
  for (const n of ['Por identificar', 'Por Identificar.', 'A ser identificado', 'Ainda não identificada', 'A confirmar', 'Por definir', 'Não encontrado']) assert.equal(naoEhNomeDePessoa(n), true, n)
  for (const n of ['Márcio Simões', 'Pó', 'Rodrigo Ribeiro']) assert.equal(naoEhNomeDePessoa(n), false, n)
})

test('a marca "por identificar" é gravada na obra, e sai de quem ganha dublador', () => {
  const obra = { tipo: 'filme', id: 1, titulo: 'T' }
  const { gravacoes } = montarGravacoesDublagem('filme:1', [{ ator: { id: 5, nome: 'Ator' }, lista: [{ nome: 'Raquel Marinho' }] }], obra, { porIdentificar: ['7', 5, 'x'] }, { agora: 1 })
  const doc = gravacoes.find(([c]) => c === 'dublagens/filme:1')[1]
  assert.deepEqual(doc.porIdentificar, { 7: true, 5: { __apagar: true } }) // o 5 ganhou dublador agora
  const sem = montarGravacoesDublagem('filme:1', [], obra, {}, { agora: 1 }).gravacoes
  assert.ok(!sem.some(([, d]) => d?.porIdentificar)) // nunca um mapa vazio
})

test('ator só do Must Watch: grava na obra com nome e personagem, sem índice de ator', async () => {
  const { atorLocalDaLinha } = await import('@/utils/pessoaLocal')
  const ator = atorLocalDaLinha({ original: 'Ator Sem TMDB', personagem: 'Josie' })
  assert.deepEqual(ator, { id: 'mw-ator-sem-tmdb', nome: 'Ator Sem TMDB', personagem: 'Josie', foto: null, soNoApp: true })
  assert.equal(atorLocalDaLinha({ original: '' }), null)
  const { gravacoes } = montarGravacoesDublagem('filme:1', [{ ator, lista: [{ nome: 'Sofia Vallyn' }] }], { tipo: 'filme', id: 1, titulo: 'T' }, {}, { agora: 1 })
  const doc = gravacoes.find(([c]) => c === 'dublagens/filme:1')[1]
  assert.equal(doc.atores['mw-ator-sem-tmdb'].nome, 'Ator Sem TMDB')
  assert.equal(doc.atores['mw-ator-sem-tmdb'].local, true)
  assert.equal(doc.atores['mw-ator-sem-tmdb'].personagem, 'Josie')
  const indice = gravacoes.find(([c]) => c === 'dubladores/mw-sofia-vallyn')[1]
  assert.equal(Object.values(indice.obras)[0].atorId, 'mw-ator-sem-tmdb')
  assert.ok(!gravacoes.some(([c]) => c.startsWith('atoresDublados/'))) // sem página de ator
})
