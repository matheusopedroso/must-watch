import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { juntarInteressados, montarMensagem, destinatarios, diasDesde, chaveEpisodio } = require('../functions/notificacoes.js')

const AGORA = Date.UTC(2026, 9, 8, 12, 0) // quinta, 08/10/2026
const doc = (id, dados) => ({ id, data: () => dados })

test('dias desde: hoje, ontem, amanhã', () => {
  assert.equal(diasDesde('2026-10-08', AGORA), 0)
  assert.equal(diasDesde('2026-10-07', AGORA), -1)
  assert.equal(diasDesde('2026-10-10', AGORA), 2)
  assert.equal(diasDesde('', AGORA), null)
})

test('junta quem acompanha: pausada fica de fora, desligado também', () => {
  const series = juntarInteressados([
    doc('ana', { series: [{ id: 1 }, { id: 2, temporada: 3 }], pausadas: [] }),
    doc('bia', { series: [{ id: 1 }, { id: 9 }], pausadas: [9] }),
    doc('caio', { ativo: false, series: [{ id: 1 }] }),
  ])
  assert.deepEqual([...series.keys()].sort(), [1, 2])
  assert.deepEqual(series.get(1).map((i) => i.uid), ['ana', 'bia'])
  assert.equal(series.get(2)[0].temporada, 3)
  assert.equal(series.has(9), false)
})

test('quem recebe: respeita a temporada acompanhada e os tipos desligados', () => {
  const ep = { serieId: 1, temporada: 3, episodio: 4, estreia: false }
  const interessados = [
    { uid: 'ana', tipo: 'serie', temporada: null, tipos: {} },
    { uid: 'bia', tipo: 'temporada', temporada: 3, tipos: {} },
    { uid: 'caio', tipo: 'temporada', temporada: 2, tipos: {} }, // outra temporada
    { uid: 'dan', tipo: 'serie', temporada: null, tipos: { episodio: false } }, // desligou
  ]
  assert.deepEqual(destinatarios(ep, interessados), ['ana', 'bia'])
  // na estreia vale o tipo "estreia", não "episodio"
  assert.deepEqual(destinatarios({ ...ep, episodio: 1, estreia: true }, interessados), ['ana', 'bia', 'dan'])
})

test('texto do aviso: episódio, estreia da série, da temporada e temporada completa', () => {
  const base = { serie: 'Severance', temporada: 2, episodio: 5, nome: 'Trojan' }
  assert.deepEqual(montarMensagem({ ...base, estreia: false }), { titulo: 'Severance', corpo: 'Episódio novo: T2 · E5 · Trojan' })
  assert.equal(montarMensagem({ ...base, temporada: 1, episodio: 1, estreia: true }).corpo, 'A série estreou.')
  assert.equal(montarMensagem({ ...base, episodio: 1, estreia: true }).corpo, 'A temporada 2 estreou.')
  assert.equal(montarMensagem({ ...base, estreia: true, temporadaInteira: true }).corpo, 'Temporada 2 completa já está no ar.')
})

test('chave do episódio não repete aviso', () => {
  assert.equal(chaveEpisodio({ serieId: 1399, temporada: 2, episodio: 5 }), '1399:s2e5')
})

/* ── a rotina inteira, com um Firestore e um FCM de mentira ── */
const { executarAvisos } = require('../functions/notificacoes.js')

function bancoFalso({ inscritos, enviados = {}, aparelhos = {} }) {
  const gravado = { enviados: null }
  const colecao = (nome) => {
    if (nome === 'avisosPush') {
      return { get: async () => ({ empty: !inscritos.length, size: inscritos.length, docs: inscritos }) }
    }
    if (nome === 'indices') {
      return {
        doc: () => ({
          get: async () => ({ data: () => ({ episodios: enviados }) }),
          set: async (d) => { gravado.enviados = d },
        }),
      }
    }
    if (nome === 'usuarios') {
      return {
        doc: (uid) => ({
          collection: () => ({ get: async () => ({ docs: (aparelhos[uid] || []).map((t) => ({ id: t, data: () => ({ aparelho: 'Android', criadoEm: 1 }), ref: { delete: async () => {} } })) }) }),
        }),
      }
    }
    throw new Error('coleção inesperada: ' + nome)
  }
  return {
    db: { collection: colecao, collectionGroup: () => ({ where: () => ({ get: async () => ({ docs: [] }) }) }) },
    gravado,
  }
}

const serieTmdb = (id, ep) => ({
  id, name: 'Série ' + id, backdrop_path: '/b.jpg', poster_path: '/p.jpg',
  seasons: [{ season_number: ep.season_number, air_date: '2026-01-01' }],
  last_episode_to_air: ep,
})

test('rotina: o aviso leva pôster, botões, etiqueta e urgência alta', async () => {
  const originalFetch = globalThis.fetch
  globalThis.fetch = async () => ({
    ok: true,
    json: async () => serieTmdb(10, { season_number: 2, episode_number: 5, name: 'Trojan', air_date: '2026-10-07', still_path: '/s.jpg' }),
  })
  try {
    let enviada = null
    const messaging = {
      sendEachForMulticast: async (m) => {
        enviada = m
        return { successCount: m.tokens.length, responses: m.tokens.map(() => ({ success: true })) }
      },
    }
    const f = bancoFalso({
      inscritos: [doc('ana', { series: [{ id: 10 }], pausadas: [], tipos: {} })],
      aparelhos: { ana: ['t1'] },
    })
    await executarAvisos(f.db, messaging, null, { chaveTmdb: 'x', agora: AGORA, enviarDeVerdade: true })

    assert.equal(enviada.data.icone, 'https://image.tmdb.org/t/p/w185/p.jpg', 'pôster vira o ícone')
    assert.equal(enviada.data.acoes, '1', 'episódio comum tem os botões')
    assert.equal(enviada.data.tag, '/episodio/10/2/5', 'etiqueta própria do episódio')
    assert.equal(enviada.webpush.headers.Urgency, 'high', 'sem isso o Android segura o aviso')
    assert.equal(enviada.webpush.notification.badge, '/badge-96.png', 'badge monocromático')
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('rotina: avisa quem acompanha, não repete e respeita o modo "só conferir"', async () => {
  const ontem = '2026-10-07'
  const originalFetch = globalThis.fetch
  let consultasTmdb = 0
  globalThis.fetch = async (url) => {
    consultasTmdb++
    const id = Number(/\/tv\/(\d+)/.exec(url)[1])
    return { ok: true, json: async () => serieTmdb(id, { season_number: 2, episode_number: 5, name: 'Trojan', air_date: ontem, still_path: '/s.jpg' }) }
  }
  try {
    // duas pessoas acompanhando a MESMA série: tem que dar 1 consulta ao TMDB, não 2
    const inscritos = [
      doc('ana', { series: [{ id: 10 }], pausadas: [], tipos: {} }),
      doc('bia', { series: [{ id: 10 }], pausadas: [], tipos: {} }),
    ]
    const enviadosPorToken = []
    const messaging = {
      sendEachForMulticast: async ({ tokens }) => {
        enviadosPorToken.push(...tokens)
        return { successCount: tokens.length, responses: tokens.map(() => ({ success: true })) }
      },
    }

    // 1) só conferir: não envia nada e não grava
    const f1 = bancoFalso({ inscritos, aparelhos: { ana: ['t1'], bia: ['t2'] } })
    const previa = await executarAvisos(f1.db, messaging, null, { chaveTmdb: 'x', agora: AGORA })
    assert.equal(previa.episodios, 1)
    assert.equal(previa.enviados, 0)
    assert.equal(previa.avisos[0].pessoas, 2)
    assert.equal(previa.avisos[0].link, '/episodio/10/2/5')
    assert.equal(f1.gravado.enviados, null)
    assert.equal(consultasTmdb, 1, 'uma consulta ao TMDB por série, não por pessoa')

    // 2) enviando de verdade
    consultasTmdb = 0
    const f2 = bancoFalso({ inscritos, aparelhos: { ana: ['t1'], bia: ['t2', 't3'] } })
    const r = await executarAvisos(f2.db, messaging, null, { chaveTmdb: 'x', agora: AGORA, enviarDeVerdade: true })
    assert.equal(r.enviados, 3, 'três aparelhos')
    assert.deepEqual(enviadosPorToken.sort(), ['t1', 't2', 't3'])
    assert.ok(f2.gravado.enviados.episodios['10:s2e5'], 'guarda que já avisou')

    // 3) rodando de novo: não repete
    const f3 = bancoFalso({ inscritos, enviados: { '10:s2e5': AGORA }, aparelhos: { ana: ['t1'] } })
    const r3 = await executarAvisos(f3.db, messaging, null, { chaveTmdb: 'x', agora: AGORA, enviarDeVerdade: true })
    assert.equal(r3.episodios, 0)
    assert.equal(r3.enviados, 0)
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('rotina: episódio antigo ou futuro não vira aviso', async () => {
  const originalFetch = globalThis.fetch
  const comData = (data) => async () => ({ ok: true, json: async () => serieTmdb(10, { season_number: 1, episode_number: 2, air_date: data }) })
  const messaging = { sendEachForMulticast: async () => ({ successCount: 0, responses: [] }) }
  const inscritos = [doc('ana', { series: [{ id: 10 }], pausadas: [] })]
  try {
    globalThis.fetch = comData('2026-09-20') // velho
    assert.equal((await executarAvisos(bancoFalso({ inscritos }).db, messaging, null, { chaveTmdb: 'x', agora: AGORA })).episodios, 0)
    globalThis.fetch = comData('2026-10-20') // ainda não saiu
    assert.equal((await executarAvisos(bancoFalso({ inscritos }).db, messaging, null, { chaveTmdb: 'x', agora: AGORA })).episodios, 0)
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('rotina: "repetir" reenvia o episódio que já tinha sido avisado (botão de teste do admin)', async () => {
  const originalFetch = globalThis.fetch
  globalThis.fetch = async () => ({ ok: true, json: async () => serieTmdb(10, { season_number: 2, episode_number: 5, air_date: '2026-10-07' }) })
  const messaging = { sendEachForMulticast: async ({ tokens }) => ({ successCount: tokens.length, responses: tokens.map(() => ({ success: true })) }) }
  const inscritos = [doc('ana', { series: [{ id: 10 }], pausadas: [] })]
  const jaFoi = { '10:s2e5': AGORA }
  try {
    // sem repetir: não manda de novo
    const normal = await executarAvisos(bancoFalso({ inscritos, enviados: jaFoi }).db, messaging, null, { chaveTmdb: 'x', agora: AGORA })
    assert.equal(normal.episodios, 0)
    // com repetir: manda
    const forcado = await executarAvisos(
      bancoFalso({ inscritos, enviados: jaFoi, aparelhos: { ana: ['t1'] } }).db,
      messaging, null, { chaveTmdb: 'x', agora: AGORA, enviarDeVerdade: true, repetir: true },
    )
    assert.equal(forcado.episodios, 1)
    assert.equal(forcado.enviados, 1)
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('relatório lista os aparelhos: quem recebeu, quem falhou e com qual erro', async () => {
  const originalFetch = globalThis.fetch
  globalThis.fetch = async () => ({ ok: true, json: async () => serieTmdb(10, { season_number: 1, episode_number: 3, air_date: '2026-10-08' }) })
  const inscritos = [doc('ana', { series: [{ id: 10 }], pausadas: [] })]
  // o primeiro aparelho recebe; o segundo o FCM recusa
  const messaging = {
    sendEachForMulticast: async ({ tokens }) => ({
      successCount: 1,
      responses: tokens.map((t, i) => (i === 0
        ? { success: true }
        : { success: false, error: { code: 'messaging/registration-token-not-registered' } })),
    }),
  }
  try {
    const r = await executarAvisos(
      bancoFalso({ inscritos, aparelhos: { ana: ['tokenPC', 'tokenCelular'] } }).db,
      messaging, null, { chaveTmdb: 'x', agora: AGORA, enviarDeVerdade: true },
    )
    assert.equal(r.dispositivos.length, 2)
    assert.equal(r.dispositivos[0].ok, true)
    assert.equal(r.dispositivos[1].ok, false)
    assert.match(r.dispositivos[1].erro, /not-registered/)
    assert.equal(r.removidos, 1, 'o token recusado é apagado')
    assert.ok(r.dispositivos[0].token.endsWith('…'), 'o token aparece cortado no relatório')
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('tela do admin: lista os aparelhos também no modo "só conferir" (ok = null, nada enviado)', async () => {
  const originalFetch = globalThis.fetch
  globalThis.fetch = async () => ({ ok: true, json: async () => serieTmdb(10, { season_number: 1, episode_number: 3, air_date: '2026-10-08' }) })
  const messaging = { sendEachForMulticast: async () => { throw new Error('não devia enviar no modo conferir') } }
  try {
    const r = await executarAvisos(
      bancoFalso({ inscritos: [doc('ana', { series: [{ id: 10 }], pausadas: [] })], aparelhos: { ana: ['tokenPC'] } }).db,
      // comRelatorioDeAparelhos: é a tela do admin; a rotina diária não lê aparelho à toa
      messaging, null, { chaveTmdb: 'x', agora: AGORA, comRelatorioDeAparelhos: true },
    )
    assert.equal(r.enviados, 0)
    assert.deepEqual(r.dispositivos.map((d) => [d.aparelho, d.ok]), [['Android', null]])
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('tela do admin: explica por que cada série foi descartada, e lista os aparelhos mesmo sem nada a enviar', async () => {
  const originalFetch = globalThis.fetch
  // série 10: último episódio velho; série 20: sem episódio no ar
  globalThis.fetch = async (url) => {
    const id = Number(/\/tv\/(\d+)/.exec(url)[1])
    if (id === 20) return { ok: true, json: async () => ({ id, name: 'Sem nada', seasons: [] }) }
    return { ok: true, json: async () => serieTmdb(10, { season_number: 1, episode_number: 2, air_date: '2026-09-01' }) }
  }
  const messaging = { sendEachForMulticast: async () => { throw new Error('não devia enviar') } }
  try {
    const r = await executarAvisos(
      bancoFalso({ inscritos: [doc('ana', { series: [{ id: 10 }, { id: 20 }], pausadas: [] })], aparelhos: { ana: ['tokenCelular'] } }).db,
      messaging, null, { chaveTmdb: 'x', agora: AGORA, comRelatorioDeAparelhos: true },
    )
    assert.equal(r.episodios, 0)
    assert.equal(r.series_conferidas.length, 2)
    assert.match(r.series_conferidas[0].motivo, /fora da janela/)
    assert.match(r.series_conferidas[1].motivo, /não tem episódio no ar/)
    // o essencial: mesmo sem nada a enviar, dá para ver se o aparelho está registrado
    assert.deepEqual(r.dispositivos.map((d) => [d.aparelho, d.ok]), [['Android', null]])
  } finally {
    globalThis.fetch = originalFetch
  }
})

/* ── dubladores seguidos ── */
const { juntarSeguidores, novasDoDublador, mensagemDeDublagens } = require('../functions/notificacoes.js')

test('dubladores: quem segue, sem quem desligou o tipo; títulos novos na janela; o texto', () => {
  const seguidores = juntarSeguidores([
    doc('ana', { dubladores: ['7339', '7339', 'mw-bia'] }),
    doc('bia', { dubladores: ['7339'], tipos: { dublagem: false } }),
    doc('caio', { ativo: false, dubladores: ['7339'] }),
  ])
  assert.deepEqual([...seguidores.entries()], [['7339', ['ana']], ['mw-bia', ['ana']]])

  const dia = 86_400_000
  const novas = novasDoDublador({ obras: {
    'filme:1|a': { chave: 'filme:1', titulo: 'Duna', personagem: 'Paul', adicionadoEm: AGORA - dia },
    'filme:1|b': { chave: 'filme:1', titulo: 'Duna', personagem: 'Outro', adicionadoEm: AGORA - dia },
    'serie:2|a': { chave: 'serie:2', titulo: 'Dark', adicionadoEm: AGORA - 3600_000 },
    'filme:3|a': { chave: 'filme:3', titulo: 'Velho', adicionadoEm: AGORA - 5 * dia },
    'filme:4|a': { chave: 'filme:4', titulo: 'Sem data' },
  } }, AGORA)
  assert.deepEqual(novas.map((n) => n.chave), ['serie:2', 'filme:1'])
  assert.deepEqual(mensagemDeDublagens('Wendel', novas.slice(1)), { titulo: 'Wendel', corpo: 'Nova dublagem: Duna (Paul)' })
  assert.equal(mensagemDeDublagens('Wendel', [...novas, { titulo: 'X' }]).corpo, '3 novas dublagens: Dark, Duna e mais 1')
})

test('rotina: avisa quem segue o dublador, uma vez por dublador, sem repetir', async () => {
  const dia = 86_400_000
  const inscritos = [doc('ana', { series: [], dubladores: ['7339'], tipos: {} })]
  const dubladorDoc = { nome: 'Wendel Bezerra', obras: {
    'filme:1|a': { chave: 'filme:1', titulo: 'Duna', personagem: 'Paul', poster: '/d.jpg', dubladorFoto: '/w.jpg', adicionadoEm: AGORA - dia },
    'serie:2|a': { chave: 'serie:2', titulo: 'Dark', adicionadoEm: AGORA - 3600_000 },
  } }
  const comDubladores = (f) => {
    const original = f.db.collection
    f.db.collection = (nome) => (nome === 'dubladores'
      ? { doc: () => ({ get: async () => ({ exists: true, data: () => dubladorDoc }) }) }
      : original(nome))
    return f
  }
  const mensagens = []
  const messaging = { sendEachForMulticast: async (m) => { mensagens.push(m); return { successCount: m.tokens.length, responses: m.tokens.map(() => ({ success: true })) } } }

  const f = comDubladores(bancoFalso({ inscritos, aparelhos: { ana: ['t1'] } }))
  const r = await executarAvisos(f.db, messaging, null, { chaveTmdb: 'x', agora: AGORA, enviarDeVerdade: true })
  assert.equal(r.episodios, 1)
  assert.equal(mensagens.length, 1, 'um aviso por dublador, não um por título')
  assert.equal(mensagens[0].notification.title, 'Wendel Bezerra')
  assert.equal(mensagens[0].notification.body, '2 novas dublagens: Dark, Duna')
  assert.equal(mensagens[0].data.link, 'https://mustwatch.com.br/ator/7339') // completo: abre o endereço oficial
  assert.equal(mensagens[0].data.icone, 'https://image.tmdb.org/t/p/w185/w.jpg')
  assert.ok(f.gravado.enviados.dublagens['7339|filme:1'])

  // de novo, com o registro: nada sai
  mensagens.length = 0
  const f2 = comDubladores(bancoFalso({ inscritos, aparelhos: { ana: ['t1'] } }))
  f2.db.collection = ((original) => (nome) => (nome === 'indices'
    ? { doc: () => ({ get: async () => ({ data: () => ({ episodios: {}, dublagens: f.gravado.enviados.dublagens }) }), set: async () => {} }) }
    : original(nome)))(f2.db.collection)
  const r2 = await executarAvisos(f2.db, messaging, null, { chaveTmdb: 'x', agora: AGORA, enviarDeVerdade: true })
  assert.equal(r2.episodios, 0)
  assert.equal(mensagens.length, 0)
})
