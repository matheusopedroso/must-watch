/* Falecimentos pelo Wikidata (functions/falecimentos.js): só marca quando confirma que é a mesma pessoa */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { decidirFalecimento, dataDeMorte, gravacaoDoFalecimento, mensagemDosFalecimentos } = require('../functions/falecimentos.js')

const valor = (v) => ({ mainsnak: { datavalue: { value: v } } })
const ent = ({ tmdb = null, nome = 'Fulano de Tal', dublador = true, morte = '+2026-10-12T00:00:00Z', precisao = 11 } = {}) => ({
  labels: { pt: { value: nome } },
  claims: {
    ...(tmdb ? { P4985: [valor(String(tmdb))] } : {}),
    P106: [valor({ id: dublador ? 'Q2405480' : 'Q33999' })],
    ...(morte ? { P570: [valor({ time: morte, precision: precisao })] } : {}),
  },
})

test('decidirFalecimento: marca com o TMDB igual; sem TMDB, com o nome e dublador; senão só avisa', () => {
  assert.deepEqual(decidirFalecimento('1553867', {}, ent({ tmdb: 1553867 })), { acao: 'marcar', data: '2026-10-12' })
  assert.equal(decidirFalecimento('1553867', {}, ent({ tmdb: 999 })).acao, 'avisar')
  assert.equal(decidirFalecimento('mw-fulano', { nome: 'Fulano de Tal' }, ent()).acao, 'marcar')
  assert.equal(decidirFalecimento('mw-fulano', { nome: 'Fulano de Tal' }, ent({ dublador: false })).acao, 'avisar')
  assert.equal(decidirFalecimento('mw-fulano', { nome: 'Outro Nome' }, ent()).acao, 'avisar')
  // vivo no Wikidata, ou já marcado no app: nada
  assert.equal(decidirFalecimento('1', {}, ent({ tmdb: 1, morte: null })).acao, 'nada')
  assert.equal(decidirFalecimento('1', { situacao: 'falecido' }, ent({ tmdb: 1 })).acao, 'nada')
})

test('dataDeMorte e gravação: a data com dia ou só o ano; a de antes não é trocada', () => {
  assert.deepEqual(dataDeMorte(ent({ morte: '+2020-00-00T00:00:00Z', precisao: 9 })), { morreu: true, data: '2020' })
  assert.deepEqual(dataDeMorte(ent({ morte: '+2020-05-00T00:00:00Z', precisao: 10 })), { morreu: true, data: '2020' })
  assert.deepEqual(dataDeMorte(ent({ morte: '+2020-00-00T00:00:00Z', precisao: 8 })), { morreu: true, data: null })
  assert.deepEqual(gravacaoDoFalecimento({}, '2026-10-12', 5), { situacao: 'falecido', origens: { situacao: 'wikidata', falecimento: 'wikidata' }, atualizadoEm: 5, falecimento: '2026-10-12' })
  assert.deepEqual(gravacaoDoFalecimento({ falecimento: '2026-10-11' }, '2026-10-12', 5), { situacao: 'falecido', origens: { situacao: 'wikidata' }, atualizadoEm: 5 })
})

test('mensagemDosFalecimentos: um aviso por rodada', () => {
  assert.equal(mensagemDosFalecimentos([], []), null)
  const um = mensagemDosFalecimentos([{ id: '10', nome: 'A' }], [])
  assert.equal(um.corpo, 'Marcado como falecido: A.')
  assert.equal(um.link, '/ator/10')
  const varios = mensagemDosFalecimentos([{ id: '1', nome: 'A' }, { id: '2', nome: 'B' }], [{ id: '3', nome: 'C' }])
  assert.equal(varios.corpo, 'Marcados como falecido: A, B. Para conferir: C.')
  assert.equal(varios.link, '/admin/registro')
})
