/* "Juntar estúdios": os grupos que o app sugere (utils/juntarEstudios.js), com os casos reais do índice de 21/12 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { gruposParaJuntar, chaveDeGrafia } from '@/utils/juntarEstudios'

const e = (nome, obras = 1) => ({ id: nome.toLowerCase().normalize('NFD').replace(/[^\w]+/g, '-'), nome, obras })
const lista = [
  e('Iyuno Brasil', 40), e('Iyuno Brazil', 3),
  e('Scriptus Comunicação', 5), e('Scriptus Comunicações', 9),
  e('Delart', 800), e('Delart|direção_de_dublagem=Peterson Adriano', 2),
  e('Universal Cinergia', 30), e('Universal Cinergia Dubbing', 4),
  e('Audio Corp', 50), e('Audio News', 60),
  e('Wan Marc', 100), e('Herbert Richers', 900),
]

test('grafia: o mesmo nome escrito diferente vira um grupo marcado; o de mais obras fica', () => {
  const grupos = gruposParaJuntar(lista)
  const iyuno = grupos.find((g) => g.ficar.nome === 'Iyuno Brasil')
  assert.equal(iyuno.tipo, 'grafia')
  assert.equal(iyuno.marcado, true)
  assert.deepEqual(iyuno.sair.map((x) => x.nome), ['Iyuno Brazil'])
  assert.equal(grupos.find((g) => g.ficar.nome === 'Scriptus Comunicações').sair[0].nome, 'Scriptus Comunicação')
  assert.equal(grupos.find((g) => g.ficar.nome === 'Delart').tipo, 'grafia')
})

test('começo do nome: sugerido, mas desmarcado (pode ser outra empresa)', () => {
  const g = gruposParaJuntar(lista).find((x) => x.ficar.nome === 'Universal Cinergia')
  assert.equal(g.tipo, 'parecido')
  assert.equal(g.marcado, false)
})

test('nomes diferentes não viram grupo ("Audio Corp" e "Audio News"); estúdio sozinho também não', () => {
  const nomes = gruposParaJuntar(lista).flatMap((g) => [g.ficar.nome, ...g.sair.map((x) => x.nome)])
  for (const n of ['Audio Corp', 'Audio News', 'Wan Marc', 'Herbert Richers']) assert.ok(!nomes.includes(n), n)
})

test('a chave da grafia: sem acento, maiúscula, pontuação, Brasil/Brazil, plural', () => {
  assert.equal(chaveDeGrafia('Dublavídeo'), chaveDeGrafia('DUBLAVIDEO'))
  assert.equal(chaveDeGrafia('Iyuno-SDI Brazil'), chaveDeGrafia('Iyuno SDI Brasil'))
  assert.notEqual(chaveDeGrafia('Audio Corp'), chaveDeGrafia('Audio News'))
})

test('ordem: os de grafia primeiro, depois os parecidos; cada grupo com o total que muda', () => {
  const grupos = gruposParaJuntar(lista)
  assert.deepEqual([...new Set(grupos.map((g) => g.tipo))], ['grafia', 'parecido'])
  assert.equal(grupos.find((g) => g.ficar.nome === 'Iyuno Brasil').obrasQueMudam, 3)
})

test('dois estúdios num nome nunca entram num grupo', () => {
  const grupos = gruposParaJuntar([e('Delart', 800), e('Delart/Wan Marc', 1), e('Rivaton', 5), e('Rivaton e Tecnisom', 6)])
  assert.deepEqual(grupos, [])
})
