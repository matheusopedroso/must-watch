import { test } from 'node:test'
import assert from 'node:assert/strict'
import { dadosPublicos } from '../cloudflare/borda.js'
import borda from '../cloudflare/borda.js'
import { camposDoFirestore, indiceDoCaminho, indicePublico, respostaDaBorda } from '../src/utils/dadosPublicos.js'
import { _reiniciarBorda, ignorarBorda, lerIndicePelaBorda } from '../src/services/borda.js'

// um documento como a REST do Firestore devolve (os tipos que os índices abertos usam de verdade)
const documentoRest = {
  name: 'projects/filmtoday-1276/databases/(default)/documents/indices/tema',
  fields: {
    modo: { stringValue: 'forcar' },
    ate: { nullValue: null },
    em: { integerValue: '1763900000000' },
    escala: { doubleValue: 1.5 },
    ligado: { booleanValue: true },
    especiais: { mapValue: { fields: { natal: { stringValue: 'natal-2026' }, vazio: { mapValue: {} } } } },
    agenda: { arrayValue: { values: [{ integerValue: '1' }, { mapValue: { fields: { a: { booleanValue: false } } } }] } },
    lista: { arrayValue: {} },
    quando: { timestampValue: '2026-11-24T12:00:00Z' },
  },
}

test('a conversão da REST dá o mesmo dado que o snap.data() do SDK', () => {
  assert.deepEqual(camposDoFirestore(documentoRest.fields), {
    modo: 'forcar', ate: null, em: 1763900000000, escala: 1.5, ligado: true,
    especiais: { natal: 'natal-2026', vazio: {} },
    agenda: [1, { a: false }], lista: [],
    quando: Date.parse('2026-11-24T12:00:00Z'),
  })
  assert.deepEqual(camposDoFirestore(undefined), {})
})

test('só os índices que as regras abrem (firestore.rules → indices)', () => {
  for (const id of ['planos', 'obrasDubladas', 'redublagens', 'pessoasDesativadas', 'legendas', 'tema', 'dubladoresBusca', 'dubladoresBusca-1', 'creditosFicha-12']) {
    assert.equal(indicePublico(id), true, id)
  }
  for (const id of ['pessoasLocais', 'apelidosDublagem', 'copiaSeguranca', 'pendencias', 'dubladoresBusca-x', 'creditosFicha-123', '']) {
    assert.equal(indicePublico(id), false, id)
  }
  assert.equal(indiceDoCaminho('/dados/indices/tema'), 'tema')
  assert.equal(indiceDoCaminho('/dados/indices/pessoasLocais'), null)
  assert.equal(indiceDoCaminho('/dados/indices/tema/../x'), null)
  assert.equal(indiceDoCaminho('/dados/dublagens/filme:1'), null) // etapa 2 ainda não
})

/* o Worker, com o Firestore e o cache de mentira */
function cenario(resposta = () => new Response(JSON.stringify(documentoRest), { status: 200 })) {
  const pedidos = []
  const guardadas = new Map()
  const tarefas = []
  const opcoes = {
    buscar: async (url) => { pedidos.push(url); return resposta(url) },
    cache: { match: async (r) => guardadas.get(r.url)?.clone(), put: async (r, resp) => { guardadas.set(r.url, resp) } },
    esperar: (p) => tarefas.push(p),
  }
  return { pedidos, guardadas, tarefas, opcoes }
}
const pedido = (caminho, init) => new Request(`https://mustwatch.com.br${caminho}`, init)

test('borda: lê o Firestore 1 vez e serve as próximas do cache (o "?" não fura)', async () => {
  const c = cenario()
  const r1 = await dadosPublicos(pedido('/dados/indices/tema'), c.opcoes)
  await Promise.all(c.tarefas)
  assert.equal(r1.status, 200)
  assert.match(r1.headers.get('content-type'), /application\/json/)
  assert.equal(r1.headers.get('cache-control'), 'public, max-age=300') // o navegador guarda pouco
  const corpo = await r1.json()
  assert.equal(corpo.borda, 1)
  assert.equal(corpo.existe, true)
  assert.equal(corpo.dados.modo, 'forcar')
  assert.equal(c.pedidos.length, 1)
  assert.match(c.pedidos[0], /documents\/indices\/tema\?key=/)
  // a cópia da borda vale 1 hora
  assert.equal(c.guardadas.get('https://mustwatch.com.br/dados/indices/tema').headers.get('cache-control'), 'public, max-age=3600')

  const r2 = await dadosPublicos(pedido('/dados/indices/tema?x=1'), c.opcoes)
  assert.equal((await r2.json()).dados.modo, 'forcar')
  assert.equal(c.pedidos.length, 1) // sem nova leitura
})

test('borda: documento que não existe (guarda 10 min), índice fechado, erro do banco (não guarda)', async () => {
  const ausente = cenario(() => new Response('{}', { status: 404 }))
  const r = await dadosPublicos(pedido('/dados/indices/redublagens'), ausente.opcoes)
  await Promise.all(ausente.tarefas)
  assert.deepEqual(await r.json(), respostaDaBorda(null))
  assert.equal([...ausente.guardadas.values()][0].headers.get('cache-control'), 'public, max-age=600')

  const fechado = cenario()
  assert.equal((await dadosPublicos(pedido('/dados/indices/pessoasLocais'), fechado.opcoes)).status, 404)
  assert.equal(fechado.pedidos.length, 0)
  assert.equal((await dadosPublicos(pedido('/dados/indices/tema', { method: 'POST' }), fechado.opcoes)).status, 405)

  for (const status of [403, 429, 500]) {
    const ruim = cenario(() => new Response('{}', { status }))
    const resposta = await dadosPublicos(pedido('/dados/indices/tema'), ruim.opcoes)
    assert.equal(resposta.status, 502)
    assert.equal(ruim.guardadas.size, 0)
  }
  const semRede = cenario(() => { throw new Error('rede') })
  assert.equal((await dadosPublicos(pedido('/dados/indices/tema'), semRede.opcoes)).status, 502)
})

test('a rota /dados/ do Worker chega ao handler', async () => {
  const r = await borda.fetch(pedido('/dados/indices/pessoasLocais'), {}, { waitUntil() {} })
  assert.equal(r.status, 404) // fechado: nem chega a ler
})

test('os outros arquivos de /dados/ seguem para o site (titulos-populares.json não é da borda)', async () => {
  const original = globalThis.fetch
  const pedidos = []
  globalThis.fetch = async (r) => { pedidos.push(new URL(r.url || r).pathname); return new Response('[]', { status: 200 }) }
  try {
    const r = await borda.fetch(pedido('/dados/titulos-populares.json'), {}, { waitUntil() {} })
    assert.equal(r.status, 200)
    assert.deepEqual(pedidos, ['/dados/titulos-populares.json'])
  } finally {
    globalThis.fetch = original
  }
})

/* o lado do app */
test('app: usa a borda; se ela falhar (ou vier o index.html), devolve null e não insiste na sessão', async () => {
  _reiniciarBorda()
  const ativa = () => true
  const ok = await lerIndicePelaBorda('tema', {
    ativa,
    buscar: async (url) => {
      assert.equal(url, '/dados/indices/tema')
      return new Response(JSON.stringify(respostaDaBorda({ modo: 'auto' })), { headers: { 'content-type': 'application/json' } })
    },
  })
  assert.deepEqual(ok, { existe: true, dados: { modo: 'auto' } })
  assert.deepEqual(await lerIndicePelaBorda('legendas', {
    ativa, buscar: async () => new Response(JSON.stringify(respostaDaBorda(null)), { headers: { 'content-type': 'application/json' } }),
  }), { existe: false, dados: null })

  // índice fechado: nem tenta
  let tentou = false
  assert.equal(await lerIndicePelaBorda('pessoasLocais', { ativa, buscar: async () => { tentou = true } }), null)
  assert.equal(tentou, false)

  // sem o Worker, o Hosting devolve o index.html com 200: não é resposta da borda
  const html = await lerIndicePelaBorda('tema', { buscar: async () => new Response('<!doctype html>', { headers: { 'content-type': 'text/html' } }) })
  assert.equal(html, null)
  // e daí em diante, nesta sessão, nem tenta mais (vai direto ao banco)
  let pedidos = 0
  assert.equal(await lerIndicePelaBorda('planos', { buscar: async () => { pedidos++ } }), null)
  assert.equal(pedidos, 0)
  _reiniciarBorda()
})

test('app: o admin não usa a borda (vê na hora o que gravou)', async () => {
  _reiniciarBorda()
  ignorarBorda(true)
  let pedidos = 0
  assert.equal(await lerIndicePelaBorda('tema', { buscar: async () => { pedidos++ } }), null)
  assert.equal(pedidos, 0)
  _reiniciarBorda()
})

test('a lista aberta é a mesma das regras (firestore.rules → indices/{indiceId})', async () => {
  const { readFile } = await import('node:fs/promises')
  const regras = await readFile(new URL('../firestore.rules', import.meta.url), 'utf8')
  const bloco = regras.slice(regras.indexOf('match /indices/{indiceId}'))
  const lista = /indiceId in \[([^\]]+)\]/.exec(bloco)[1].split(',').map((s) => s.trim().replace(/'/g, ''))
  for (const id of lista) assert.equal(indicePublico(id), true, id)
  assert.match(bloco, /indiceId\.matches\('\(creditosFicha\|dubladoresBusca\)\(-\[0-9\]\+\)\?'\)/)
})

/* etapa 2: os documentos das páginas abertas */
test('etapa 2: só as coleções abertas e ids válidos', async () => {
  const { documentoDoCaminho, documentoPublico, estudioDoCaminho, caminhoDoDocumento } = await import('../src/utils/dadosPublicos.js')
  assert.deepEqual(documentoDoCaminho(caminhoDoDocumento('dublagens', 'filme:603')), { colecao: 'dublagens', id: 'filme:603' })
  assert.deepEqual(documentoDoCaminho('/dados/doc/dubladores/mw-fulano-de-tal'), { colecao: 'dubladores', id: 'mw-fulano-de-tal' })
  assert.deepEqual(documentoDoCaminho('/dados/doc/atoresDublados/17605'), { colecao: 'atoresDublados', id: '17605' })
  for (const ruim of ['/dados/doc/usuarios/123', '/dados/doc/dublagens/filme:abc', '/dados/doc/dublagens/jogo:1', '/dados/doc/pessoas/../x', '/dados/doc/pessoas/%E0%A4%A']) {
    assert.equal(documentoDoCaminho(ruim), null, ruim)
  }
  assert.equal(documentoPublico('vinculos', '1'), false)
  assert.equal(estudioDoCaminho('/dados/estudio/delart'), 'delart')
  assert.equal(estudioDoCaminho('/dados/estudio/Delart'), null)
})

test('etapa 2, borda: repassa a REST como veio (sem converter), guarda 6 h (era 1 h até 14/12/2026); o que não existe, 10 min', async () => {
  const { documentosPublicos } = await import('../cloudflare/borda.js')
  const rest = JSON.stringify({ name: 'x', fields: { nome: { stringValue: 'Mauro Ramos' } } })
  const c = cenario(() => new Response(rest, { status: 200 }))
  const r = await documentosPublicos(pedido('/dados/doc/dubladores/12345'), c.opcoes)
  await Promise.all(c.tarefas)
  assert.equal(r.headers.get('x-borda'), '1')
  assert.equal(r.headers.get('x-existe'), '1')
  assert.equal(await r.text(), rest)
  assert.match(c.pedidos[0], /documents\/dubladores\/12345\?key=/)
  assert.equal([...c.guardadas.values()][0].headers.get('cache-control'), 'public, max-age=21600')
  await documentosPublicos(pedido('/dados/doc/dubladores/12345?x=2'), c.opcoes)
  assert.equal(c.pedidos.length, 1, 'a segunda vem do cache')

  const ausente = cenario(() => new Response('{"error":{}}', { status: 404 }))
  const r2 = await documentosPublicos(pedido('/dados/doc/dublagens/filme:1'), ausente.opcoes)
  await Promise.all(ausente.tarefas)
  assert.equal(r2.headers.get('x-existe'), '0')
  assert.equal([...ausente.guardadas.values()][0].headers.get('cache-control'), 'public, max-age=600')

  const ruim = cenario(() => new Response('{}', { status: 429 }))
  assert.equal((await documentosPublicos(pedido('/dados/doc/dublagens/filme:1'), ruim.opcoes)).status, 502)
  assert.equal(ruim.guardadas.size, 0)

  const partes = cenario(() => new Response('{"documents":[]}', { status: 200 }))
  await documentosPublicos(pedido('/dados/estudio/delart'), partes.opcoes)
  assert.match(partes.pedidos[0], /estudiosObras\/delart\/partes\?pageSize=300&key=/)
  assert.equal((await documentosPublicos(pedido('/dados/doc/usuarios/1'), partes.opcoes)).status, 404)
})

test('etapa 2, app: converte no navegador; sem o carimbo da borda (index.html), cai no banco', async () => {
  const { lerDocumentoPelaBorda, lerPartesDoEstudioPelaBorda } = await import('../src/services/borda.js')
  _reiniciarBorda()
  const ativa = () => true
  const resposta = (corpo, existe = '1') => async () => new Response(JSON.stringify(corpo), { headers: { 'content-type': 'application/json', 'x-borda': '1', 'x-existe': existe } })
  assert.deepEqual(await lerDocumentoPelaBorda('dubladores', '12345', { ativa, buscar: resposta({ fields: { nome: { stringValue: 'Mauro' }, obras: { mapValue: { fields: { a: { mapValue: { fields: { ano: { integerValue: '1999' } } } } } } } } }) }),
    { existe: true, dados: { nome: 'Mauro', obras: { a: { ano: 1999 } } } })
  assert.deepEqual(await lerDocumentoPelaBorda('dublagens', 'filme:1', { ativa, buscar: resposta({}, '0') }), { existe: false, dados: null })
  assert.deepEqual(await lerPartesDoEstudioPelaBorda('delart', { ativa, buscar: resposta({ documents: [{ fields: { nome: { stringValue: 'Delart' } } }] }) }), [{ nome: 'Delart' }])
  assert.equal(await lerDocumentoPelaBorda('usuarios', '1', { ativa, buscar: resposta({}) }), null, 'coleção fechada nem tenta')
  assert.equal(await lerDocumentoPelaBorda('pessoas', '1', { buscar: async () => new Response('<!doctype html>', { headers: { 'content-type': 'text/html' } }) }), null)
  _reiniciarBorda()
})

test('a lista de estúdios (indices/estudios) é aberta e vai pela borda (30/12/2026)', async () => {
  const { indicePublico, indiceDoCaminho } = await import('@/utils/dadosPublicos')
  assert.equal(indicePublico('estudios'), true)
  assert.equal(indiceDoCaminho('/dados/indices/estudios'), 'estudios')
})
