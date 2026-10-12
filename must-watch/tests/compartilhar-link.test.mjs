import { test } from 'node:test'
import assert from 'node:assert/strict'
import { compartilharLink } from '../src/utils/compartilharLink.js'

const dados = { titulo: 'Cidade de Deus', texto: 'Confira', url: 'https://x/titulo/filme/1' }
const abortar = () => Object.assign(new Error('fechou'), { name: 'AbortError' })

test('com a folha nativa: compartilha, com título, texto e link', async () => {
  let enviado = null
  const r = await compartilharLink(dados, { compartilhar: async (d) => { enviado = d }, copiar: async () => assert.fail() })
  assert.equal(r, 'compartilhado')
  assert.deepEqual(enviado, { title: 'Cidade de Deus', text: 'Confira', url: 'https://x/titulo/filme/1' })
})

test('fechar a folha não é erro e não copia', async () => {
  let copiou = false
  const r = await compartilharLink(dados, { compartilhar: async () => { throw abortar() }, copiar: async () => { copiou = true } })
  assert.equal(r, 'cancelado')
  assert.equal(copiou, false)
})

test('sem folha nativa, ou se ela falha: copia o link', async () => {
  const copiados = []
  const copiar = async (u) => { copiados.push(u) }
  assert.equal(await compartilharLink(dados, { compartilhar: null, copiar }), 'copiado')
  assert.equal(await compartilharLink(dados, { compartilhar: async () => { throw new Error('não permitido') }, copiar }), 'copiado')
  assert.deepEqual(copiados, [dados.url, dados.url])
})

test('nem folha nem cópia: falhou; sem link, nem tenta', async () => {
  assert.equal(await compartilharLink(dados, { compartilhar: null, copiar: async () => { throw new Error('x') } }), 'falhou')
  assert.equal(await compartilharLink({ titulo: 'x' }, { compartilhar: null, copiar: async () => assert.fail() }), 'falhou')
})

test('sem texto, a folha recebe só título e link', async () => {
  let enviado = null
  await compartilharLink({ titulo: 'T', url: 'u' }, { compartilhar: async (d) => { enviado = d }, copiar: async () => {} })
  assert.deepEqual(enviado, { title: 'T', url: 'u' })
})
