import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { abertosParaAvisar, mensagemDoEspecial, limparEnviados, executarAvisosEspeciais, contarPedidos } = require('../functions/avisosEspeciais.js')

const AGORA = Date.parse('2026-12-01T00:10:00-03:00')
const ABRIU = Date.parse('2026-12-01T00:00:00-03:00')

test('abertosParaAvisar: só os que abriram nas últimas 6 h, publicados e ainda não avisados', () => {
  const lista = [
    { slug: 'natal', titulo: 'Natal', publicada: true, publicarEm: ABRIU },
    { slug: 'ainda-nao', publicada: true, publicarEm: AGORA + 60_000 }, // ainda vai abrir
    { slug: 'rascunho', publicada: false, publicarEm: ABRIU },
    { slug: 'velho', publicada: true, publicarEm: AGORA - 7 * 3_600_000 },
    { slug: 'avisado', publicada: true, publicarEm: ABRIU },
  ]
  assert.deepEqual(abertosParaAvisar(lista, { avisado: ABRIU }, AGORA).map((e) => e.slug), ['natal'])
  // reagendado para outra hora: avisa de novo
  assert.deepEqual(abertosParaAvisar([lista[4]], { avisado: ABRIU - 86_400_000 }, AGORA).map((e) => e.slug), ['avisado'])
})

test('mensagemDoEspecial e limparEnviados', () => {
  const m = mensagemDoEspecial({ slug: 'natal', titulo: 'Natal na voz brasileira', subtitulo: '' })
  assert.equal(m.titulo, 'Já está no ar: Natal na voz brasileira')
  assert.equal(m.link, '/especial/natal')
  assert.deepEqual(limparEnviados({ a: AGORA - 31 * 86_400_000, b: AGORA }, AGORA), { b: AGORA })
})

test('executarAvisosEspeciais: avisa os aparelhos de quem pediu, uma vez', async () => {
  const gravados = {}
  const enviadosPara = []
  const docsEspeciais = [{ slug: 'natal', titulo: 'Natal', publicada: true, publicarEm: ABRIU }]
  const pedidos = { ana: { especiais: ['natal'] }, bia: { especiais: ['natal'], ativo: false } }
  const aparelhos = { ana: ['tok-1', 'tok-2'], bia: ['tok-3'] }
  const db = {
    batch: () => {
      const mudancas = []
      return { update: (ref, campos) => mudancas.push([ref, campos]), commit: async () => mudancas.forEach(([ref, campos]) => ref.aplicar(campos)) }
    },
    collection(nome) {
      return {
        where: (campo, op, valor) => ({
          get: async () => {
            if (nome === 'especiais') return { empty: false, docs: docsEspeciais.filter((e) => e.publicarEm > valor).map((e) => ({ data: () => e })) }
            const docs = Object.entries(pedidos).filter(([, d]) => d.especiais.includes(valor)).map(([id, d]) => ({
              id,
              data: () => d,
              ref: { aplicar: ({ especiais }) => { d.especiais = d.especiais.filter((s) => s !== especiais.tirar) } },
            }))
            return { size: docs.length, docs }
          },
        }),
        doc: (id) => ({
          get: async () => ({ data: () => gravados[`${nome}/${id}`] }),
          set: async (v) => { gravados[`${nome}/${id}`] = v },
          collection: () => ({ get: async () => ({ docs: (aparelhos[id] || []).map((t) => ({ id: t, data: () => ({}) })) }) }),
        }),
      }
    },
  }
  const messaging = { sendEachForMulticast: async ({ tokens }) => { enviadosPara.push(...tokens); return { successCount: tokens.length, responses: tokens.map(() => ({ success: true })) } } }
  const remover = (slug) => ({ tirar: slug })
  const r = await executarAvisosEspeciais(db, messaging, null, AGORA, remover)
  assert.deepEqual(r, { especiais: 1, enviados: 2 })
  assert.deepEqual(enviadosPara, ['tok-1', 'tok-2']) // a Bia desligou os avisos
  assert.deepEqual(gravados['indices/avisosEspeciais'], { natal: ABRIU })
  // avisados: o endereço saiu do pedido de cada um (até de quem desligou os avisos)
  assert.deepEqual(pedidos.ana.especiais, [])
  assert.deepEqual(pedidos.bia.especiais, [])
  // a rodada seguinte não repete
  assert.deepEqual(await executarAvisosEspeciais(db, messaging, null, AGORA + 900_000, remover), { especiais: 0, enviados: 0 })
  assert.equal(enviadosPara.length, 2)
})

test('contarPedidos: uma contagem por endereço válido, sem repetir, até 20', async () => {
  const consultas = []
  const db = {
    collection: () => ({
      where: (campo, op, slug) => ({ count: () => ({ get: async () => { consultas.push(slug); return { data: () => ({ count: slug === 'natal' ? 3 : 0 }) } } }) }),
    }),
  }
  assert.deepEqual(await contarPedidos(db, ['natal', 'natal', 'halloween', '../x', '']), { natal: 3, halloween: 0 })
  assert.deepEqual(consultas, ['natal', 'halloween'])
  assert.deepEqual(await contarPedidos(db, null), {})
  consultas.length = 0
  await contarPedidos(db, Array.from({ length: 30 }, (_, i) => `e${i}`))
  assert.equal(consultas.length, 20)
})
