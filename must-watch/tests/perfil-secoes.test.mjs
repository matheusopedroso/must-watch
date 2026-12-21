/* Perfil e Configurações (components/perfil/secoes.js): as abas, a lateral do Perfil e o menu da foto */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { abasDeConfiguracao, itensDoMenu, itensDoPerfil, secaoDaUrl, secaoPorId } from '@/components/perfil/secoes'

test('Configurações: 7 abas na ordem; Admin só para admin', () => {
  assert.deepEqual(abasDeConfiguracao(true).map((s) => s.id), ['conta', 'importar', 'conectar', 'conteudo', 'aparencia', 'avisos', 'ajuda', 'admin'])
  assert.deepEqual(abasDeConfiguracao(false).map((s) => s.id), ['conta', 'importar', 'conectar', 'conteudo', 'aparencia', 'avisos', 'ajuda'])
  assert.equal(secaoPorId('avisos').titulo, 'Notificações') // o id ficou: é o link das notificações já enviadas
  assert.ok(abasDeConfiguracao(true).every((s) => s.titulo && s.descricao && s.icone && s.layout))
})

test('secaoDaUrl: aba conhecida; endereços antigos; admin protegido', () => {
  assert.equal(secaoDaUrl({ aba: 'importar' }).id, 'importar')
  assert.equal(secaoDaUrl({ aba: 'conteudo', parte: 'aparencia' }).id, 'aparencia') // de quando eram uma seção só
  assert.equal(secaoDaUrl({ aba: 'conteudo', abrir: 'streamings' }).id, 'conteudo')
  assert.equal(secaoDaUrl({ aba: 'admin' }, false), null)
  assert.equal(secaoDaUrl({ aba: 'admin' }, true).id, 'admin')
  assert.equal(secaoDaUrl({ aba: 'app' }), null)
  assert.equal(secaoDaUrl({}), null) // sem ?aba = o perfil
})

test('menu da foto: curto; Editar só com Google; plano e admin só para admin', () => {
  assert.deepEqual(itensDoMenu(true, true).map((i) => i.id), ['listas', 'editar', 'importar', 'configuracoes', 'plano', 'admin'])
  assert.deepEqual(itensDoMenu(false, false).map((i) => i.id), ['listas', 'importar', 'configuracoes'])
  const porId = Object.fromEntries(itensDoMenu(true).map((i) => [i.id, i]))
  assert.deepEqual(porId.editar.para, { name: 'ajustes', query: { aba: 'conta', editar: '1' } })
  assert.deepEqual(porId.importar.para, { name: 'ajustes', query: { aba: 'importar' } })
})

test('lateral do Perfil: listas, vozes, retrospectiva e Configurações; plano e admin só para admin', () => {
  assert.deepEqual(itensDoPerfil(true).map((i) => i.id), ['listas', 'comecados', 'vozes', 'retrospectiva', 'configuracoes', 'plano', 'admin'])
  assert.deepEqual(itensDoPerfil(false).map((i) => i.id), ['listas', 'comecados', 'vozes', 'retrospectiva', 'configuracoes'])
  assert.ok(itensDoPerfil(true).every((i) => i.titulo && i.descricao && i.icone && i.para))
})
