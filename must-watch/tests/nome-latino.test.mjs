import { test } from 'node:test'
import assert from 'node:assert/strict'
import { nomeLatino, transliterarCirilico } from '@/utils/nomeLatino'

test('cirílico → letras latinas, do jeito que os créditos em inglês escrevem', () => {
  assert.equal(transliterarCirilico('Лев Зулькарнаев'), 'Lev Zulkarnaev')
  assert.equal(transliterarCirilico('Степан Белозёров'), 'Stepan Belozyorov')
  assert.equal(transliterarCirilico('Фёдор Бондарчук'), 'Fyodor Bondarchuk')
  assert.equal(transliterarCirilico('Юлия Хлынина'), 'Yuliya Khlynina')
  assert.equal(transliterarCirilico('Щукин'), 'Shchukin')
  assert.equal(transliterarCirilico('Олександр Їжак'), 'Oleksandr Yizhak') // ucraniano
  // não é (todo) cirílico: nada a fazer
  assert.equal(transliterarCirilico('Mark Eydelshteyn'), null)
  assert.equal(transliterarCirilico('朝倉あき'), null)
  assert.equal(transliterarCirilico(''), null)
})

test('o nome do TMDB (also_known_as) vence a transliteração', () => {
  assert.equal(nomeLatino('Фёдор Бондарчук', ['Федор Бондарчук', 'Fedor Bondarchuk', 'Fyodor Sergeyevich Bondarchuk']), 'Fedor Bondarchuk')
  assert.equal(nomeLatino('Лев Зулькарнаев', []), null) // sem nenhum: a tela translitera (services/nomesLatinos.js)
})
