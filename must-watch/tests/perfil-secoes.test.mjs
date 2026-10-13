/* A ordem das linhas do Perfil (components/perfil/secoes.js): tela e menu do PC leem daqui */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { itensDoPerfil, secaoPorId } from '@/components/perfil/secoes'

test('itensDoPerfil: a ordem combinada, com Administração só para admin', () => {
  assert.deepEqual(itensDoPerfil(true).map((i) => i.id),
    ['conta', 'plano', 'admin', 'vozes', 'conteudo', 'aparencia', 'retrospectiva', 'avisos', 'app', 'sobre'])
  assert.deepEqual(itensDoPerfil(false).map((i) => i.id),
    ['conta', 'plano', 'vozes', 'conteudo', 'aparencia', 'retrospectiva', 'avisos', 'app', 'sobre'])
})

test('itensDoPerfil: seção abre /ajustes?aba=…; atalho abre a própria tela', () => {
  const porId = Object.fromEntries(itensDoPerfil(true).map((i) => [i.id, i]))
  assert.deepEqual(porId.avisos.para, { name: 'ajustes', query: { aba: 'avisos' } })
  assert.deepEqual(porId.vozes.para, { name: 'vozes' })
  assert.deepEqual(porId.plano.para, { name: 'planos' })
  assert.ok(Object.values(porId).every((i) => i.titulo && i.descricao && i.icone))
  assert.equal(secaoPorId('vozes'), null) // atalho não é seção de /ajustes
})
