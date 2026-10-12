/* Importar do Letterboxd: juntar os CSVs, nota, data, escolher no TMDB, virar histórico (utils/letterboxd.js) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  completarExistente, csvQueInteressa, dataDoLetterboxd, escolherFilme, filmesDoLetterboxd, filmesDosCsvs,
  itemImportado, normalizarTitulo, notaParaEstrelas, tipoDoCsv,
} from '@/utils/letterboxd'

const dia = (t) => dataDoLetterboxd(t)

test('csvQueInteressa: os três CSVs, fora das pastas de apagados/curtidos', () => {
  assert.ok(csvQueInteressa('watched.csv'))
  assert.ok(csvQueInteressa('Diary.csv'))
  assert.ok(csvQueInteressa('letterboxd-fulano-2026/ratings.csv'))
  assert.ok(!csvQueInteressa('deleted/watched.csv'))
  assert.ok(!csvQueInteressa('likes/films.csv'))
  assert.ok(!csvQueInteressa('orphaned/diary.csv'))
  assert.ok(!csvQueInteressa('watchlist.csv'))
})

test('data e nota', () => {
  assert.equal(new Date(dia('2023-07-14')).getDate(), 14)
  assert.equal(new Date(dia('2023-07-14')).getHours(), 12)
  assert.equal(dia(''), null)
  assert.equal(dia('2023-07'), null)
  assert.equal(notaParaEstrelas('4.5'), 5)
  assert.equal(notaParaEstrelas('3.5'), 4)
  assert.equal(notaParaEstrelas('0.5'), 1)
  assert.equal(notaParaEstrelas('3'), 3)
  assert.equal(notaParaEstrelas(''), null)
  assert.equal(notaParaEstrelas('0'), null)
})

test('normalizarTitulo: sem acento, pontuação e com & = and', () => {
  assert.equal(normalizarTitulo('Amélie'), 'amelie')
  assert.equal(normalizarTitulo('Mr. & Mrs. Smith'), 'mr and mrs smith')
  assert.equal(normalizarTitulo('  Se7en!  '), 'se7en')
})

test('filmesDoLetterboxd: junta por nome + ano; data do diário; nota de ratings', () => {
  const filmes = filmesDoLetterboxd({
    watched: [
      { Date: '2020-01-05', Name: 'Alien', Year: '1979' },
      { Date: '2021-03-01', Name: 'Heat', Year: '1995' },
      { Date: '2022-01-01', Name: 'Alien', Year: '1979' }, // repetido: fica a data maior
      { Date: '2022-01-01', Name: '', Year: '' },          // linha vazia: ignorada
    ],
    ratings: [{ Date: '2020-01-06', Name: 'Alien', Year: '1979', Rating: '4.5' }],
    diary: [
      { Date: '2023-02-10', Name: 'Heat', Year: '1995', Rating: '3', 'Watched Date': '2023-02-09' },
      { Date: '2019-01-01', Name: 'Heat', Year: '1995', Rating: '5', 'Watched Date': '2018-12-31' }, // mais antiga: não manda
      { Date: '2024-05-01', Name: 'Paris, Texas', Year: '1984', Rating: '', 'Watched Date': '2024-04-30' },
    ],
  })
  const por = Object.fromEntries(filmes.map((f) => [f.nome, f]))
  assert.equal(filmes.length, 3)
  assert.deepEqual(por.Alien, { nome: 'Alien', ano: 1979, nota: 5, quando: dia('2022-01-01') })
  assert.deepEqual(por.Heat, { nome: 'Heat', ano: 1995, nota: 3, quando: dia('2023-02-09') })
  assert.deepEqual(por['Paris, Texas'], { nome: 'Paris, Texas', ano: 1984, nota: null, quando: dia('2024-04-30') })
})

test('filmesDosCsvs: pelo nome do arquivo do ZIP ou, solto, pelo cabeçalho', () => {
  assert.equal(tipoDoCsv([{ Name: 'x', 'Watched Date': '' }]), 'diary')
  assert.equal(tipoDoCsv([{ Name: 'x', Rating: '' }]), 'ratings')
  assert.equal(tipoDoCsv([{ Name: 'x' }]), 'watched')
  assert.equal(tipoDoCsv([{ Outra: 'x' }]), null)
  const filmes = filmesDosCsvs(new Map([
    ['pasta/watched.csv', 'Date,Name,Year,Letterboxd URI\n2020-01-01,Alien,1979,https://boxd.it/a'],
    ['minhas-notas.csv', 'Date,Name,Year,Letterboxd URI,Rating\n2020-01-01,Alien,1979,https://boxd.it/a,2'],
    ['outra-coisa.csv', 'Username\nfulano'],
  ]))
  assert.deepEqual(filmes, [{ nome: 'Alien', ano: 1979, nota: 2, quando: dia('2020-01-01') }])
})

test('escolherFilme: com ano, o mesmo nome ou o primeiro; sem ano, só nome igual e ano perto', () => {
  const m = (id, titulo, ano, tituloOriginal = titulo) => ({ id, titulo, tituloOriginal, ano: String(ano) })
  // "Parasite" acha "Parasita" (pt) / "기생충" (original): com o ano, fica o primeiro
  assert.equal(escolherFilme([m(1, 'Parasita', 2019, '기생충'), m(2, 'Outro', 2019)], [], 'Parasite', 2019).id, 1)
  assert.equal(escolherFilme([m(1, 'Cópia', 1979), m(2, 'Alien, o 8º Passageiro', 1979, 'Alien')], [], 'Alien', 1979).id, 2)
  assert.equal(escolherFilme([], [m(3, 'Heat', 1996)], 'Heat', 1995).id, 3)
  assert.equal(escolherFilme([], [m(3, 'Heat', 1999)], 'Heat', 1995), null)
  assert.equal(escolherFilme([], [m(4, 'Outro Nome', 1995)], 'Heat', 1995), null)
  assert.equal(escolherFilme([], [m(5, 'Heat', 2010)], 'Heat', null).id, 5)
  assert.equal(escolherFilme([], [], 'Nada', 2000), null)
})

test('itemImportado: no formato do Trakt (já tinha visto, data em ultimaAssistidaEm)', () => {
  const midia = { chave: 'filme:348', tipo: 'filme', id: 348, titulo: 'Alien', ano: '1979', poster: '/p.jpg', fundo: '/f.jpg', generos: [] }
  const item = itemImportado({ nome: 'Alien', ano: 1979, nota: 5, quando: 1000 }, midia, 5000)
  assert.equal(item.chave, 'filme:348')
  assert.equal(item.visto, 'antes')
  assert.equal(item.quando, null)
  assert.equal(item.notaUsuario, 5)
  assert.equal(item.origem, 'letterboxd')
  assert.equal(item.ultimaAssistidaEm, 1000)
  assert.equal(item.adicionado, 1000)
  assert.equal(item.atualizadoEm, 5000)
  const semData = itemImportado({ nome: 'X', nota: null, quando: null }, midia, 5000)
  assert.equal(semData.adicionado, 5000)
  assert.equal(semData.ultimaAssistidaEm, null)
})

test('completarExistente: só o que falta; a nota do app fica', () => {
  const filme = { nota: 4, quando: 1000 }
  assert.equal(completarExistente({ chave: 'a', notaUsuario: 3, ultimaAssistidaEm: 50 }, filme, 9), null)
  assert.deepEqual(completarExistente({ chave: 'a', notaUsuario: null, ultimaAssistidaEm: 50 }, filme, 9),
    { chave: 'a', notaUsuario: 4, ultimaAssistidaEm: 50, atualizadoEm: 9 })
  assert.deepEqual(completarExistente({ chave: 'a', notaUsuario: 2, quando: null }, filme, 9),
    { chave: 'a', notaUsuario: 2, quando: null, ultimaAssistidaEm: 1000, atualizadoEm: 9 })
  assert.equal(completarExistente({ chave: 'a', notaUsuario: 2, quando: 77 }, filme, 9), null) // visto pelo app: tem data
  assert.equal(completarExistente({ chave: 'a', notaUsuario: null }, { nota: null, quando: null }, 9), null)
})
