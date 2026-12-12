// O Lote do DubLanet no servidor (functions/loteDublanet.js): as buscas no TMDB e a amostra, com o TMDB de mentira
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { resolverTopicos, amostraDoLote, emParalelo } = require('../functions/loteDublanet.js')

const INDICE = [[43616, 'Fuga Mortal (The Mongoose) - 2026', 32], [41001, 'Psicose (1998) - 1ª Dublagem', 32], [50, 'Nada Disso', 32], [60, 'Kim Possible', 33]]
const TMDB = {
  'filme|Fuga Mortal': [{ id: 1, title: 'Fuga Mortal', original_title: 'The Mongoose', release_date: '2026-02-01', popularity: 30 }],
  'filme|Kim Possible': [{ id: 7, title: 'Kim Possible', original_title: 'Kim Possible', release_date: '2019-02-15', genre_ids: [10751] }],
  'serie|Kim Possible': [{ id: 8, name: 'Kim Possible', original_name: 'Kim Possible', first_air_date: '2002-06-07', genre_ids: [16] }],
}

test('cada tópico vira uma decisão; a versão nem vai ao TMDB e a 2ª busca só acontece se a 1ª não bastou', async () => {
  const pedidos = []
  const tmdbBusca = async (tipo, consulta) => { pedidos.push(`${tipo}|${consulta}`); return TMDB[`${tipo}|${consulta}`] || [] }
  let andou = 0
  const r = await resolverTopicos(INDICE, { tmdbBusca, concorrencia: 2, aoAndar: (n) => { andou = n } })
  assert.equal(andou, 4)
  assert.deepEqual(r.map((d) => d.balde ?? d.obra.chave), ['filme:1', 'versao', 'sem-candidato', 'serie:8'])
  assert.ok(!pedidos.some((p) => p.includes('Psicose')))
  // "Fuga Mortal" deu a volta: "The Mongoose" não foi procurado
  assert.ok(!pedidos.includes('filme|The Mongoose'))
})

test('a fatia simulada confere a volta no índice inteiro', async () => {
  const tmdbBusca = async (tipo, consulta) => TMDB[`${tipo}|${consulta}`] || []
  const [so] = await resolverTopicos([INDICE[3]], { tmdbBusca, indice: [...INDICE, [61, 'Kim Possible - 2019', 32]] })
  // com o tópico do filme de 2019 no índice, o desenho (série) ainda volta para o tópico 60
  assert.equal(so.obra.chave, 'serie:8')
})

test('a amostra pula a ficha lenta e só para depois de 3 falhas seguidas do DubLanet', async () => {
  const fora = Object.assign(new Error('fora'), { code: 'dublanet-fora' })
  const lentas = new Set(['filme:2', 'filme:4', 'filme:5', 'filme:6'])
  const ctx = { midiaDaObra: async (chave) => { if (lentas.has(chave)) throw fora; throw new Error('TMDB 404') } }
  const obras = [1, 2, 3, 4, 5, 6, 7].map((n) => ({ chave: `filme:${n}` }))
  const r = await amostraDoLote(ctx, obras, { max: 5 })
  assert.deepEqual(r.map((a) => a.status), ['erro', 'dublanet-fora', 'erro', 'dublanet-fora', 'dublanet-fora', 'dublanet-fora'])
  // a ficha lenta não conta na amostra: o max vale para as que foram lidas
  const r2 = await amostraDoLote(ctx, obras, { max: 2 })
  assert.deepEqual(r2.map((a) => a.status), ['erro', 'dublanet-fora', 'erro'])
})

test('emParalelo mantém a ordem', async () => {
  assert.deepEqual(await emParalelo([3, 1, 2], 2, async (n) => { await new Promise((r) => setTimeout(r, n)); return n * 10 }), [30, 10, 20])
})
