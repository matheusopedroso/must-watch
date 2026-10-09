import { test } from 'node:test'
import assert from 'node:assert/strict'
import { seriesAcompanhadas, episodiosDaSemana, baseDoPorqueViu, parametrosDoMomento, destaqueDoDia, diasDesde } from '@/utils/inicio'

const AGORA = new Date(2026, 9, 8, 14, 0).getTime() // quinta, 08/10/2026
const iso = (dias) => { const d = new Date(2026, 9, 8 + dias); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }

test('dias desde: hoje, ontem, amanhã', () => {
  assert.equal(diasDesde(iso(0), AGORA), 0)
  assert.equal(diasDesde(iso(-1), AGORA), -1)
  assert.equal(diasDesde(iso(3), AGORA), 3)
  assert.equal(diasDesde(null, AGORA), null)
})

test('séries acompanhadas: pelo episódio mais recente; "vi antes" à mão fica de fora', () => {
  const vistos = { 'serie:1:s1e1': 100, 'serie:2:s1e1': 300, 'serie:1:s1e2': 200, 'filme:9': 1 }
  const itens = [
    { tipo: 'serie', id: 3, chave: 'serie:3', visto: 'hoje', quando: 400 },
    { tipo: 'serie', id: 4, chave: 'serie:4', visto: 'antes', origem: 'manual', adicionado: 500 },
    { tipo: 'serie', id: 5, chave: 'serie:5', visto: 'antes', origem: 'trakt', ultimaAssistidaEm: 50 },
  ]
  assert.deepEqual(seriesAcompanhadas(vistos, itens), [3, 2, 1, 5])
  assert.deepEqual(seriesAcompanhadas(vistos, itens, 2), [3, 2])
})

test('episódios da semana: novos não vistos primeiro, depois os próximos', () => {
  const resumos = [
    { id: 1, name: 'A', ultimoEpisodio: { temporada: 2, episodio: 3, data: iso(-2) }, proximoEpisodio: { temporada: 2, episodio: 4, data: iso(5) } },
    { id: 2, name: 'B', ultimoEpisodio: { temporada: 1, episodio: 8, data: iso(0) } },
    { id: 3, name: 'C', ultimoEpisodio: { temporada: 1, episodio: 1, data: iso(-1) } }, // já visto
    { id: 4, name: 'D', ultimoEpisodio: { temporada: 1, episodio: 1, data: iso(-20) }, proximoEpisodio: { temporada: 1, episodio: 2, data: iso(1) } },
    { id: 5, name: 'E', proximoEpisodio: { temporada: 3, episodio: 1, data: iso(30) } }, // longe demais
  ]
  const lista = episodiosDaSemana(resumos, { 'serie:3:s1e1': 1 }, AGORA)
  assert.deepEqual(lista.map((e) => `${e.titulo}${e.novo ? '+' : '>'}${e.dias}`), ['B+0', 'A+-2', 'D>1', 'A>5'])
})

test('porque você viu: um dos 3 mais recentes, fixo no dia e diferente no outro', () => {
  const itens = [
    { chave: 'filme:1', tipo: 'filme', id: 1, quando: 10 },
    { chave: 'filme:2', tipo: 'filme', id: 2, quando: 30 },
    { chave: 'serie:3', tipo: 'serie', id: 3, ultimaAssistidaEm: 20 },
    { chave: 'filme:4', tipo: 'filme', id: 4, quando: 5 },
  ]
  const hoje = baseDoPorqueViu(itens, AGORA)
  assert.ok(['filme:2', 'serie:3', 'filme:1'].includes(hoje.chave))
  assert.equal(baseDoPorqueViu(itens, AGORA + 3600_000).chave, hoje.chave)
  assert.notEqual(baseDoPorqueViu(itens, AGORA + 86_400_000).chave, hoje.chave)
  assert.equal(baseDoPorqueViu([], AGORA), null)
})

test('momento: parâmetros por tipo', () => {
  assert.deepEqual(parametrosDoMomento('curtos', 'filme'), { 'with_runtime.lte': 90, 'with_runtime.gte': 40 })
  assert.equal(parametrosDoMomento('curtos', 'serie')['with_runtime.lte'], 30)
  assert.equal(parametrosDoMomento('leves', 'filme').with_genres, '35|16|10751|10749')
  assert.equal(parametrosDoMomento('leves', 'serie', { temGeneros: true }).with_genres, undefined)
  assert.equal(parametrosDoMomento('familia', 'serie').certification, 'TV-Y|TV-Y7|TV-G|TV-PG')
  assert.deepEqual(parametrosDoMomento(null, 'filme'), {})
})

test('dublador do dia: um por dia da semana', () => {
  const lista = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab']
  assert.equal(destaqueDoDia(lista, AGORA), 'qui')
  assert.equal(destaqueDoDia(['a', 'b'], AGORA), 'a') // quinta = 4; 4 % 2 = 0
  assert.equal(destaqueDoDia([], AGORA), null)
})

import { estreiasAcompanhadas, juntarEstreias } from '@/utils/inicio'

test('estreias acompanhadas: filme futuro, recém-lançado, sem data; série com próximo episódio, estreia e em produção', () => {
  const acompanhados = [
    { chave: 'filme:1', tipo: 'filme', id: 1, titulo: 'Futuro' },
    { chave: 'filme:2', tipo: 'filme', id: 2, titulo: 'Saiu ontem' },
    { chave: 'filme:3', tipo: 'filme', id: 3, titulo: 'Antigo' },
    { chave: 'filme:4', tipo: 'filme', id: 4, titulo: 'Sem data' },
    { chave: 'filme:5', tipo: 'filme', id: 5, titulo: 'Já vi' },
    { chave: 'serie:6', tipo: 'serie', id: 6, titulo: 'Volta em março' },
    { chave: 'serie:7', tipo: 'serie', id: 7, titulo: 'Série nova' },
    { chave: 'serie:8', tipo: 'serie', id: 8, titulo: 'Em produção' },
    { chave: 'serie:9', tipo: 'serie', id: 9, titulo: 'Acabou' },
  ]
  const dados = {
    'filme:1': { data: iso(40), fundo: '/f1.jpg' },
    'filme:2': { data: iso(-1) },
    'filme:3': { data: iso(-100) },
    'filme:4': { data: null },
    'filme:5': { data: iso(3) },
    'serie:6': { proximoEpisodio: { temporada: 3, episodio: 1, data: iso(150) }, estreia: '2019-01-01' },
    'serie:7': { estreia: iso(10), status: 'Planned' },
    'serie:8': { estreia: null, status: 'In Production' },
    'serie:9': { estreia: '2010-01-01', status: 'Ended' },
  }
  const itens = estreiasAcompanhadas(acompanhados, dados, AGORA, { jaVisto: (c) => c === 'filme:5' })
  const r = (e) => `${e.titulo}:${e.semData ? 'sem' : e.novo ? 'novo' : e.dias}`
  assert.deepEqual(itens.map(r), ['Futuro:40', 'Saiu ontem:novo', 'Sem data:sem', 'Volta em março:150', 'Série nova:10', 'Em produção:sem'])
  assert.equal(itens.find((e) => e.titulo === 'Volta em março').temporada, 3)
})

test('juntar estreias: sem repetir, novos → próximos → sem data', () => {
  const ep = [{ chave: 'serie:1', novo: true, dias: -2, titulo: 'Ep novo' }, { chave: 'serie:2', novo: false, dias: 3, titulo: 'Ep sexta' }]
  const ac = [
    { chave: 'serie:2', novo: false, dias: 3, titulo: 'Repetida' },
    { chave: 'filme:3', novo: false, dias: 1, titulo: 'Filme amanhã' },
    { chave: 'filme:4', semData: true, titulo: 'Sem data' },
    { chave: 'filme:5', novo: true, dias: 0, titulo: 'Filme hoje' },
  ]
  assert.deepEqual(juntarEstreias(ep, ac).map((e) => e.titulo), ['Filme hoje', 'Ep novo', 'Filme amanhã', 'Ep sexta', 'Sem data'])
})

import { chaveTemporada, temporadasParaAcompanhar } from '@/utils/inicio'

test('temporada acompanhada: data do 1º episódio, sem data, no ar e terminada', () => {
  const seasons = [{ season_number: 1, air_date: '2020-01-01' }, { season_number: 2, air_date: '2022-01-01' }, { season_number: 3, air_date: iso(45) }, { season_number: 4, air_date: null }]
  const d = { seasons, ultimoEpisodio: { temporada: 2, episodio: 8 }, proximoEpisodio: null }
  const t = (n) => ({ chave: chaveTemporada(9, n), tipo: 'temporada', id: 9, temporada: n, titulo: 'Série' })
  const dados = { [chaveTemporada(9, 3)]: d, [chaveTemporada(9, 4)]: d, [chaveTemporada(9, 2)]: d }
  const itens = estreiasAcompanhadas([t(3), t(4), t(2)], dados, AGORA)
  assert.deepEqual(itens.map((e) => `${e.chave}:${e.temporadaEstreia}:${e.semData ? 'sem' : e.dias}`), ['serie:9:3:45', 'serie:9:4:sem'])
  // temporada no ar: mostra o próximo episódio dela
  const noAr = { ...d, ultimoEpisodio: { temporada: 3, episodio: 2 }, proximoEpisodio: { temporada: 3, episodio: 3, data: iso(4) } }
  const [ep] = estreiasAcompanhadas([t(3)], { [chaveTemporada(9, 3)]: noAr }, AGORA)
  assert.deepEqual([ep.temporada, ep.episodio, ep.dias], [3, 3, 4])
})

test('temporadas para acompanhar: as que não estrearam e a que está no ar', () => {
  const serie = {
    tipo: 'serie',
    ultimoEpisodio: { temporada: 2, episodio: 3 },
    proximoEpisodio: { temporada: 2, episodio: 4, data: iso(2) },
    temporadasDetalhes: [{ numero: 1, estreia: '2020-01-01' }, { numero: 2, estreia: '2026-09-01' }, { numero: 3, estreia: iso(200) }, { numero: 4, estreia: null }],
  }
  assert.deepEqual(temporadasParaAcompanhar(serie, AGORA).map((t) => `${t.numero}:${t.confirmada}`), ['2:false', '3:true', '4:false'])
  assert.deepEqual(temporadasParaAcompanhar({ tipo: 'filme' }), [])
})
