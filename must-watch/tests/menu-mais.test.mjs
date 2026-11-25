import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ABAS_BARRA } from '@/utils/aparencia'
import { abasDoCelular, ativoNoMenu, secoesDoMenu } from '@/utils/menuMais'

test('a barra do celular: Início, Busca e Dubladores, na ordem da pessoa', () => {
  assert.deepEqual(abasDoCelular(ABAS_BARRA).map((a) => a.id), ['inicio', 'busca', 'dubladores'])
  const minhas = ['dubladores', 'descobrir', 'inicio'].map((id) => ABAS_BARRA.find((a) => a.id === id))
  assert.deepEqual(abasDoCelular(minhas).map((a) => a.id), ['dubladores', 'inicio']) // tirou a Busca: não volta
})

test('o menu: as abas de fora primeiro, depois as páginas; sem repetir', () => {
  const secoes = secoesDoMenu()
  assert.equal(secoes[0].titulo, 'Para ver')
  assert.deepEqual(secoes[0].itens.map((i) => i.para), ['/novidades', '/o-que-ver'])
  const todos = secoes.flatMap((s) => s.itens.map((i) => i.para))
  assert.equal(new Set(todos).size, todos.length)
  assert.ok(todos.includes('/estudios') && todos.includes('/retrospectiva'))
  assert.ok(!todos.includes('/dubladores'), 'Dubladores é aba da barra (nov/2026)')
})

test('o botão fica aceso quando a tela aberta é do menu', () => {
  const secoes = secoesDoMenu()
  assert.ok(ativoNoMenu('/novidades', secoes))
  assert.ok(ativoNoMenu('/premios/oscar/2026', secoes))
  assert.ok(!ativoNoMenu('/listas', secoes))
  assert.ok(!ativoNoMenu('/estudio/12', secoes)) // /estudio/… não é /estudios
})

test('no PC (Ver mais): só o que não está no topo', () => {
  const todas = ABAS_BARRA.map((a) => a.id)
  assert.notEqual(secoesDoMenu(todas)[0].titulo, 'Para ver') // tudo no topo: sem "Para ver"
  const semNovidades = todas.filter((id) => id !== 'descobrir')
  assert.deepEqual(secoesDoMenu(semNovidades)[0].itens.map((i) => i.id), ['descobrir'])
})
