/* Retrospectiva: períodos e o resumo do que foi assistido (utils/retrospectiva.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { contar, dataAssistido, intervaloDoPeriodo, maiorSequencia, periodosDisponiveis, resumoDoPeriodo, vazio } from '@/utils/retrospectiva'

const dia = (a, m, d, h = 20) => new Date(a, m - 1, d, h).getTime()
const AGORA = dia(2026, 10, 12, 21)

test('data de quando foi assistido: a maior entre app e Trakt; "já tinha visto" sem data fica de fora', () => {
  assert.equal(dataAssistido({ quando: 5, ultimaAssistidaEm: 9 }), 9)
  assert.equal(dataAssistido({ visto: 'antes', quando: null, adicionado: 3 }), null)
})

test('períodos: o mês atual e os anos com algo assistido', () => {
  const mes = intervaloDoPeriodo('mes', AGORA)
  assert.equal(mes.inicio, new Date(2026, 9, 1).getTime())
  assert.equal(mes.titulo, 'Outubro de 2026')
  const ano = intervaloDoPeriodo('2025', AGORA)
  assert.equal(ano.fim, new Date(2026, 0, 1).getTime() - 1)
  assert.equal(ano.titulo, 'Seu 2025')
  assert.equal(intervaloDoPeriodo('2026', AGORA).fim, AGORA)
  const ps = periodosDisponiveis([{ quando: dia(2024, 3, 1) }, { visto: 'antes' }], { 'serie:1:s1e1': dia(2025, 1, 1) }, AGORA)
  assert.deepEqual(ps.map((p) => p.id), ['mes', '2026', '2025', '2024'])
})

test('maior sequência de dias seguidos (virando o mês)', () => {
  assert.equal(maiorSequencia([]), 0)
  assert.equal(maiorSequencia([dia(2026, 1, 31), dia(2026, 2, 1), dia(2026, 2, 1, 22), dia(2026, 2, 2), dia(2026, 2, 9)]), 3)
})

test('resumo do período: filmes, séries pelos episódios, favorito, gênero, mês e dia mais ativos', () => {
  const itens = [
    { chave: 'filme:1', tipo: 'filme', titulo: 'Duna', genero: 'Ficção', quando: dia(2026, 3, 7), notaUsuario: 5 },
    { chave: 'filme:2', tipo: 'filme', titulo: 'Velho', genero: 'Drama', quando: dia(2025, 12, 31) },
    { chave: 'filme:3', tipo: 'filme', titulo: 'Antes', visto: 'antes', quando: null },
    { chave: 'filme:4', tipo: 'filme', titulo: 'Trakt', genero: 'Ficção', ultimaAssistidaEm: dia(2026, 3, 14), notaUsuario: 3 },
    { chave: 'serie:9', tipo: 'serie', titulo: 'Dark', genero: 'Drama', quando: dia(2026, 3, 8), notaUsuario: 5 },
    { chave: 'serie:8', tipo: 'serie', titulo: 'Só Trakt', genero: 'Ficção', ultimaAssistidaEm: dia(2026, 5, 2) },
  ]
  const episodios = {
    'serie:9:s1e1': dia(2026, 3, 8), 'serie:9:s1e2': dia(2026, 3, 9), 'serie:9:s1e3': { quando: dia(2026, 3, 10) },
    'serie:7:s1e1': dia(2026, 4, 1), // série que não está no histórico
    'serie:9:s1e4': dia(2025, 1, 1), // outro ano
  }
  const r = resumoDoPeriodo({ itens, episodios }, intervaloDoPeriodo('2026', AGORA))
  assert.deepEqual(r.filmes.map((f) => f.chave), ['filme:4', 'filme:1'])
  assert.deepEqual(r.series.map((s) => [s.chave, s.episodiosNoPeriodo]), [['serie:9', 3], ['serie:7', 1], ['serie:8', 0]])
  assert.equal(r.series[1].titulo, undefined) // sem dados no histórico: conta, mas sem nome
  assert.equal(r.episodios, 4)
  assert.equal(r.titulos, 5)
  assert.deepEqual(r.chaves, ['filme:4', 'filme:1', 'serie:9', 'serie:7', 'serie:8'])
  assert.equal(r.horas, Math.round((2 * 110 + 4 * 42) / 60))
  assert.equal(r.genero, 'Ficção')
  assert.equal(r.favorito.chave, 'serie:9') // 5 estrelas, a mais recente das duas
  assert.equal(r.notaMedia, 4.3)
  assert.equal(r.sequencia, 4) // 7 (Duna) e 8, 9 e 10 de março (episódios)
  assert.deepEqual(r.mes, { nome: 'março', total: 5 })
  assert.equal(r.diaDaSemana.total >= 1, true)
  assert.equal(vazio(r), false)
  assert.equal(vazio(resumoDoPeriodo({ itens }, intervaloDoPeriodo('mes', AGORA))), true)
  assert.equal(contar(1, 'filme', 'filmes'), '1 filme')
  assert.equal(contar(3, 'filme', 'filmes'), '3 filmes')
})

import { faixaDeFilmes, faixaDeSeries } from '@/utils/retrospectiva'

test('faixas: séries sem nome ficam de fora; info com episódios ou a data', () => {
  const s = faixaDeSeries([{ chave: 'serie:1', titulo: 'Dark', poster: '/d.jpg', episodiosNoPeriodo: 1 }, { chave: 'serie:2', episodiosNoPeriodo: 3 }, { chave: 'serie:3', titulo: 'T', episodiosNoPeriodo: 0 }])
  assert.deepEqual(s.map((x) => [x.chave, x.imagem, x.info]), [['serie:1', '/d.jpg', '1 episódio'], ['serie:3', undefined, 'série']])
  const f = faixaDeFilmes([{ chave: 'filme:1', poster: '/p.jpg', quando: dia(2026, 3, 7) }])
  assert.equal(f[0].info, 'visto em 7 de mar')
})
