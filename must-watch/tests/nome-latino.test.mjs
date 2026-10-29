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

test('título original: a leitura em letras latinas com o original junto; o resto fica como está', async () => {
  const { comTransliteracao } = await import('@/utils/nomeLatino')
  assert.equal(comTransliteracao('Буратино'), 'Buratino (Буратино)')
  assert.equal(comTransliteracao('The Matrix'), 'The Matrix')
  assert.equal(comTransliteracao('千と千尋の神隠し'), '千と千尋の神隠し')
})

test('nome legível: o latino guardado do TMDB, senão o cirílico transliterado, senão o nome', async () => {
  const { lembrarNomeLatino, nomeLegivel } = await import('@/services/nomesLatinos')
  assert.equal(nomeLegivel({ nome: 'Игорь Волошин' }), 'Igor Voloshin')
  lembrarNomeLatino(80999, 'Fedor Bondarchuk')
  assert.equal(nomeLegivel({ id: 80999, nome: 'Фёдор Бондарчук' }), 'Fedor Bondarchuk')
  assert.equal(nomeLegivel({ nome: 'Guilherme Briggs' }), 'Guilherme Briggs')
  assert.equal(nomeLegivel({ nome: '宮崎駿' }), '宮崎駿')
})
