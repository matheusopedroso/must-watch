import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fazQuanto, ondeParou, PAUSA_MINIMA, precisaLembrar, quemEQuem, ultimosParaLembrar } from '../src/utils/ondeParei.js'

const DIA = 86400000
const agora = Date.UTC(2026, 10, 5)

test('ondeParou: o episódio mais adiante e a última vez que viu (sem especiais nem outra série)', () => {
  const mapa = {
    'serie:1:s1e1': agora - 300 * DIA,
    'serie:1:s1e10': agora - 200 * DIA,
    'serie:1:s2e1': agora - 250 * DIA, // visto antes, mas está mais adiante
    'serie:1:s0e1': agora - 1 * DIA, // especial: não conta
    'serie:12:s9e9': agora,
  }
  assert.deepEqual(ondeParou(mapa, 'serie:1'), { temporada: 2, episodio: 1, quando: agora - 200 * DIA })
  assert.equal(ondeParou({}, 'serie:1'), null)
})

test('precisaLembrar: só depois da pausa, sem ter dispensado, e indo adiante', () => {
  const onde = { temporada: 1, episodio: 10, quando: agora - 30 * DIA }
  assert.equal(precisaLembrar(onde, { agora }), true)
  assert.equal(precisaLembrar({ ...onde, quando: agora - PAUSA_MINIMA + DIA }, { agora }), false)
  assert.equal(precisaLembrar(onde, { agora, dispensado: agora - DIA }), false)
  assert.equal(precisaLembrar(onde, { agora, dispensado: agora - 40 * DIA }), true) // dispensou numa volta anterior
  assert.equal(precisaLembrar(onde, { agora, alvo: { temporada: 2, episodio: 1 } }), true)
  assert.equal(precisaLembrar(onde, { agora, alvo: { temporada: 1, episodio: 4 } }), false) // revendo
  assert.equal(precisaLembrar(null, { agora }), false)
})

test('ultimosParaLembrar e quemEQuem', () => {
  const eps = [1, 2, 3, 4].map((n) => ({ numero: n, sinopse: n === 2 ? '' : `s${n}` }))
  const vistos = new Set([1, 2, 3])
  assert.deepEqual(ultimosParaLembrar(eps, { episodio: 3 }, (n) => vistos.has(n)).map((e) => e.numero), [1, 3])
  const elenco = [{ id: 1, personagem: 'A', episodios: 2 }, { id: 2, personagem: null, episodios: 9 }, { id: 3, personagem: 'C', episodios: 8 }]
  assert.deepEqual(quemEQuem(elenco).map((p) => p.id), [3, 1])
})

test('fazQuanto', () => {
  assert.equal(fazQuanto(agora - 22 * DIA, agora), 'Faz 3 semanas')
  assert.equal(fazQuanto(agora - 7 * DIA, agora), 'Faz 1 semana')
  assert.equal(fazQuanto(agora - 240 * DIA, agora), 'Faz 8 meses')
  assert.equal(fazQuanto(agora - 400 * DIA, agora), 'Faz mais de 1 ano')
  assert.equal(fazQuanto(agora - 800 * DIA, agora), 'Faz mais de 2 anos')
})
