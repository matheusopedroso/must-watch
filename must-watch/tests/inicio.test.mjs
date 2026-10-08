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
