import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { executarAvisos } = require('../functions/notificacoes.js')

const AGORA = Date.UTC(2026, 9, 8, 12, 0) // quinta, 08/10/2026
const HOJE = '2026-10-08'

/*
 * Um Firestore de mentira que CONTA as consultas por coleção. É o ponto do teste: a rotina
 * lia os aparelhos de todos os inscritos antes de saber se havia algo a enviar.
 */
function bancoFalso({ inscritos, aparelhosPorUid = {} }) {
  const contagem = { avisosPush: 0, aparelhos: 0, indices: 0, gravacoes: 0 }
  const snap = (docs) => ({ docs, empty: docs.length === 0, size: docs.length })
  const doc = (id, dados) => ({ id, data: () => dados })
  return {
    contagem,
    collection(nome) {
      if (nome === 'avisosPush') {
        return { get: async () => { contagem.avisosPush += 1; return snap(inscritos.map(([id, d]) => doc(id, d))) } }
      }
      if (nome === 'indices') {
        return {
          doc: () => ({
            get: async () => { contagem.indices += 1; return { data: () => ({ episodios: {} }) } },
            set: async () => { contagem.gravacoes += 1 },
          }),
        }
      }
      if (nome === 'usuarios') {
        return {
          doc: (uid) => ({
            collection: () => ({
              get: async () => {
                contagem.aparelhos += 1
                return snap((aparelhosPorUid[uid] || []).map((t) => doc(t, { aparelho: 'celular' })))
              },
            }),
          }),
        }
      }
      throw new Error(`coleção inesperada: ${nome}`)
    },
  }
}

/* o TMDB: a série 1 tem episódio novo hoje; a 2 e a 3, não */
function fingirTmdb(comEpisodioHoje = [1]) {
  const original = globalThis.fetch
  globalThis.fetch = async (url) => {
    const id = Number(String(url).match(/\/tv\/(\d+)/)?.[1] || 0)
    const temHoje = comEpisodioHoje.includes(id)
    return {
      ok: true,
      json: async () => ({
        name: `Série ${id}`,
        poster_path: '/p.jpg',
        seasons: [{ season_number: 1, air_date: '2020-01-01' }],
        last_episode_to_air: temHoje
          ? { season_number: 2, episode_number: 5, air_date: HOJE, name: 'Novo' }
          : { season_number: 1, episode_number: 1, air_date: '2020-01-01', name: 'Velho' },
      }),
    }
  }
  return () => { globalThis.fetch = original }
}

const mensageiro = { sendEachForMulticast: async () => ({ responses: [] }) }

const inscritos = Array.from({ length: 20 }, (_, i) => [
  `u${i}`,
  { series: [{ id: i < 3 ? 1 : 2 + i }], pausadas: [] },
])
const aparelhosPorUid = Object.fromEntries(inscritos.map(([uid]) => [uid, [`tok-${uid}`]]))

test('dia sem episódio novo: nenhum aparelho é lido', async () => {
  const parar = fingirTmdb([])
  const db = bancoFalso({ inscritos, aparelhosPorUid })
  const r = await executarAvisos(db, mensageiro, null, { chaveTmdb: 'k', agora: AGORA, enviarDeVerdade: true })
  parar()
  assert.equal(r.episodios, 0)
  assert.equal(db.contagem.aparelhos, 0, 'eram 20 consultas por dia para não enviar nada')
})

test('com episódio novo: só os aparelhos de quem recebe', async () => {
  const parar = fingirTmdb([1]) // só a série 1, acompanhada por u0, u1 e u2
  const db = bancoFalso({ inscritos, aparelhosPorUid })
  const r = await executarAvisos(db, mensageiro, null, { chaveTmdb: 'k', agora: AGORA, enviarDeVerdade: true })
  parar()
  assert.equal(r.episodios, 1)
  assert.equal(db.contagem.aparelhos, 3, '3 de 20 inscritos, não os 20')
})

test('a tela do admin continua vendo os aparelhos de todos', async () => {
  const parar = fingirTmdb([])
  const db = bancoFalso({ inscritos, aparelhosPorUid })
  const r = await executarAvisos(db, mensageiro, null, {
    chaveTmdb: 'k', agora: AGORA, enviarDeVerdade: false, comRelatorioDeAparelhos: true,
  })
  parar()
  assert.equal(db.contagem.aparelhos, 20)
  assert.equal(r.dispositivos.length, 20, 'é para isso que a tela existe: conferir registro')
})

test('a mesma pessoa não é consultada duas vezes', async () => {
  // u0, u1 e u2 acompanham a mesma série; e as séries 1 e 3 saem na mesma rodada
  const juntos = [['a', { series: [{ id: 1 }, { id: 3 }], pausadas: [] }]]
  const parar = fingirTmdb([1, 3])
  const db = bancoFalso({ inscritos: juntos, aparelhosPorUid: { a: ['tok-a'] } })
  const r = await executarAvisos(db, mensageiro, null, { chaveTmdb: 'k', agora: AGORA, enviarDeVerdade: true })
  parar()
  assert.equal(r.episodios, 2, 'duas séries com episódio novo')
  assert.equal(db.contagem.aparelhos, 1, 'uma consulta, não uma por série')
})
