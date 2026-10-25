import { test } from 'node:test'
import assert from 'node:assert/strict'
import { contarPorStatus, filtrarPorStatus, opcoesDeStatus, statusDoTitulo } from '../src/utils/statusTitulo.js'

const filme = { chave: 'filme:1', tipo: 'filme' }
const serie = { chave: 'serie:2', tipo: 'serie' }
// 2 temporadas de 10, a última exibida é o 5º da 2ª: 15 episódios já foram ao ar
const resumo = (status = 'Returning Series') => ({ status, seasons: [{ season_number: 1, episode_count: 10 }, { season_number: 2, episode_count: 10 }], ultimoEpisodio: { temporada: 2, episodio: 5 } })

test('filme: para assistir ou assistido', () => {
  assert.deepEqual(statusDoTitulo({ item: filme }), { id: 'para-assistir', fracao: null })
  assert.deepEqual(statusDoTitulo({ item: filme, visto: { origem: 'manual' } }), { id: 'assistidos', fracao: null })
  assert.equal(statusDoTitulo({ item: filme, pausada: true }).id, 'para-assistir', 'só série pausa')
})

test('série pelos episódios: assistindo (com progresso), em dia ou assistida se acabou', () => {
  const visto = { origem: 'episodio' }
  assert.deepEqual(statusDoTitulo({ item: serie, visto, episodios: 6, resumo: resumo() }), { id: 'assistindo', fracao: 0.4 })
  assert.deepEqual(statusDoTitulo({ item: serie, visto, episodios: 6 }), { id: 'assistindo', fracao: null }, 'sem o resumo ainda')
  assert.deepEqual(statusDoTitulo({ item: serie, visto, episodios: 15, resumo: resumo() }), { id: 'em-dia', fracao: null })
  assert.deepEqual(statusDoTitulo({ item: serie, visto, episodios: 15, resumo: resumo('Ended') }), { id: 'assistidos', fracao: null })
})

test('série marcada inteira é assistida; pausada vence tudo e guarda o progresso', () => {
  assert.equal(statusDoTitulo({ item: serie, visto: { origem: 'manual' }, episodios: 3, resumo: resumo() }).id, 'assistidos')
  assert.deepEqual(statusDoTitulo({ item: serie, visto: { origem: 'episodio' }, episodios: 3, pausada: true, resumo: resumo() }), { id: 'pausadas', fracao: 0.2 })
})

test('contar, opções dos chips e filtrar', () => {
  const itens = [{ s: 'assistindo' }, { s: 'assistidos' }, { s: 'assistidos' }]
  const statusDe = (i) => ({ id: i.s })
  const contagem = contarPorStatus(itens, statusDe)
  assert.equal(contagem.assistidos, 2)
  assert.equal(contagem['para-assistir'], 0)
  assert.deepEqual(opcoesDeStatus(contagem, 3).map((o) => `${o.id}:${o.total}`), ['todos:3', 'assistindo:1', 'assistidos:2'])
  assert.deepEqual(opcoesDeStatus(contagem, 3, 'pausadas').map((o) => o.id), ['todos', 'assistindo', 'assistidos', 'pausadas'], 'o escolhido fica mesmo zerado')
  assert.equal(opcoesDeStatus(contagem, 3, 'todos', { assistidos: 'Concluídas' })[2].rotulo, 'Concluídas')
  assert.equal(filtrarPorStatus(itens, 'assistidos', statusDe).length, 2)
  assert.equal(filtrarPorStatus(itens, 'todos', statusDe).length, 3)
})
