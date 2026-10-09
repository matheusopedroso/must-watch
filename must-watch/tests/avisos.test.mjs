import { test } from 'node:test'
import assert from 'node:assert/strict'
import { gerarAvisos, destinoDoAviso, quandoSaiu } from '@/utils/avisos'

const AGORA = new Date(2026, 9, 8, 14, 0).getTime() // quinta, 08/10/2026
const iso = (dias) => { const d = new Date(2026, 9, 8 + dias); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }

test('episódio novo das séries que você vê: só os da última semana e não vistos', () => {
  const resumos = [
    { id: 1, name: 'A', ultimoEpisodio: { temporada: 2, episodio: 3, data: iso(-2) } },
    { id: 2, name: 'B', ultimoEpisodio: { temporada: 1, episodio: 4, data: iso(-9) } }, // velho
    { id: 3, name: 'C', ultimoEpisodio: { temporada: 1, episodio: 5, data: iso(0) } }, // já visto
    { id: 4, name: 'D', ultimoEpisodio: { temporada: 1, episodio: 2, data: iso(1) } }, // amanhã
  ]
  const avisos = gerarAvisos({ resumos, vistos: { 'serie:3:s1e5': 1 }, agora: AGORA })
  assert.deepEqual(avisos.map((a) => a.chave), ['serie:1:s2e3'])
  assert.equal(avisos[0].tipo, 'episodio')
  assert.equal(avisos[0].rotulo, 'T2 · E3')
})

test('estreia: 1º episódio da série ou da temporada, e temporada inteira de uma vez', () => {
  const resumos = [
    { id: 1, name: 'A', ultimoEpisodio: { temporada: 1, episodio: 1, data: iso(0) } },
    { id: 2, name: 'B', ultimoEpisodio: { temporada: 3, episodio: 1, data: iso(-1) } },
    { id: 3, name: 'C', ultimoEpisodio: { temporada: 2, episodio: 8, data: iso(-3) }, seasons: [{ season_number: 2, air_date: iso(-3) }] },
  ]
  const avisos = gerarAvisos({ resumos, agora: AGORA })
  assert.deepEqual(avisos.map((a) => [a.id, a.tipo, a.rotulo]), [
    [1, 'estreia', 'Estreia da série'],
    [2, 'estreia', 'Estreia da temporada 3'],
    [3, 'estreia', 'Temporada 2 completa'],
  ])
})

test('acompanhados: filme que estreou (não visto) e temporada acompanhada só com episódios dela', () => {
  const acompanhados = [
    { chave: 'filme:9', tipo: 'filme', id: 9, titulo: 'Filme' },
    { chave: 'filme:8', tipo: 'filme', id: 8, titulo: 'Visto' },
    { chave: 'serie:5:t2', tipo: 'temporada', id: 5, temporada: 2, titulo: 'S' },
    { chave: 'serie:6:t3', tipo: 'temporada', id: 6, temporada: 3, titulo: 'Outra' },
  ]
  const dados = {
    'filme:9': { data: iso(-1) },
    'filme:8': { data: iso(-1) },
    'serie:5:t2': { id: 5, name: 'S', ultimoEpisodio: { temporada: 2, episodio: 1, data: iso(0) } },
    'serie:6:t3': { id: 6, name: 'Outra', ultimoEpisodio: { temporada: 2, episodio: 9, data: iso(0) } }, // ainda a 2ª
  }
  const avisos = gerarAvisos({ acompanhados, dados, jaVisto: (c) => c === 'filme:8', agora: AGORA })
  assert.deepEqual(avisos.map((a) => a.chave), ['serie:5:s2e1', 'filme:9'])
})

test('não repete o episódio (vista + acompanhada) e respeita os tipos desligados', () => {
  const s = { id: 1, name: 'A', ultimoEpisodio: { temporada: 2, episodio: 1, data: iso(0) } }
  const base = { resumos: [s], acompanhados: [{ chave: 'serie:1', tipo: 'serie', id: 1 }], dados: { 'serie:1': s }, agora: AGORA }
  assert.equal(gerarAvisos(base).length, 1)
  assert.equal(gerarAvisos({ ...base, tipos: { episodio: true, estreia: false } }).length, 0)
})

test('destino e texto do aviso', () => {
  assert.deepEqual(destinoDoAviso({ tipo: 'episodio', id: 1, temporada: 2, episodio: 3 }), { name: 'episodio', params: { serieId: 1, temporada: 2, episodio: 3 } })
  assert.deepEqual(destinoDoAviso({ tipo: 'estreia', id: 1, temporada: 2, episodio: 1 }), { name: 'temporada', params: { serieId: 1, temporada: 2 } })
  assert.equal(destinoDoAviso({ tipo: 'estreia', filme: true }), null)
  assert.deepEqual([quandoSaiu(0), quandoSaiu(-1), quandoSaiu(-4)], ['Saiu hoje', 'Saiu ontem', 'Há 4 dias'])
})
